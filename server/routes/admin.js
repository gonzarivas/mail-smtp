const express = require('express');
const { z } = require('zod');
const {
  listApiKeys,
  createApiKey,
  revokeApiKey,
  getSettings,
  saveSettings,
} = require('../db');
const { requireAdmin, generateApiKey } = require('../middleware/auth');
const { resolvePublicUrl } = require('../config');
const {
  verifySmtp,
  suggestDnsRecordsAsync,
  checkDns,
  extractDomain,
} = require('../services/mail');
const {
  testCpanelConnection,
  syncDnsToCpanel,
} = require('../services/cpanel');

const router = express.Router();

router.use(requireAdmin);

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

router.get('/overview', (req, res) => {
  const settings = getSettings();
  const keys = listApiKeys();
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
        }
      : null,
    apiKeys: keys,
    publicUrl: resolvePublicUrl() || `${req.protocol}://${req.get('host')}`,
  });
});

router.get('/api-keys', (_req, res) => {
  res.json({ apiKeys: listApiKeys() });
});

router.post('/api-keys', (req, res) => {
  const schema = z.object({
    name: z.string().min(1).max(80).default('Nueva clave'),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Nombre inválido' });
  }

  const generated = generateApiKey();
  const row = createApiKey(parsed.data.name, generated.hash, generated.prefix);
  res.json({
    apiKey: generated.raw,
    record: row,
    warning: 'Guarda la clave ahora; no se volverá a mostrar completa.',
  });
});

router.post('/api-keys/:id/revoke', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'ID inválido' });
  }
  revokeApiKey(id);
  res.json({ ok: true });
});

router.get('/dns', async (_req, res) => {
  const settings = getSettings();
  if (!settings) {
    return res.status(400).json({ error: 'Sin configuración' });
  }
  res.json(await buildAdminDnsBundle(settings));
});

router.post('/cpanel/test', async (req, res) => {
  const settings = getSettings();
  const schema = z.object({
    cpanelUrl: z.string().min(1),
    cpanelUser: z.string().min(1),
    cpanelToken: z.string().min(1),
    domain: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa URL de cPanel, usuario y API Token' });
  }
  const domain = extractDomain(parsed.data.domain || settings?.domain || '');
  if (!domain) return res.status(400).json({ error: 'Dominio requerido' });
  try {
    const result = await testCpanelConnection({ ...parsed.data, domain });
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
  const schema = z.object({
    cpanelUrl: z.string().min(1),
    cpanelUser: z.string().min(1),
    cpanelToken: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa URL de cPanel, usuario y API Token' });
  }
  try {
    const bundle = await buildAdminDnsBundle(settings);
    const synced = await syncDnsToCpanel({
      ...parsed.data,
      domain: settings.domain,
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

  const next = {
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
