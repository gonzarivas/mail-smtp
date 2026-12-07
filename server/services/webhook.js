const crypto = require('crypto');
const { getWebhookConfig } = require('../db');

function signPayload(secret, timestamp, rawBody) {
  if (!secret) return '';
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(`${timestamp}.${rawBody}`, 'utf8');
  return `sha256=${hmac.digest('hex')}`;
}

async function postWebhook({ url, secret, event, data, timeoutMs = 8000 }) {
  const timestamp = Math.floor(Date.now() / 1000);
  const bodyObj = {
    id: `evt_${crypto.randomBytes(8).toString('hex')}`,
    event,
    timestamp: new Date(timestamp * 1000).toISOString(),
    data,
  };
  const rawBody = JSON.stringify(bodyObj);
  const signature = signPayload(secret, timestamp, rawBody);

  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'CorreoAPI-Webhook/1.0',
    'X-Correo-Event': event,
    'X-Correo-Timestamp': String(timestamp),
  };
  if (signature) {
    headers['X-Correo-Signature'] = signature;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: rawBody,
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text().catch(() => '');
  return {
    ok: res.ok,
    status: res.status,
    responsePreview: text.slice(0, 300),
  };
}

function dispatchIncomingWebhook(event, data) {
  const cfg = getWebhookConfig({ includeSecret: true });
  if (!cfg.enabled || !cfg.url) return;
  if (Array.isArray(cfg.events) && cfg.events.length && !cfg.events.includes(event)) return;

  postWebhook({
    url: cfg.url,
    secret: cfg.secret,
    event,
    data,
  }).catch((err) => {
    console.warn(`[webhook] Falló envío de ${event} a ${cfg.url}: ${err.message}`);
  });
}

async function sendTestWebhook({ urlOverride = '' } = {}) {
  const cfg = getWebhookConfig({ includeSecret: true });
  const targetUrl = String(urlOverride || cfg.url || '').trim();
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    throw new Error('Configura primero una URL válida (https://...) para el Webhook');
  }
  return postWebhook({
    url: targetUrl,
    secret: cfg.secret,
    event: 'webhook.test',
    data: {
      message: 'Evento de prueba enviado desde Correo API',
      fromEmail: 'cliente@ejemplo.com',
      toEmail: 'ventas@tudominio.com',
      subject: 'Prueba de Webhook en tiempo real',
    },
  });
}

module.exports = {
  dispatchIncomingWebhook,
  sendTestWebhook,
};
