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

const sendSchema = z.object({
  to: z.union([z.string().email(), z.array(z.string().email()).min(1)]),
  subject: z.string().min(1).max(200),
  html: z.string().optional(),
  text: z.string().optional(),
  replyTo: z.string().email().optional(),
  from: z.string().email().optional(),
  fromName: z.string().max(120).optional(),
  domain: z.string().max(120).optional(),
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
    const result = await sendMail({
      ...parsed.data,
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
    from: z.string().email().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email de destino o remitente inválido' });
  }

  const settings = getSettings();
  const effectiveFrom = parsed.data.from || settings.from_email;
  try {
    const result = await sendMail({
      to: parsed.data.to,
      fromEmail: parsed.data.from || undefined,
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
