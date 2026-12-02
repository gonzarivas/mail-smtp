const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const {
  isSetupComplete,
  markSetupComplete,
  saveSettings,
  createUser,
  findUserByEmail,
  createApiKey,
  ensureJwtSecret,
  dataDir,
} = require('./db');
const { envBool, getSmtpCredentialsFromEnv } = require('./config');
const { generateApiKey } = require('./middleware/auth');

ensureJwtSecret();

async function runAutoBootstrap() {
  if (isSetupComplete()) return;
  if (!envBool(process.env.AUTO_SETUP, true)) return;

  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const envSmtp = getSmtpCredentialsFromEnv();

  if (!adminEmail || adminPassword.length < 8 || !envSmtp) return;

  try {
    if (!findUserByEmail(adminEmail)) {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      createUser(adminEmail, passwordHash);
    }
    saveSettings({ provider: 'coolify', ...envSmtp });
    const apiKey = generateApiKey();
    createApiKey('Clave inicial (auto-bootstrap)', apiKey.hash, apiKey.prefix);
    markSetupComplete();

    console.log('────────────────────────────────────────────────────────');
    console.log('Auto-bootstrap Coolify completado automáticamente.');
    console.log(`Admin: ${adminEmail}`);
    console.log(`Remitente: ${envSmtp.from_email} (${envSmtp.smtp_host}:${envSmtp.smtp_port})`);
    console.log(`API Key inicial (guárdala): ${apiKey.raw}`);
    console.log('────────────────────────────────────────────────────────');
  } catch (err) {
    console.error('Error en auto-bootstrap:', err.message);
  }
}

const setupRoutes = require('./routes/setup');
const authRoutes = require('./routes/auth');
const mailRoutes = require('./routes/mail');
const adminRoutes = require('./routes/admin');
const mailboxesRoutes = require('./routes/mailboxes');
const domainsRoutes = require('./routes/domains');
const { startInboxWorker } = require('./services/inbox');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    setupComplete: isSetupComplete(),
    dataDir,
  });
});

app.use('/api/setup', setupRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/mail', mailRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/mailboxes', mailboxesRoutes);
app.use('/api/domains', domainsRoutes);

const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

runAutoBootstrap().finally(() => {
  startInboxWorker();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SMTP Mail API escuchando en puerto ${PORT}`);
    console.log(`Datos en: ${dataDir}`);
    console.log(`Setup completo: ${isSetupComplete() ? 'sí' : 'no (abre el panel para configurar)'}`);
  });
});
