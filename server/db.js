const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'app.json');

function defaultState() {
  return {
    meta: {},
    users: [],
    settings: null,
    cpanel: null,
    apiKeys: [],
    mailLogs: [],
    sequences: { users: 1, apiKeys: 1, mailLogs: 1 },
  };
}

function load() {
  if (!fs.existsSync(dbPath)) {
    const initial = defaultState();
    save(initial);
    return initial;
  }
  try {
    return { ...defaultState(), ...JSON.parse(fs.readFileSync(dbPath, 'utf8')) };
  } catch {
    const initial = defaultState();
    save(initial);
    return initial;
  }
}

function save(state) {
  const tmp = `${dbPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, dbPath);
}

let state = load();

function persist() {
  save(state);
}

function getMeta(key) {
  return state.meta[key] ?? null;
}

function setMeta(key, value) {
  state.meta[key] = value;
  persist();
}

function ensureJwtSecret() {
  let secret = process.env.JWT_SECRET || getMeta('jwt_secret');
  if (!secret) {
    secret = crypto.randomBytes(48).toString('hex');
    setMeta('jwt_secret', secret);
  }
  return secret;
}

function isSetupComplete() {
  return getMeta('setup_complete') === '1';
}

function markSetupComplete() {
  setMeta('setup_complete', '1');
}

function getSettings() {
  return state.settings;
}

function saveSettings(data) {
  state.settings = {
    id: 1,
    ...data,
    updated_at: new Date().toISOString(),
  };
  persist();
  return state.settings;
}

function getCpanelConfig() {
  return state.cpanel || null;
}

function saveCpanelConfig({ url, user, token, allowSelfSigned = false }) {
  state.cpanel = {
    url: String(url || '').trim(),
    user: String(user || '').trim(),
    token: String(token || '').trim(),
    allow_self_signed: Boolean(allowSelfSigned),
    updated_at: new Date().toISOString(),
  };
  persist();
  return state.cpanel;
}

function clearCpanelConfig() {
  state.cpanel = null;
  persist();
}

function createUser(email, passwordHash) {
  const user = {
    id: state.sequences.users++,
    email,
    password_hash: passwordHash,
    created_at: new Date().toISOString(),
  };
  state.users.push(user);
  persist();
  return { id: user.id, email: user.email, created_at: user.created_at };
}

function findUserByEmail(email) {
  return state.users.find((u) => u.email === email) || null;
}

function getAdminUser() {
  if (!state.users.length) return null;
  const u = state.users[0];
  return { id: u.id, email: u.email, created_at: u.created_at };
}

function createApiKey(name, keyHash, keyPrefix) {
  const row = {
    id: state.sequences.apiKeys++,
    name,
    key_hash: keyHash,
    key_prefix: keyPrefix,
    created_at: new Date().toISOString(),
    last_used_at: null,
    revoked: 0,
  };
  state.apiKeys.push(row);
  persist();
  return {
    id: row.id,
    name: row.name,
    key_prefix: row.key_prefix,
    created_at: row.created_at,
    last_used_at: row.last_used_at,
    revoked: row.revoked,
  };
}

function listApiKeys() {
  return [...state.apiKeys]
    .sort((a, b) => b.id - a.id)
    .map(({ key_hash, ...rest }) => rest);
}

function findApiKeyByHash(keyHash) {
  return state.apiKeys.find((k) => k.key_hash === keyHash && !k.revoked) || null;
}

function touchApiKey(id) {
  const row = state.apiKeys.find((k) => k.id === id);
  if (row) {
    row.last_used_at = new Date().toISOString();
    persist();
  }
}

function revokeApiKey(id) {
  const row = state.apiKeys.find((k) => k.id === id);
  if (row) {
    row.revoked = 1;
    persist();
  }
}

function logMail({ toEmail, subject, status, error, messageId }) {
  state.mailLogs.push({
    id: state.sequences.mailLogs++,
    to_email: toEmail,
    subject,
    status,
    error: error || null,
    message_id: messageId || null,
    created_at: new Date().toISOString(),
  });
  if (state.mailLogs.length > 500) {
    state.mailLogs = state.mailLogs.slice(-500);
  }
  persist();
}

function listMailLogs(limit = 50) {
  return [...state.mailLogs].sort((a, b) => b.id - a.id).slice(0, limit);
}

module.exports = {
  dataDir,
  getMeta,
  setMeta,
  ensureJwtSecret,
  isSetupComplete,
  markSetupComplete,
  getSettings,
  saveSettings,
  getCpanelConfig,
  saveCpanelConfig,
  clearCpanelConfig,
  createUser,
  findUserByEmail,
  getAdminUser,
  createApiKey,
  listApiKeys,
  findApiKeyByHash,
  touchApiKey,
  revokeApiKey,
  logMail,
  listMailLogs,
};
