const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const {
  resetAllData,
  findUserById,
  updateUserCredentials,
  getWebhookConfig,
  saveWebhookConfig,
  listApiKeys,
  createApiKey,
  revealApiKey,
  revokeApiKey,
  getSettings,
  saveSettings,
  listManagedDomains,
  findStoredMailbox,
  upsertStoredMailbox,
  getCpanelConfig,
  saveCpanelConfig,
  clearCpanelConfig,
} = require('../db');
const { requireAdmin, generateApiKey, signAdminToken } = require('../middleware/auth');
const { sendTestWebhook } = require('../services/webhook');
const { stopAllIdleWatchers } = require('../services/inbox');
const { resolvePublicUrl } = require('../config');
const {
  verifySmtp,
  suggestDnsRecordsAsync,
  checkDns,
  extractDomain,
} = require('../services/mail');
const { syncCpanelDomainsIntoEnvironments, ensureCpanelSystemMailbox } = require('../services/domains');
const {
  normalizeCpanelUrl,
  testCpanelConnection,
  syncDnsToCpanel,
  listCpanelDomains,
  listCpanelEmails,
  createCpanelEmail,
  changeCpanelEmailPassword,
  deleteCpanelEmail,
  getCpanelClientSettings,
  enableCpanelDkim,
} = require('../services/cpanel');

const router = express.Router();

router.use(requireAdmin);

function publicCpanelStatus() {
  const cfg = getCpanelConfig();
  if (!cfg || !cfg.token) return { connected: false, url: '', user: '', allowSelfSigned: false, updatedAt: null };
  return {
    connected: true,
    url: cfg.url,
    user: cfg.user,
    allowSelfSigned: Boolean(cfg.allow_self_signed),
    updatedAt: cfg.updated_at || null,
  };
}

function resolveCpanelCreds(body = {}) {
  const saved = getCpanelConfig();
  const cpanelUrl = String(body.cpanelUrl || saved?.url || '').trim();
  const cpanelUser = String(body.cpanelUser || saved?.user || '').trim();
  const cpanelToken = String(body.cpanelToken || saved?.token || '').trim();
  const allowSelfSigned =
    body.allowSelfSigned !== undefined ? Boolean(body.allowSelfSigned) : Boolean(saved?.allow_self_signed);
  if (!cpanelUrl || !cpanelUser || !cpanelToken) {
    throw new Error('Conecta tu cPanel primero (URL, usuario y API Token).');
  }
  return { cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned };
}

async function buildAdminDnsBundle(settings) {
  const suggest = await suggestDnsRecordsAsync(settings.domain, settings.smtp_host);
  let check = null;
  try {
    check = await checkDns(settings.domain, {
      selector: suggest.dkim?.selector || 'mail',
      expectedIp: suggest.publicIp || null,
      smtpHost: settings.smtp_host,
    });
    const spfItem = check?.deliverability?.items?.find((i) => i.id === 'spf' && i.suggestedValue);
    const spfRow = suggest.records.find((r) => r.label === 'SPF');
    if (spfItem && spfRow) {
      spfRow.value = spfItem.suggestedValue;
      if (check.spf?.found) {
        spfRow.note = 'SPF combinado: mantiene tus emisores actuales y autoriza este servidor (edita el existente, no crees uno duplicado).';
      }
    }
  } catch {
    check = null;
  }
  return { suggest, check };
}

function inferProvider(settings) {
  if (!settings) return 'coolify';
  if (settings.provider && ['coolify', 'cpanel', 'custom'].includes(settings.provider)) {
    return settings.provider;
  }
  if (settings.smtp_host === 'mail') return 'coolify';
  const cp = getCpanelConfig();
  if (cp?.token) return 'cpanel';
  return 'custom';
}

function getConfiguredProviders(settings, activeProvider) {
  const valid = new Set(['coolify', 'cpanel', 'custom']);
  const set = new Set();
  if (Array.isArray(settings?.configured_providers)) {
    settings.configured_providers.forEach((p) => { if (valid.has(p)) set.add(p); });
  }
  if (valid.has(activeProvider)) set.add(activeProvider);
  if (getCpanelConfig()?.token) set.add('cpanel');
  listManagedDomains().forEach((d) => { if (valid.has(d.provider)) set.add(d.provider); });
  return [...set];
}

function normalizeOptionalUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  return withProto.replace(/\/+$/, '');
}

router.get('/overview', (req, res) => {
  const settings = getSettings();
  const keys = listApiKeys();
  const provider = inferProvider(settings);
  const configuredProviders = getConfiguredProviders(settings, provider);
  const managedDomains = listManagedDomains().map((d) => ({
    domain: d.domain,
    active: Boolean(d.active),
    fromEmail: d.from_email,
    fromName: d.from_name,
    provider: d.provider || provider,
  }));
  const apiUrl = settings?.api_url || '';
  const dashboardUrl = settings?.dashboard_url || '';
  res.json({
    admin: { email: req.admin.email },
    provider,
    configuredProviders,
    settings: settings
      ? {
          provider,
          smtpHost: settings.smtp_host,
          smtpPort: settings.smtp_port,
          smtpSecure: Boolean(settings.smtp_secure),
          smtpUser: settings.smtp_user,
          fromEmail: settings.from_email,
          fromName: settings.from_name,
          domain: settings.domain,
          dashboardUrl,
          apiUrl,
        }
      : null,
    domains: managedDomains,
    cpanel: publicCpanelStatus(),
    webhook: getWebhookConfig(),
    apiKeys: keys,
    publicUrl: apiUrl || resolvePublicUrl() || `${req.protocol}://${req.get('host')}`,
  });
});

router.post('/account', async (req, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    email: z.string().email().optional(),
    newPassword: z.string().min(8).optional().or(z.literal('')),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Verifica tu contraseña actual, email válido o nueva contraseña (mín. 8 caracteres)' });
  }
  const user = findUserById(req.admin?.sub);
  if (!user) {
    return res.status(404).json({ error: 'Usuario administrador no encontrado' });
  }
  const ok = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
  if (!ok) {
    return res.status(401).json({ error: 'La contraseña actual es incorrecta' });
  }

  const nextEmail = parsed.data.email ? parsed.data.email.trim().toLowerCase() : user.email;
  const nextHash = parsed.data.newPassword ? await bcrypt.hash(parsed.data.newPassword, 12) : null;
  try {
    const updated = updateUserCredentials(user.id, {
      email: nextEmail,
      passwordHash: nextHash,
    });
    const token = signAdminToken(updated);
    res.cookie('admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: Boolean(req.secure),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ ok: true, admin: { id: updated.id, email: updated.email }, token });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

let factoryResetChallenge = null;

function generateReadableCode(len = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

router.post('/factory-reset/challenge', (_req, res) => {
  const code = `${generateReadableCode(3)}-${generateReadableCode(3)}`;
  const expiresAt = Date.now() + 5 * 60 * 1000;
  factoryResetChallenge = { code, expiresAt };
  res.json({
    ok: true,
    code,
    phrase: 'BORRAR TODO',
    expiresInSeconds: 300,
  });
});

router.post('/factory-reset/confirm', async (req, res) => {
  const schema = z.object({
    code: z.string().min(1),
    phrase: z.string().min(1),
    currentPassword: z.string().min(1),
    wipeLocalMailServer: z.boolean().optional().default(true),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa el código de verificación, la frase BORRAR TODO y tu contraseña actual' });
  }

  if (!factoryResetChallenge || Date.now() > factoryResetChallenge.expiresAt) {
    factoryResetChallenge = null;
    return res.status(400).json({ error: 'El código de seguridad expiró. Genera un nuevo código e inténtalo de nuevo.' });
  }

  if (parsed.data.code.trim().toUpperCase() !== factoryResetChallenge.code) {
    return res.status(400).json({ error: 'El código de seguridad ingresado no coincide' });
  }

  if (parsed.data.phrase.trim().toUpperCase() !== 'BORRAR TODO') {
    return res.status(400).json({ error: 'Debes escribir exactamente BORRAR TODO para confirmar' });
  }

  const user = findUserById(req.admin?.sub);
  if (!user) {
    return res.status(404).json({ error: 'Usuario administrador no encontrado' });
  }
  const pwOk = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
  if (!pwOk) {
    return res.status(401).json({ error: 'La contraseña actual del administrador es incorrecta' });
  }

  stopAllIdleWatchers();

  if (parsed.data.wipeLocalMailServer) {
    const mailConfigDir = process.env.MAIL_CONFIG_DIR || '/mail-config';
    for (const rel of ['postfix-accounts.cf', 'postfix-virtual.cf']) {
      try {
        const fp = path.join(mailConfigDir, rel);
        if (fs.existsSync(fp)) fs.writeFileSync(fp, '', 'utf8');
      } catch {}
    }
  }

  resetAllData();
  factoryResetChallenge = null;
  res.clearCookie('admin_token');
  res.json({ ok: true, reset: true });
});

router.get('/webhook', (_req, res) => {
  res.json({ webhook: getWebhookConfig() });
});

router.post('/webhook', (req, res) => {
  const schema = z.object({
    url: z.string().max(500).optional().default(''),
    enabled: z.boolean().optional(),
    secret: z.string().max(200).optional(),
    events: z.array(z.enum(['alias.received', 'mailbox.forwarded', 'collector.received'])).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Parámetros de Webhook inválidos' });
  }
  const cleanUrl = parsed.data.url.trim();
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    return res.status(400).json({ error: 'La URL del Webhook debe comenzar con https:// o http://' });
  }
  const saved = saveWebhookConfig({
    url: cleanUrl,
    enabled: parsed.data.enabled,
    secret: parsed.data.secret,
    events: parsed.data.events,
  });
  res.json({ ok: true, webhook: saved });
});

router.post('/webhook/reveal-secret', (_req, res) => {
  const cfg = getWebhookConfig({ includeSecret: true });
  res.json({ ok: true, secret: cfg.secret || '' });
});

router.post('/webhook/test', async (req, res) => {
  try {
    const result = await sendTestWebhook({ urlOverride: req.body?.url || '' });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/mode', (req, res) => {
  const schema = z.object({
    provider: z.enum(['coolify', 'cpanel', 'custom']),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Modo inválido (usa coolify, cpanel o custom)' });
  }
  const current = getSettings();
  if (!current) {
    return res.status(400).json({ error: 'Sin configuración base' });
  }
  const nextConfigured = [...new Set([...getConfiguredProviders(current, inferProvider(current)), parsed.data.provider])];
  saveSettings({
    ...current,
    provider: parsed.data.provider,
    configured_providers: nextConfigured,
  });
  res.json({ ok: true, provider: parsed.data.provider, configuredProviders: nextConfigured });
});

router.post('/urls', (req, res) => {
  const schema = z.object({
    dashboardUrl: z.string().optional().default(''),
    apiUrl: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'URLs inválidas' });
  }
  const current = getSettings();
  if (!current) {
    return res.status(400).json({ error: 'Sin configuración base' });
  }
  const dashboardUrl = normalizeOptionalUrl(parsed.data.dashboardUrl);
  const apiUrl = normalizeOptionalUrl(parsed.data.apiUrl);
  saveSettings({
    ...current,
    dashboard_url: dashboardUrl,
    api_url: apiUrl,
  });
  res.json({ ok: true, dashboardUrl, apiUrl });
});

router.get('/api-keys', (_req, res) => {
  res.json({ apiKeys: listApiKeys() });
});

router.post('/api-keys', (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(80).default('Nueva clave'),
    scope: z.enum(['full', 'send_only']).optional().default('full'),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Nombre o permiso inválido' });
  }

  const generated = generateApiKey();
  const row = createApiKey(parsed.data.name, generated.hash, generated.prefix, generated.raw, parsed.data.scope);
  res.json({
    apiKey: generated.raw,
    record: row,
    warning: 'Guarda tu clave en un lugar seguro. También puedes volver a verla o copiarla desde Claves de API.',
  });
});

router.post('/api-keys/:id/reveal', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'ID inválido' });
  }
  const apiKey = revealApiKey(id);
  if (!apiKey) {
    return res.status(404).json({
      error: 'Esta clave no se puede revelar porque fue creada antes de esta función o está revocada. Crea una nueva clave.',
    });
  }
  res.json({ ok: true, id, apiKey });
});

router.post('/api-keys/:id/revoke', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'ID inválido' });
  }
  revokeApiKey(id);
  res.json({ ok: true });
});

router.get('/dns', async (req, res) => {
  const settings = getSettings();
  if (!settings) {
    return res.status(400).json({ error: 'Sin configuración' });
  }
  const requestedDomain = req.query.domain ? extractDomain(String(req.query.domain)) : settings.domain;
  if (!requestedDomain) {
    return res.json({ empty: true, suggest: null, check: null });
  }
  res.json(await buildAdminDnsBundle({ ...settings, domain: requestedDomain }));
});

/* ============================================================================
   CPANEL CONNECTION & MAIL-ONLY MANAGEMENT (UAPI)
   ============================================================================ */
router.get('/cpanel/status', (_req, res) => {
  res.json(publicCpanelStatus());
});

router.post('/cpanel/connect', async (req, res) => {
  const schema = z.object({
    cpanelUrl: z.string().min(1),
    cpanelUser: z.string().min(1),
    cpanelToken: z.string().min(1),
    allowSelfSigned: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa URL de cPanel, usuario y API Token' });
  }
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
    saveCpanelConfig({
      url,
      user: creds.cpanelUser,
      token: creds.cpanelToken,
      allowSelfSigned: creds.allowSelfSigned,
    });
    const syncedDomains = await syncCpanelDomainsIntoEnvironments({
      domains,
      emails,
      creds,
      activateFirstIfCpanel: true,
    });
    res.json({
      ok: true,
      cpanel: publicCpanelStatus(),
      domains,
      syncedDomains,
      emails,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/disconnect', (_req, res) => {
  clearCpanelConfig();
  res.json({ ok: true, cpanel: publicCpanelStatus() });
});

router.get('/cpanel/mail', async (_req, res) => {
  try {
    const creds = resolveCpanelCreds();
    const [domains, emails] = await Promise.all([
      listCpanelDomains(creds),
      listCpanelEmails(creds),
    ]);
    res.json({
      ok: true,
      cpanel: publicCpanelStatus(),
      domains,
      emails,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/mail/create', async (req, res) => {
  const schema = z.object({
    email: z.string().min(1),
    domain: z.string().min(1),
    password: z.string().min(6),
    quota: z.coerce.number().int().min(0).default(500),
    useAsSmtp: z.boolean().optional().default(false),
    fromName: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa usuario, dominio y una contraseña de al menos 6 caracteres' });
  }
  try {
    const creds = resolveCpanelCreds();
    const created = await createCpanelEmail({
      ...creds,
      email: parsed.data.email,
      domain: parsed.data.domain,
      password: parsed.data.password,
      quota: parsed.data.quota,
    });

    upsertStoredMailbox({
      email: created.email,
      domain: created.domain,
      user: created.user,
      provider: 'cpanel',
      password: parsed.data.password,
    });

    let smtpActivated = false;
    if (parsed.data.useAsSmtp) {
      const clientCfg = await getCpanelClientSettings({ ...creds, email: created.email });
      const current = getSettings();
      saveSettings({
        provider: 'cpanel',
        smtp_host: clientCfg.smtpHost,
        smtp_port: clientCfg.smtpPort,
        smtp_secure: clientCfg.smtpSecure ? 1 : 0,
        smtp_user: created.email,
        smtp_pass: parsed.data.password,
        from_email: created.email,
        from_name: parsed.data.fromName?.trim() || current?.from_name || created.user,
        domain: created.domain,
      });
      smtpActivated = true;
    }

    res.json({ ok: true, ...created, smtpActivated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/mail/password', async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email válido y contraseña de al menos 6 caracteres' });
  }
  try {
    const creds = resolveCpanelCreds();
    const resChange = await changeCpanelEmailPassword({
      ...creds,
      email: parsed.data.email,
      password: parsed.data.password,
    });

    // Sincroniza automáticamente si esta cuenta es el SMTP activo de Dispatch
    const current = getSettings();
    let syncedSmtp = false;
    if (current && current.smtp_user?.toLowerCase() === resChange.email) {
      saveSettings({ ...current, smtp_pass: parsed.data.password });
      syncedSmtp = true;
    }

    const existingStored = findStoredMailbox(resChange.email);
    upsertStoredMailbox({
      email: resChange.email,
      domain: existingStored?.domain || extractDomain(resChange.email),
      user: existingStored?.user || resChange.email.split('@')[0],
      provider: 'cpanel',
      password: parsed.data.password,
    });

    res.json({ ok: true, email: resChange.email, syncedSmtp });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/mail/delete', async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email inválido' });
  }
  try {
    const creds = resolveCpanelCreds();
    const result = await deleteCpanelEmail({ ...creds, email: parsed.data.email });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/mail/use-smtp', async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
    fromName: z.string().optional(),
    skipVerify: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Ingresa el email y contraseña del buzón' });
  }
  try {
    const creds = resolveCpanelCreds();
    const email = parsed.data.email.trim().toLowerCase();
    const domain = extractDomain(email);
    const clientCfg = await getCpanelClientSettings({ ...creds, email });
    const current = getSettings();

    const next = {
      provider: 'cpanel',
      smtp_host: clientCfg.smtpHost,
      smtp_port: clientCfg.smtpPort,
      smtp_secure: clientCfg.smtpSecure ? 1 : 0,
      smtp_user: email,
      smtp_pass: parsed.data.password,
      from_email: email,
      from_name: parsed.data.fromName?.trim() || current?.from_name || email.split('@')[0],
      domain,
    };

    if (!parsed.data.skipVerify) {
      const verify = await verifySmtp(next);
      if (!verify.ok) {
        return res.status(400).json({ error: 'No se pudo autenticar ese buzón por SMTP', verify });
      }
    }

    saveSettings(next);
    upsertStoredMailbox({
      email,
      domain,
      user: email.split('@')[0],
      provider: 'cpanel',
      password: parsed.data.password,
    });
    res.json({
      ok: true,
      email,
      smtpHost: next.smtp_host,
      smtpPort: next.smtp_port,
      smtpSecure: Boolean(next.smtp_secure),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/smtp-guide', async (req, res) => {
  const schema = z.object({
    email: z.string().email().optional(),
    revealPassword: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Parámetros inválidos' });
  }
  const current = getSettings();
  if (!current) {
    return res.status(400).json({ error: 'Sin configuración SMTP activa' });
  }
  const email = (parsed.data.email || current.smtp_user || current.from_email || '').trim().toLowerCase();
  const domain = extractDomain(email) || current.domain || '';
  const provider = current.provider || 'custom';

  let smtpHost = current.smtp_host || (domain ? `mail.${domain}` : '');
  let smtpPort = Number(current.smtp_port) || 465;
  let smtpSecure = Boolean(current.smtp_secure);
  let imapHost = smtpHost;
  let imapPort = 993;

  // For Coolify internal container hostname "mail", external apps connect to mail.<domain>
  if (smtpHost === 'mail' && domain) {
    smtpHost = `mail.${domain}`;
    imapHost = `mail.${domain}`;
  }

  if (provider === 'cpanel' && email) {
    try {
      const creds = resolveCpanelCreds();
      const clientCfg = await getCpanelClientSettings({ ...creds, email });
      smtpHost = clientCfg.smtpHost || smtpHost;
      smtpPort = clientCfg.smtpPort || smtpPort;
      smtpSecure = Boolean(clientCfg.smtpSecure);
      imapHost = clientCfg.imapHost || smtpHost;
      imapPort = clientCfg.imapPort || 993;
    } catch {
      // Fallback to saved settings
    }
  }

  const stored = email ? findStoredMailbox(email) : null;
  const storedPass =
    stored?.password ||
    (current.smtp_user?.toLowerCase() === email ? current.smtp_pass : '') ||
    '';

  res.json({
    ok: true,
    provider,
    email,
    domain,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpAltPort: smtpPort === 465 ? 587 : 465,
    imapHost,
    imapPort,
    imapSecure: true,
    pop3Port: 995,
    hasStoredPassword: Boolean(storedPass),
    password: parsed.data.revealPassword && storedPass ? storedPass : null,
  });
});

router.post('/cpanel/mail/smtp-guide', async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    revealPassword: z.boolean().optional().default(false),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email inválido' });
  }
  try {
    const creds = resolveCpanelCreds();
    const email = parsed.data.email.trim().toLowerCase();
    const domain = extractDomain(email);
    const clientCfg = await getCpanelClientSettings({ ...creds, email });
    const stored = findStoredMailbox(email);
    const current = getSettings();
    const storedPass =
      stored?.password ||
      (current?.smtp_user?.toLowerCase() === email ? current.smtp_pass : '') ||
      '';

    res.json({
      ok: true,
      email,
      domain,
      smtpHost: clientCfg.smtpHost,
      smtpPort: clientCfg.smtpPort,
      smtpSecure: Boolean(clientCfg.smtpSecure),
      smtpAltPort: clientCfg.smtpPort === 465 ? 587 : 465,
      imapHost: clientCfg.imapHost || clientCfg.smtpHost,
      imapPort: clientCfg.imapPort || 993,
      imapSecure: clientCfg.imapSecure !== false,
      pop3Port: 995,
      hasStoredPassword: Boolean(storedPass),
      password: parsed.data.revealPassword && storedPass ? storedPass : null,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/mail/auto-setup', async (req, res) => {
  try {
    const creds = resolveCpanelCreds();
    const [domains, emails] = await Promise.all([
      listCpanelDomains(creds),
      listCpanelEmails(creds),
    ]);
    const requested = extractDomain(req.body?.domain || getSettings()?.domain || domains[0] || '');
    if (!requested) {
      return res.status(400).json({ error: 'No se encontró ningún dominio disponible en cPanel' });
    }
    const result = await ensureCpanelSystemMailbox({
      domain: requested,
      creds,
      existingEmails: emails,
      activate: true,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/mail/enable-dkim', async (req, res) => {
  const settings = getSettings();
  const domain = extractDomain(req.body?.domain || settings?.domain || '');
  if (!domain) return res.status(400).json({ error: 'Dominio requerido' });
  try {
    const creds = resolveCpanelCreds(req.body || {});
    const result = await enableCpanelDkim({ ...creds, domain });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/test', async (req, res) => {
  const settings = getSettings();
  try {
    const creds = resolveCpanelCreds(req.body || {});
    const domain = extractDomain(req.body?.domain || settings?.domain || '');
    if (!domain) return res.status(400).json({ error: 'Dominio requerido' });
    const result = await testCpanelConnection({ ...creds, domain });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cpanel/sync-dns', async (req, res) => {
  const settings = getSettings();
  if (!settings) {
    return res.status(400).json({ error: 'Sin configuración base' });
  }
  try {
    const creds = resolveCpanelCreds(req.body || {});
    const targetDomain = extractDomain(req.body?.domain || settings.domain);
    const bundle = await buildAdminDnsBundle({ ...settings, domain: targetDomain });
    const synced = await syncDnsToCpanel({
      ...creds,
      domain: targetDomain,
      records: bundle.suggest.records,
    });
    res.json(synced);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/verify-smtp', async (req, res) => {
  const current = getSettings();
  const schema = z.object({
    smtpHost: z.string().min(1),
    smtpPort: z.coerce.number().int(),
    smtpSecure: z.boolean().optional().default(false),
    smtpUser: z.string().min(1),
    smtpPass: z.string().optional(),
    domain: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa host, puerto y usuario SMTP' });
  }
  const smtpPass = parsed.data.smtpPass || current?.smtp_pass || '';
  if (!smtpPass) {
    return res.status(400).json({ error: 'Contraseña SMTP requerida' });
  }
  const result = await verifySmtp({
    smtp_host: parsed.data.smtpHost.trim(),
    smtp_port: parsed.data.smtpPort,
    smtp_secure: parsed.data.smtpSecure ? 1 : 0,
    smtp_user: parsed.data.smtpUser.trim(),
    smtp_pass: smtpPass,
    domain: extractDomain(parsed.data.domain || current?.domain || ''),
  });
  res.status(result.ok ? 200 : 400).json(result);
});

router.post('/settings', async (req, res) => {
  const schema = z.object({
    provider: z.enum(['coolify', 'cpanel', 'custom']).optional(),
    smtpHost: z.string().min(1),
    smtpPort: z.coerce.number().int(),
    smtpSecure: z.boolean().optional().default(false),
    smtpUser: z.string().min(1),
    smtpPass: z.string().optional(),
    fromEmail: z.string().email().optional(),
    fromName: z.string().optional(),
    domain: z.string().optional(),
    skipVerify: z.boolean().optional().default(false),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Datos inválidos', details: parsed.error.flatten() });
  }

  const current = getSettings();
  if (!current) {
    return res.status(400).json({ error: 'Sin configuración base' });
  }

  const smtpPass = parsed.data.smtpPass || current.smtp_pass;
  const fromEmail = (parsed.data.fromEmail || current.from_email).trim().toLowerCase();
  const domain = extractDomain(parsed.data.domain || fromEmail || current.domain) || current.domain;
  const provider = parsed.data.provider || inferProvider(current);

  const next = {
    provider,
    smtp_host: parsed.data.smtpHost.trim(),
    smtp_port: parsed.data.smtpPort,
    smtp_secure: parsed.data.smtpSecure ? 1 : 0,
    smtp_user: parsed.data.smtpUser.trim(),
    smtp_pass: smtpPass,
    from_email: fromEmail,
    from_name: parsed.data.fromName?.trim() || current.from_name,
    domain,
  };

  if (!parsed.data.skipVerify) {
    const verify = await verifySmtp(next);
    if (!verify.ok) {
      return res.status(400).json({ error: 'SMTP no verificado', verify });
    }
  }

  saveSettings(next);
  res.json({ ok: true });
});

module.exports = router;
