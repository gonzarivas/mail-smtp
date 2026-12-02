const fs = require('fs');

function envBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

const PLACEHOLDER_DOMAINS = new Set(['', 'example.com', 'tudominio.com', 'yourdomain.com']);
const PLACEHOLDER_PASSWORDS = new Set(['', 'ChangeMeNow123!', 'CambiaEstaClaveLarga123!']);

function resolvePublicUrl() {
  const raw = (
    process.env.PUBLIC_URL ||
    process.env.SERVICE_URL_API ||
    process.env.SERVICE_FQDN_API_3000 ||
    process.env.SERVICE_FQDN_API ||
    process.env.COOLIFY_URL ||
    ''
  ).split(',')[0].trim();
  if (!raw) return '';
  let url = /^https?:\/\//i.test(raw) ? raw.replace(/\/+$/, '') : `https://${raw.replace(/\/+$/, '')}`;
  // Coolify SERVICE_FQDN_*_3000 appends internal container port :3000 even when TLS is terminated on 443
  if (/^https:\/\/[^/]+:3000$/i.test(url)) {
    url = url.replace(/:3000$/i, '');
  }
  return url;
}

function getMailConfigDir() {
  const configured = (process.env.MAIL_CONFIG_DIR || '/mail-config').trim();
  if (configured && fs.existsSync(configured)) return configured;
  return configured;
}

function getDeployDefaults() {
  const domain = (process.env.MAIL_DOMAIN || '').trim().toLowerCase();
  const domainConfigured = !PLACEHOLDER_DOMAINS.has(domain);
  const localPart = (process.env.FROM_LOCAL_PART || process.env.MAIL_USER || 'noreply').trim();
  const smtpUser = (process.env.SMTP_USER || (domain ? `${localPart}@${domain}` : '')).trim();
  const smtpHost = (process.env.SMTP_HOST || (process.env.DEPLOY_MODE === 'coolify' ? 'mail' : '')).trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure = envBool(process.env.SMTP_SECURE, false);
  const smtpPass = (process.env.SMTP_PASS || process.env.MAIL_PASS || '').trim();
  const isDefaultPass = PLACEHOLDER_PASSWORDS.has(smtpPass);
  const fromName = (process.env.FROM_NAME || 'Dispatch').trim();
  const deployMode = process.env.DEPLOY_MODE || (smtpHost === 'mail' ? 'coolify' : 'custom');
  const coolify = deployMode === 'coolify' || smtpHost === 'mail';
  const publicUrl = resolvePublicUrl();
  const readyForExpress = Boolean(coolify && domainConfigured && smtpUser && smtpPass);

  return {
    deployMode,
    coolify,
    readyForExpress,
    domainConfigured,
    isDefaultPass,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPassSet: Boolean(smtpPass),
    // Never send the raw password to the browser; wizard uses a placeholder flag
    hasSmtpPass: Boolean(smtpPass),
    domain: domainConfigured ? domain : '',
    rawDomain: domain,
    fromLocalPart: localPart,
    fromName,
    publicUrl,
    mailConfigDir: getMailConfigDir(),
    notes: coolify
      ? [
          'SMTP interno en la red Docker de Coolify (mail:587).',
          'El buzón y las claves DKIM se inicializan automáticamente en cada despliegue.',
          'La IP pública del servidor y el TXT DKIM se detectan automáticamente para tus DNS.',
        ]
      : [],
  };
}

function getSmtpCredentialsFromEnv() {
  const defaults = getDeployDefaults();
  if (!defaults.smtpHost || !defaults.smtpUser || !defaults.domainConfigured) return null;
  const smtpPass = (process.env.SMTP_PASS || process.env.MAIL_PASS || '').trim();
  if (!smtpPass) return null;
  return {
    smtp_host: defaults.smtpHost,
    smtp_port: defaults.smtpPort,
    smtp_secure: defaults.smtpSecure ? 1 : 0,
    smtp_user: defaults.smtpUser,
    smtp_pass: smtpPass,
    from_email: `${defaults.fromLocalPart}@${defaults.domain}`.toLowerCase(),
    from_name: defaults.fromName,
    domain: defaults.domain,
  };
}

module.exports = {
  envBool,
  resolvePublicUrl,
  getMailConfigDir,
  getDeployDefaults,
  getSmtpCredentialsFromEnv,
};
