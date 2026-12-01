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
} = require('../services/mail');

const router = express.Router();

router.use(requireAdmin);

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
  const suggest = await suggestDnsRecordsAsync(settings.domain, settings.smtp_host);
  let check = null;
  try {
    check = await checkDns(settings.domain, {
      selector: suggest.dkim?.selector || 'mail',
      expectedIp: suggest.publicIp || null,
      smtpHost: settings.smtp_host,
    });
    // Si ya existía un SPF (ej. Migadu/Google), actualiza el valor sugerido en la tabla para no perderlo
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
  res.json({ suggest, check });
});

router.post('/settings', async (req, res) => {
  const schema = z.object({
    smtpHost: z.string().min(1),
    smtpPort: z.coerce.number().int(),
    smtpSecure: z.boolean().optional().default(false),
    smtpUser: z.string().min(1),
    smtpPass: z.string().optional(),
    fromName: z.string().optional(),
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
  const next = {
    smtp_host: parsed.data.smtpHost.trim(),
    smtp_port: parsed.data.smtpPort,
    smtp_secure: parsed.data.smtpSecure ? 1 : 0,
    smtp_user: parsed.data.smtpUser.trim(),
    smtp_pass: smtpPass,
    from_email: current.from_email,
    from_name: parsed.data.fromName?.trim() || current.from_name,
    domain: current.domain,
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
