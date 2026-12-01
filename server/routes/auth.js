const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { findUserByEmail, isSetupComplete } = require('../db');
const { signAdminToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  if (!isSetupComplete()) {
    return res.status(400).json({ error: 'Completa primero la configuración inicial' });
  }

  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email y contraseña requeridos' });
  }

  const user = findUserByEmail(parsed.data.email.toLowerCase());
  if (!user) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  const ok = await bcrypt.compare(parsed.data.password, user.password_hash);
  if (!ok) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  const token = signAdminToken(user);
  res.cookie('admin_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({
    ok: true,
    token,
    admin: { id: user.id, email: user.email },
  });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('admin_token');
  res.json({ ok: true });
});

router.get('/session', requireAdmin, (req, res) => {
  res.json({ ok: true, admin: { email: req.admin.email } });
});

module.exports = router;
