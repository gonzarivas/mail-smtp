const express = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { sendMail } = require('../services/mail');
const { requireApiKey, requireAdmin } = require('../middleware/auth');
const { getSettings, listMailLogs, isSetupComplete } = require('../db');

const router = express.Router();

const sendLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes. Espera un minuto.' },
});

const emailListSchema = z.union([
  z.string().email(),
  z.array(z.string().email()).min(1),
]);

const attachmentSchema = z.object({
  filename: z.string().min(1).max(255),
  content: z.string().min(1),
  encoding: z.enum(['base64', 'utf8', 'utf-8']).optional().default('base64'),
  contentType: z.string().max(120).optional(),
  cid: z.string().max(120).optional(),
});

const MAX_ATTACHMENTS_BYTES = 15 * 1024 * 1024; // 15 MB total decoded

function normalizeAttachments(list, maxBytes = MAX_ATTACHMENTS_BYTES) {
  if (!Array.isArray(list) || !list.length) return undefined;
  let totalBytes = 0;
  const out = [];
  for (const item of list) {
    let rawContent = String(item.content || '');
    let inferredType = item.contentType || undefined;
    let enc = item.encoding || 'base64';

    const dataUriMatch = /^data:([^;,]+)?;base64,([\s\S]+)$/i.exec(rawContent.trim());
    if (dataUriMatch) {
      if (!inferredType && dataUriMatch[1]) inferredType = dataUriMatch[1].trim();
      rawContent = dataUriMatch[2];
      enc = 'base64';
    }

    const buf = enc === 'base64'
      ? Buffer.from(rawContent.replace(/\s+/g, ''), 'base64')
      : Buffer.from(rawContent, 'utf8');

    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      const mb = Math.round(maxBytes / (1024 * 1024));
      throw Object.assign(new Error(`Los archivos adjuntos superan el límite total de ${mb} MB.`), {
        status: 413,
        code: 'ATTACHMENTS_TOO_LARGE',
      });
    }

    out.push({
      filename: item.filename.trim(),
      content: buf,
      ...(inferredType ? { contentType: inferredType } : {}),
      ...(item.cid ? { cid: item.cid.trim() } : {}),
    });
  }
  return out;
}

const sendSchema = z.object({
  to: emailListSchema,
  cc: emailListSchema.optional(),
  bcc: emailListSchema.optional(),
  subject: z.string().min(1).max(200),
  html: z.string().optional(),
  text: z.string().optional(),
  replyTo: z.string().email().optional(),
  from: z.string().email().optional(),
  fromName: z.string().max(120).optional(),
  domain: z.string().max(120).optional(),
  attachments: z.array(attachmentSchema).max(10).optional(),
}).refine((data) => Boolean(data.html || data.text), {
  message: 'Debes enviar html o text',
});

router.post('/send', sendLimiter, requireApiKey, async (req, res) => {
  if (!isSetupComplete()) {
    return res.status(503).json({ error: 'Servicio no configurado' });
  }

  const parsed = sendSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Payload inválido',
      details: parsed.error.flatten(),
    });
  }

  try {
    const attachments = normalizeAttachments(parsed.data.attachments);
    const result = await sendMail({
      ...parsed.data,
      attachments,
      fromEmail: parsed.data.from || undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message,
      code: err.code || null,
    });
  }
});

router.post('/test', requireAdmin, async (req, res) => {
  if (!isSetupComplete()) {
    return res.status(503).json({ error: 'Servicio no configurado' });
  }

  const schema = z.object({
    to: z.string().email(),
    cc: emailListSchema.optional(),
    bcc: emailListSchema.optional(),
    from: z.string().email().optional(),
    attachments: z.array(attachmentSchema).max(5).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email de destino, CC, BCC o remitente inválido' });
  }

  const settings = getSettings();
  const effectiveFrom = parsed.data.from || settings.from_email;
  try {
    const attachments = normalizeAttachments(parsed.data.attachments, 10 * 1024 * 1024);
    const result = await sendMail({
      to: parsed.data.to,
      cc: parsed.data.cc || undefined,
      bcc: parsed.data.bcc || undefined,
      fromEmail: parsed.data.from || undefined,
      attachments,
      subject: 'Prueba de correo',
      html: `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0f1419;color:#e8eee9;border-radius:12px">
          <h1 style="margin:0 0 8px;font-size:22px;color:#9fefb0">Correo de prueba</h1>
          <p style="margin:0 0 16px;color:#a8b5ad;line-height:1.5">
            Si recibes este mensaje, tu servidor SMTP está configurado correctamente.
          </p>
          <p style="margin:0;font-size:13px;color:#7d8c84">
            Remitente: <strong style="color:#e8eee9">${effectiveFrom}</strong><br/>
            Dominio: <strong style="color:#e8eee9">${settings.domain}</strong>
          </p>
        </div>
      `,
      text: `Correo de prueba. Remitente: ${effectiveFrom}. Dominio: ${settings.domain}.`,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(err.status || 500).json({
      error: err.message,
      code: err.code || null,
    });
  }
});

router.get('/logs', requireAdmin, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  res.json({ logs: listMailLogs(limit) });
});

module.exports = router;
