const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const {
  isSetupComplete,
  markSetupComplete,
  saveSettings,
  createUser,
  findUserByEmail,
  createApiKey,
  getSettings,
  getAdminUser,
} = require('../db');
const {
  verifySmtp,
  suggestDnsRecordsAsync,
  checkDns,
  detectPublicIp,
  readDkimRecord,
  guessSmtpDefaults,
  extractDomain,
} = require('../services/mail');
const {
  testCpanelConnection,
  syncDnsToCpanel,
} = require('../services/cpanel');
const {
  generateApiKey,
  signAdminToken,
  requireAdmin,
} = require('../middleware/auth');
const { getDeployDefaults, getSmtpCredentialsFromEnv } = require('../config');

const router = express.Router();
const ENV_PASS_TOKEN = '__ENV__';

const setupSchema = z.object({
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8),
  provider: z.string().optional(),
  smtpHost: z.string().min(1),
  smtpPort: z.coerce.number().int().min(1).max(65535),
  smtpSecure: z.boolean().optional().default(false),
  smtpUser: z.string().min(1),
  smtpPass: z.string().min(1),
  domain: z.string().min(1),
  fromLocalPart: z.string().min(1).regex(/^[a-zA-Z0-9._+-]+$/),
  fromName: z.string().optional().default(''),
  skipVerify: z.boolean().optional().default(false),
});

router.get('/status', (req, res) => {
  const complete = isSetupComplete();
  const settings = complete ? getSettings() : null;
  res.json({
    setupComplete: complete,
    hasAdmin: Boolean(getAdminUser()),
    fromEmail: settings?.from_email || null,
    domain: settings?.domain || null,
    fromName: settings?.from_name || null,
    deploy: getDeployDefaults(),
  });
});

router.get('/defaults', (_req, res) => {
  res.json(getDeployDefaults());
});

router.get('/preflight', async (_req, res) => {
  const deploy = getDeployDefaults();
  const envCreds = getSmtpCredentialsFromEnv();

  const [publicIp, smtp] = await Promise.all([
    deploy.coolify ? detectPublicIp() : Promise.resolve(null),
    envCreds
      ? verifySmtp(envCreds)
      : Promise.resolve({ ok: false, skipped: true, message: 'Completa MAIL_DOMAIN y MAIL_PASS para probar automáticamente.' }),
  ]);

  const dns = deploy.domainConfigured
    ? await checkDns(deploy.domain, { expectedIp: publicIp, smtpHost: deploy.smtpHost })
    : null;

  const dkim = deploy.domainConfigured ? readDkimRecord(deploy.domain) : null;

  res.json({
    coolify: deploy.coolify,
    readyForExpress: deploy.readyForExpress,
    publicIp,
    smtp,
    dkim: dkim || { found: false },
    dns,
  });
});

router.get('/smtp-presets', (_req, res) => {
  const coolify = guessSmtpDefaults('coolify');
  res.json({
    presets: [
      { id: 'coolify', label: 'Coolify (SMTP interno · servicio mail)', ...coolify },
      { id: 'cpanel', label: 'cPanel (correo de hosting · SSL 465)', ...guessSmtpDefaults('cpanel') },
      { id: 'custom', label: 'SMTP personalizado / otro servidor', ...guessSmtpDefaults('custom') },
      { id: 'gmail', label: 'Gmail / Google Workspace', ...guessSmtpDefaults('gmail') },
      { id: 'outlook', label: 'Outlook / Microsoft 365', ...guessSmtpDefaults('outlook') },
      { id: 'sendgrid', label: 'SendGrid', ...guessSmtpDefaults('sendgrid') },
      { id: 'mailgun', label: 'Mailgun', ...guessSmtpDefaults('mailgun') },
      { id: 'ses', label: 'Amazon SES', ...guessSmtpDefaults('ses') },
    ],
  });
});

router.post('/cpanel/test', async (req, res) => {
  if (isSetupComplete()) return res.status(409).json({ error: 'Usa el panel para gestionar cPanel' });
  const schema = z.object({
    cpanelUrl: z.string().min(1),
    cpanelUser: z.string().min(1),
    cpanelToken: z.string().min(1),
    domain: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Completa URL, usuario, API Token y dominio' });
  try {
    const result = await testCpanelConnection(parsed.data);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/sync-dns', async (req, res) => {
  if (isSetupComplete()) return res.status(409).json({ error: 'Usa el panel para gestionar cPanel' });
  const schema = z.object({
    cpanelUrl: z.string().min(1),
    cpanelUser: z.string().min(1),
    cpanelToken: z.string().min(1),
    domain: z.string().min(1),
    smtpHost: z.string().optional().default('mail'),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Completa URL, usuario, API Token y dominio' });
  try {
    const suggest = await suggestDnsRecordsAsync(parsed.data.domain, parsed.data.smtpHost);
    const check = await checkDns(parsed.data.domain, {
      selector: suggest.dkim?.selector || 'mail',
      expectedIp: suggest.publicIp || null,
      smtpHost: parsed.data.smtpHost,
    });
    const spfItem = check?.deliverability?.items?.find((i) => i.id === 'spf' && i.suggestedValue);
    const spfRow = suggest.records.find((r) => r.label === 'SPF');
    if (spfItem && spfRow) spfRow.value = spfItem.suggestedValue;

    const synced = await syncDnsToCpanel({
      ...parsed.data,
      records: suggest.records,
    });
    res.json(synced);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/dns-suggest', async (req, res) => {
  const domain = extractDomain(req.body?.domain || '');
  const smtpHost = req.body?.smtpHost || '';
  if (!domain) {
    return res.status(400).json({ error: 'Dominio requerido' });
  }
  const result = await suggestDnsRecordsAsync(domain, smtpHost);
  res.json(result);
});

router.post('/dns-check', async (req, res) => {
  const domain = extractDomain(req.body?.domain || '');
  const smtpHost = req.body?.smtpHost || '';
  if (!domain) {
    return res.status(400).json({ error: 'Dominio requerido' });
  }
  try {
    const expectedIp = await detectPublicIp();
    const result = await checkDns(domain, { expectedIp, smtpHost });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al consultar DNS' });
  }
});

router.post('/verify-smtp', async (req, res) => {
  const schema = z.object({
    smtpHost: z.string().min(1),
    smtpPort: z.coerce.number().int(),
    smtpSecure: z.boolean().optional().default(false),
    smtpUser: z.string().min(1),
    smtpPass: z.string().optional().default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Datos SMTP incompletos', details: parsed.error.flatten() });
  }

  const smtpPass =
    !parsed.data.smtpPass || parsed.data.smtpPass === ENV_PASS_TOKEN
      ? (process.env.SMTP_PASS || process.env.MAIL_PASS || '')
      : parsed.data.smtpPass;

  if (!smtpPass) {
    return res.status(400).json({
      ok: false,
      message: 'No hay contraseña SMTP. Define MAIL_PASS en el deploy o introdúcela aquí.',
    });
  }

  const result = await verifySmtp({
    smtp_host: parsed.data.smtpHost,
    smtp_port: parsed.data.smtpPort,
    smtp_secure: parsed.data.smtpSecure ? 1 : 0,
    smtp_user: parsed.data.smtpUser,
    smtp_pass: smtpPass,
  });

  res.status(result.ok ? 200 : 400).json(result);
});

router.post('/complete', async (req, res) => {
  if (isSetupComplete()) {
    return res.status(409).json({ error: 'La configuración ya fue completada' });
  }

  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Revisa los campos del formulario',
      details: parsed.error.flatten(),
    });
  }

  const data = parsed.data;
  const domain = extractDomain(data.domain);
  const fromEmail = `${data.fromLocalPart}@${domain}`.toLowerCase();
  const deploy = getDeployDefaults();
  const smtpPass =
    data.smtpPass === ENV_PASS_TOKEN || data.smtpPass === ''
      ? (process.env.SMTP_PASS || process.env.MAIL_PASS || '')
      : data.smtpPass;
  const smtpHost = (data.smtpHost || deploy.smtpHost || 'mail').trim();
  const smtpUser = (data.smtpUser || deploy.smtpUser).trim();

  if (!smtpPass) {
    return res.status(400).json({
      error: 'Falta la contraseña SMTP. Define MAIL_PASS en Coolify o escríbela en el formulario.',
    });
  }

  if (findUserByEmail(data.adminEmail)) {
    return res.status(400).json({ error: 'Ya existe un usuario con ese email' });
  }

  if (!data.skipVerify) {
    const verify = await verifySmtp({
      smtp_host: smtpHost,
      smtp_port: data.smtpPort,
      smtp_secure: data.smtpSecure ? 1 : 0,
      smtp_user: smtpUser,
      smtp_pass: smtpPass,
    });
    if (!verify.ok) {
      return res.status(400).json({
        error: 'No se pudo verificar SMTP. Corrige los datos o marca “continuar sin verificar”.',
        verify,
      });
    }
  }

  const passwordHash = await bcrypt.hash(data.adminPassword, 12);
  const user = createUser(data.adminEmail.toLowerCase(), passwordHash);

  saveSettings({
    provider: data.provider || (smtpHost === 'mail' ? 'coolify' : 'custom'),
    smtp_host: smtpHost,
    smtp_port: data.smtpPort,
    smtp_secure: data.smtpSecure ? 1 : 0,
    smtp_user: smtpUser,
    smtp_pass: smtpPass,
    from_email: fromEmail,
    from_name: data.fromName?.trim() || data.fromLocalPart,
    domain,
  });

  const apiKey = generateApiKey();
  createApiKey('Clave principal', apiKey.hash, apiKey.prefix);
  markSetupComplete();

  const token = signAdminToken(user);
  res.cookie('admin_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(req.secure),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const dnsSuggest = await suggestDnsRecordsAsync(domain, smtpHost);

  res.json({
    ok: true,
    fromEmail,
    domain,
    admin: { id: user.id, email: user.email },
    token,
    apiKey: apiKey.raw,
    dns: dnsSuggest,
    warning:
      'Guarda la API key ahora: solo se muestra una vez. Úsala en el header X-API-Key.',
  });
});

router.get('/me', requireAdmin, (req, res) => {
  const settings = getSettings();
  res.json({
    admin: { email: req.admin.email },
    settings: settings
      ? {
          smtpHost: settings.smtp_host,
          smtpPort: settings.smtp_port,
          smtpSecure: Boolean(settings.smtp_secure),
          smtpUser: settings.smtp_user,
          fromEmail: settings.from_email,
          fromName: settings.from_name,
          domain: settings.domain,
          updatedAt: settings.updated_at,
        }
      : null,
  });
});

module.exports = router;
