const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const {
  isSetupComplete,
  markSetupComplete,
  saveSettings,
  saveCpanelConfig,
  upsertStoredMailbox,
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
  normalizeCpanelUrl,
  testCpanelConnection,
  syncDnsToCpanel,
  listCpanelDomains,
  listCpanelEmails,
  getCpanelClientSettings,
} = require('../services/cpanel');
const { syncCpanelDomainsIntoEnvironments } = require('../services/domains');
const {
  generateApiKey,
  signAdminToken,
  requireAdmin,
} = require('../middleware/auth');
const { getDeployDefaults, getSmtpCredentialsFromEnv } = require('../config');

const router = express.Router();
const ENV_PASS_TOKEN = '__ENV__';

function normalizeOptionalUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  return withProto.replace(/\/+$/, '');
}

const setupSchema = z.object({
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8),
  provider: z.string().optional(),
  smtpHost: z.string().optional().default(''),
  smtpPort: z.coerce.number().int().min(1).max(65535).optional().default(587),
  smtpSecure: z.boolean().optional().default(false),
  smtpUser: z.string().optional().default(''),
  smtpPass: z.string().optional().default(''),
  domain: z.string().optional().default(''),
  fromLocalPart: z.string().optional().default('noreply'),
  fromName: z.string().optional().default(''),
  skipVerify: z.boolean().optional().default(false),
  dashboardUrl: z.string().optional().default(''),
  apiUrl: z.string().optional().default(''),
  cpanelUrl: z.string().optional().default(''),
  cpanelUser: z.string().optional().default(''),
  cpanelToken: z.string().optional().default(''),
  allowSelfSigned: z.boolean().optional().default(false),
  cpanelSenderMode: z.enum(['auto', 'existing']).optional().default('auto'),
  cpanelExistingEmail: z.string().optional().default(''),
  cpanelExistingPass: z.string().optional().default(''),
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

router.post('/cpanel/discover', async (req, res) => {
  if (isSetupComplete()) return res.status(409).json({ error: 'Usa el panel para gestionar cPanel' });
  const schema = z.object({
    cpanelUrl: z.string().min(1),
    cpanelUser: z.string().min(1),
    cpanelToken: z.string().min(1),
    allowSelfSigned: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Completa URL de cPanel, usuario y API Token' });
  try {
    const url = normalizeCpanelUrl(parsed.data.cpanelUrl);
    const creds = {
      cpanelUrl: url,
      cpanelUser: parsed.data.cpanelUser.trim(),
      cpanelToken: parsed.data.cpanelToken.trim(),
      allowSelfSigned: Boolean(parsed.data.allowSelfSigned),
    };
    const [domains, emails] = await Promise.all([
      listCpanelDomains(creds),
      listCpanelEmails(creds),
    ]);
    res.json({ ok: true, domains, emails });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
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

  const host = String(parsed.data.smtpHost || '').trim().toLowerCase();
  const isInternal = host === 'mail' || host === 'smtp' || host === 'localhost';

  // Sincroniza el hash del buzón con MAIL_PASS antes de probar (evita 535 por clave vieja).
  if (isInternal) {
    try {
      const { ensureEnvMailboxInDms } = require('../services/mailboxes');
      const synced = ensureEnvMailboxInDms({
        user: parsed.data.smtpUser,
        pass: smtpPass,
      });
      if (!synced) {
        console.warn('[setup] No se pudo escribir el buzón en mail-config (¿volumen montado?)');
      }
      // DMS recarga postfix-accounts.cf con un pequeño delay
      await new Promise((r) => setTimeout(r, 1500));
    } catch (err) {
      console.warn('[setup] sync mailbox before verify:', err.message);
    }
  }

  let result = await verifySmtp({
    smtp_host: parsed.data.smtpHost,
    smtp_port: parsed.data.smtpPort,
    smtp_secure: parsed.data.smtpSecure ? 1 : 0,
    smtp_user: parsed.data.smtpUser,
    smtp_pass: smtpPass,
  });

  // Un reintento si DMS aún no recargó la cuenta
  if (!result.ok && isInternal && /535|auth/i.test(result.message || '')) {
    await new Promise((r) => setTimeout(r, 2500));
    result = await verifySmtp({
      smtp_host: parsed.data.smtpHost,
      smtp_port: parsed.data.smtpPort,
      smtp_secure: parsed.data.smtpSecure ? 1 : 0,
      smtp_user: parsed.data.smtpUser,
      smtp_pass: smtpPass,
    });
  }

  if (!result.ok && /535|auth/i.test(result.message || '')) {
    result.message = `${result.message} — Esto NO es un problema de DNS del dominio. El contenedor mail respondió pero rechazó usuario/contraseña. Revisa que MAIL_PASS en Coolify sea el mismo para api y mail-init, y redespliega (o pulsa Probar otra vez para resincronizar el buzón).`;
  }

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
  const dashboardUrl = normalizeOptionalUrl(data.dashboardUrl);
  const apiUrl = normalizeOptionalUrl(data.apiUrl);

  if (findUserByEmail(data.adminEmail)) {
    return res.status(400).json({ error: 'Ya existe un usuario con ese email' });
  }

  /* --- PATH A: CPANEL TOKEN WIZARD SETUP --- */
  if (data.provider === 'cpanel' && data.cpanelToken && data.cpanelUrl && data.cpanelUser) {
    let url;
    try {
      url = normalizeCpanelUrl(data.cpanelUrl);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    const creds = {
      cpanelUrl: url,
      cpanelUser: data.cpanelUser.trim(),
      cpanelToken: data.cpanelToken.trim(),
      allowSelfSigned: Boolean(data.allowSelfSigned),
    };

    let cpDomains = [];
    let cpEmails = [];
    try {
      [cpDomains, cpEmails] = await Promise.all([
        listCpanelDomains(creds),
        listCpanelEmails(creds),
      ]);
    } catch (err) {
      return res.status(400).json({ error: `No se pudo conectar con cPanel: ${err.message}` });
    }

    if (!cpDomains.length) {
      return res.status(400).json({ error: 'No se encontraron dominios en esa cuenta de cPanel' });
    }

    const passwordHash = await bcrypt.hash(data.adminPassword, 12);
    const user = createUser(data.adminEmail.toLowerCase(), passwordHash);

    saveCpanelConfig({
      url,
      user: creds.cpanelUser,
      token: creds.cpanelToken,
      allowSelfSigned: creds.allowSelfSigned,
    });

    const useExisting = data.cpanelSenderMode === 'existing' && data.cpanelExistingEmail && data.cpanelExistingPass;
    const requestedDom = extractDomain(useExisting ? data.cpanelExistingEmail : data.domain);
    const primaryDomain = (requestedDom && cpDomains.includes(requestedDom)) ? requestedDom : cpDomains[0];

    if (useExisting) {
      const chosenEmail = data.cpanelExistingEmail.trim().toLowerCase();
      let smtpHost = `mail.${primaryDomain}`;
      let smtpPort = 465;
      let smtpSecure = true;
      try {
        const cfg = await getCpanelClientSettings({ ...creds, email: chosenEmail });
        smtpHost = cfg.smtpHost || smtpHost;
        smtpPort = cfg.smtpPort || smtpPort;
        smtpSecure = cfg.smtpSecure;
      } catch {}

      saveSettings({
        provider: 'cpanel',
        configured_providers: ['cpanel'],
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_secure: smtpSecure ? 1 : 0,
        smtp_user: chosenEmail,
        smtp_pass: data.cpanelExistingPass,
        from_email: chosenEmail,
        from_name: data.fromName?.trim() || primaryDomain,
        domain: primaryDomain,
        dashboard_url: dashboardUrl,
        api_url: apiUrl,
      });

      upsertStoredMailbox({
        email: chosenEmail,
        domain: primaryDomain,
        user: chosenEmail.split('@')[0],
        provider: 'cpanel',
        password: data.cpanelExistingPass,
      });

      await syncCpanelDomainsIntoEnvironments({
        domains: cpDomains,
        emails: cpEmails,
        creds,
        activateFirstIfCpanel: false,
      });
    } else {
      saveSettings({
        provider: 'cpanel',
        configured_providers: ['cpanel'],
        smtp_host: `mail.${primaryDomain}`,
        smtp_port: 465,
        smtp_secure: 1,
        smtp_user: `sistema@${primaryDomain}`,
        smtp_pass: '',
        from_email: `sistema@${primaryDomain}`,
        from_name: data.fromName?.trim() || primaryDomain,
        domain: primaryDomain,
        dashboard_url: dashboardUrl,
        api_url: apiUrl,
      });

      await syncCpanelDomainsIntoEnvironments({
        domains: cpDomains,
        emails: cpEmails,
        creds,
        activateFirstIfCpanel: true,
      });
    }

    const finalSettings = getSettings();
    const apiKey = generateApiKey();
    createApiKey('Clave principal', apiKey.hash, apiKey.prefix, apiKey.raw);
    markSetupComplete();

    const token = signAdminToken(user);
    res.cookie('admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: Boolean(req.secure),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      ok: true,
      provider: 'cpanel',
      fromEmail: finalSettings.from_email,
      domain: finalSettings.domain,
      domains: cpDomains,
      admin: { id: user.id, email: user.email },
      token,
      apiKey: apiKey.raw,
      warning: 'Guarda la API key. También podrás verla o copiarla después desde Claves de API.',
    });
  }

  /* --- PATH B: COOLIFY / CUSTOM SMTP WIZARD SETUP --- */
  const domain = extractDomain(data.domain);
  if (!domain) {
    return res.status(400).json({ error: 'Dominio requerido' });
  }
  const localPart = (data.fromLocalPart || 'noreply').trim();
  const fromEmail = `${localPart}@${domain}`.toLowerCase();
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
  const chosenProvider = data.provider || (smtpHost === 'mail' ? 'coolify' : 'custom');

  saveSettings({
    provider: chosenProvider,
    configured_providers: [chosenProvider],
    smtp_host: smtpHost,
    smtp_port: data.smtpPort,
    smtp_secure: data.smtpSecure ? 1 : 0,
    smtp_user: smtpUser,
    smtp_pass: smtpPass,
    from_email: fromEmail,
    from_name: data.fromName?.trim() || localPart,
    domain,
    dashboard_url: dashboardUrl,
    api_url: apiUrl,
  });

  const apiKey = generateApiKey();
  createApiKey('Clave principal', apiKey.hash, apiKey.prefix, apiKey.raw);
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
      'Guarda la API key. También podrás verla o copiarla después desde Claves de API.',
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
