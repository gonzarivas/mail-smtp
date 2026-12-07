const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const {
  ensureJwtSecret,
  findApiKeyByHash,
  touchApiKey,
} = require('../db');

function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function generateApiKey() {
  const raw = `sm_${crypto.randomBytes(24).toString('hex')}`;
  return {
    raw,
    hash: hashApiKey(raw),
    prefix: raw.slice(0, 10),
  };
}

function signAdminToken(user) {
  const secret = ensureJwtSecret();
  return jwt.sign(
    { sub: user.id, email: user.email, role: 'admin' },
    secret,
    { expiresIn: '7d' }
  );
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const cookieToken = req.cookies?.admin_token;
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : cookieToken;

  if (!token) {
    return res.status(401).json({ error: 'No autenticado' });
  }

  try {
    const payload = jwt.verify(token, ensureJwtSecret());
    if (payload.role !== 'admin') {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Sesión inválida o expirada' });
  }
}

function requireApiKey(req, res, next) {
  const header = req.headers.authorization || '';
  const apiKeyHeader = req.headers['x-api-key'];
  let raw = null;

  if (apiKeyHeader) {
    raw = String(apiKeyHeader).trim();
  } else if (header.startsWith('Bearer ')) {
    raw = header.slice(7).trim();
  }

  if (!raw) {
    return res.status(401).json({
      error: 'API key requerida. Usa el header X-API-Key o Authorization: Bearer <key>',
    });
  }

  const row = findApiKeyByHash(hashApiKey(raw));
  if (!row) {
    return res.status(401).json({ error: 'API key inválida o revocada' });
  }

  touchApiKey(row.id);
  req.apiKey = row;
  next();
}

function requireAdminOrApiKey(req, res, next) {
  const header = req.headers.authorization || '';
  const apiKeyHeader = req.headers['x-api-key'];
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  // 1. Check API key (X-API-Key or Bearer sm_...)
  const rawKey = apiKeyHeader ? String(apiKeyHeader).trim() : (bearer.startsWith('sm_') ? bearer : '');
  if (rawKey) {
    const row = findApiKeyByHash(hashApiKey(rawKey));
    if (!row) {
      return res.status(401).json({ error: 'API key inválida o revocada' });
    }
    if (row.scope === 'send_only') {
      return res.status(403).json({
        error: 'Esta API key tiene permiso de solo envío (send_only) y no puede acceder a buzones ni configuración.',
        code: 'INSUFFICIENT_SCOPE',
      });
    }
    touchApiKey(row.id);
    req.apiKey = row;
    req.authVia = 'api';
    return next();
  }

  // 2. Check Admin JWT (Bearer JWT or cookie)
  const token = bearer || req.cookies?.admin_token;
  if (!token) {
    return res.status(401).json({ error: 'Autenticación requerida (sesión admin o API key)' });
  }
  try {
    const payload = jwt.verify(token, ensureJwtSecret());
    if (payload.role !== 'admin') {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    req.admin = payload;
    req.authVia = 'dashboard';
    return next();
  } catch {
    return res.status(401).json({ error: 'Sesión inválida o expirada' });
  }
}

module.exports = {
  hashApiKey,
  generateApiKey,
  signAdminToken,
  requireAdmin,
  requireApiKey,
  requireAdminOrApiKey,
};
