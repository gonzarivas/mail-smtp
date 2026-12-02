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
    imapConfig: null,
    mailboxes: [],
    aliases: [],
    inboxMessages: [],
    apiKeys: [],
    mailLogs: [],
    sequences: { users: 1, apiKeys: 1, mailLogs: 1, mailboxes: 1, aliases: 1, inboxMessages: 1 },
  };
}

function load() {
  if (!fs.existsSync(dbPath)) {
    const initial = defaultState();
    save(initial);
    return initial;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    const base = defaultState();
    return {
      ...base,
      ...raw,
      sequences: { ...base.sequences, ...(raw.sequences || {}) },
    };
  } catch {
    const initial = defaultState();
    save(initial);
    return initial;
  }
}

  function save(stateObj) {
    const tmp = `${dbPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(stateObj, null, 2), 'utf8');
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

  /* --- Symmetric encryption (AES-256-GCM) for stored mailbox/IMAP passwords --- */
  function encKey() {
    return crypto.createHash('sha256').update(ensureJwtSecret()).digest();
  }

  function encryptSecret(plain) {
    if (!plain) return null;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
    const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `enc:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  function decryptSecret(encoded) {
    if (!encoded) return '';
    if (!String(encoded).startsWith('enc:')) return String(encoded);
    try {
      const [, ivHex, tagHex, dataHex] = String(encoded).split(':');
      const decipher = crypto.createDecipheriv('aes-256-gcm', encKey(), Buffer.from(ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
      return decrypted.toString('utf8');
    } catch {
      return '';
    }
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

  /* --- IMAP Collector Config --- */
  function getImapConfig() {
    return state.imapConfig || null;
  }

  function saveImapConfig(patch) {
    const prev = state.imapConfig || {};
    state.imapConfig = {
      ...prev,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    persist();
    return state.imapConfig;
  }

  /* --- Managed Mailboxes --- */
  function listStoredMailboxes() {
    return [...state.mailboxes].sort((a, b) => a.email.localeCompare(b.email));
  }

  function findStoredMailbox(email) {
    const e = String(email || '').trim().toLowerCase();
    return state.mailboxes.find((m) => m.email === e) || null;
  }

  function upsertStoredMailbox({ email, domain, user, quota = 500, provider = 'coolify', password = null, dmsHash = null }) {
    const normEmail = String(email || '').trim().toLowerCase();
    const existing = state.mailboxes.find((m) => m.email === normEmail);
    const now = new Date().toISOString();
    if (existing) {
      existing.domain = domain || existing.domain;
      existing.user = user || existing.user;
      if (quota !== undefined && quota !== null) existing.quota = Number(quota);
      if (provider) existing.provider = provider;
      if (password) existing.password_enc = encryptSecret(password);
      if (dmsHash) existing.dms_hash = dmsHash;
      existing.updated_at = now;
      persist();
      return existing;
    }
    const row = {
      id: state.sequences.mailboxes++,
      email: normEmail,
      domain: String(domain || normEmail.split('@')[1] || '').toLowerCase(),
      user: String(user || normEmail.split('@')[0] || ''),
      quota: Number(quota) >= 0 ? Number(quota) : 500,
      provider,
      password_enc: password ? encryptSecret(password) : null,
      dms_hash: dmsHash || null,
      created_at: now,
      updated_at: now,
    };
    state.mailboxes.push(row);
    persist();
    return row;
  }

  function deleteStoredMailbox(email) {
    const normEmail = String(email || '').trim().toLowerCase();
    const before = state.mailboxes.length;
    state.mailboxes = state.mailboxes.filter((m) => m.email !== normEmail);
    if (state.mailboxes.length !== before) persist();
  }

  /* --- Masked Emails / Aliases --- */
  function listAliases() {
    return [...state.aliases].sort((a, b) => b.id - a.id);
  }

  function findAlias(email) {
    const normEmail = String(email || '').trim().toLowerCase();
    return state.aliases.find((a) => a.email === normEmail) || null;
  }

  function upsertAlias({
    email,
    domain,
    forwardTo,
    label = '',
    active = true,
    tagSubject = true,
    reverseAlias = true,
    provider = 'coolify',
  }) {
    const normEmail = String(email || '').trim().toLowerCase();
    const normForward = String(forwardTo || '').trim().toLowerCase();
    const existing = state.aliases.find((a) => a.email === normEmail);
    const now = new Date().toISOString();

    if (existing) {
      if (normForward) existing.forward_to = normForward;
      if (label !== undefined) existing.label = String(label || '').trim();
      if (active !== undefined) existing.active = Boolean(active);
      if (tagSubject !== undefined) existing.tag_subject = Boolean(tagSubject);
      if (reverseAlias !== undefined) existing.reverse_alias = Boolean(reverseAlias);
      if (provider) existing.provider = provider;
      existing.updated_at = now;
      persist();
      return existing;
    }

    const row = {
      id: state.sequences.aliases++,
      email: normEmail,
      domain: String(domain || normEmail.split('@')[1] || '').toLowerCase(),
      forward_to: normForward,
      label: String(label || '').trim(),
      active: Boolean(active),
      tag_subject: Boolean(tagSubject),
      reverse_alias: Boolean(reverseAlias),
      provider,
      received_count: 0,
      last_received_at: null,
      created_at: now,
      updated_at: now,
    };
    state.aliases.push(row);
    persist();
    return row;
  }

  function touchAliasReceived(email) {
    const row = findAlias(email);
    if (row) {
      row.received_count = (row.received_count || 0) + 1;
      row.last_received_at = new Date().toISOString();
      persist();
    }
  }

  function deleteAlias(email) {
    const normEmail = String(email || '').trim().toLowerCase();
    const before = state.aliases.length;
    state.aliases = state.aliases.filter((a) => a.email !== normEmail);
    if (state.aliases.length !== before) persist();
  }

  /* --- Inbox Messages & Reverse-Alias Threads --- */
  function listInboxMessages({ alias = '', limit = 100 } = {}) {
    const normAlias = String(alias || '').trim().toLowerCase();
    let list = [...state.inboxMessages];
    if (normAlias) {
      list = list.filter((m) => m.alias_email === normAlias || m.to_email === normAlias);
    }
    return list.sort((a, b) => b.id - a.id).slice(0, Math.min(Number(limit) || 100, 300));
  }

  function findInboxMessage(id) {
    const num = Number(id);
    return state.inboxMessages.find((m) => m.id === num) || null;
  }

  function findInboxMessageByReplyToken(token) {
    const t = String(token || '').trim().toLowerCase();
    if (!t) return null;
    return state.inboxMessages.find((m) => m.reply_token === t) || null;
  }

  function findInboxMessageByMessageId(messageId) {
    if (!messageId) return null;
    return state.inboxMessages.find((m) => m.message_id === messageId) || null;
  }

  function createInboxMessage({
    uid = null,
    mailbox = '',
    aliasEmail = '',
    fromEmail = '',
    fromName = '',
    toEmail = '',
    subject = '',
    text = '',
    html = '',
    attachments = [],
    messageId = '',
    references = '',
    forwardedTo = null,
  }) {
    const replyToken = crypto.randomBytes(6).toString('hex');
    const row = {
      id: state.sequences.inboxMessages++,
      uid,
      mailbox: String(mailbox || '').toLowerCase(),
      alias_email: String(aliasEmail || toEmail || '').toLowerCase(),
      reply_token: replyToken,
      from_email: String(fromEmail || '').toLowerCase(),
      from_name: String(fromName || ''),
      to_email: String(toEmail || '').toLowerCase(),
      subject: String(subject || '(Sin asunto)'),
      text: String(text || ''),
      html: String(html || ''),
      attachments: Array.isArray(attachments) ? attachments : [],
      message_id: String(messageId || ''),
      references: String(references || ''),
      forwarded_to: forwardedTo ? String(forwardedTo).toLowerCase() : null,
      read: false,
      replies: [],
      created_at: new Date().toISOString(),
    };
    state.inboxMessages.push(row);
    if (state.inboxMessages.length > 500) {
      state.inboxMessages = state.inboxMessages.slice(-500);
    }
    persist();
    return row;
  }

  function appendInboxReply(id, { fromEmail, toEmail, subject, text, messageId, via = 'dashboard' }) {
    const row = findInboxMessage(id);
    if (!row) return null;
    row.read = true;
    row.replies = row.replies || [];
    row.replies.push({
      from_email: fromEmail,
      to_email: toEmail,
      subject,
      text,
      message_id: messageId || null,
      via,
      created_at: new Date().toISOString(),
    });
    persist();
    return row;
  }

  function markInboxMessageRead(id, read = true) {
    const row = findInboxMessage(id);
    if (row) {
      row.read = Boolean(read);
      persist();
    }
    return row;
  }

  function deleteInboxMessage(id) {
    const num = Number(id);
    const before = state.inboxMessages.length;
    state.inboxMessages = state.inboxMessages.filter((m) => m.id !== num);
    if (state.inboxMessages.length !== before) persist();
  }

  /* --- Users, API Keys, Mail Logs --- */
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
    encryptSecret,
    decryptSecret,
    isSetupComplete,
    markSetupComplete,
    getSettings,
    saveSettings,
    getCpanelConfig,
    saveCpanelConfig,
    clearCpanelConfig,
    getImapConfig,
    saveImapConfig,
    listStoredMailboxes,
    findStoredMailbox,
    upsertStoredMailbox,
    deleteStoredMailbox,
    listAliases,
    findAlias,
    upsertAlias,
    touchAliasReceived,
    deleteAlias,
    listInboxMessages,
    findInboxMessage,
    findInboxMessageByReplyToken,
    findInboxMessageByMessageId,
    createInboxMessage,
    appendInboxReply,
    markInboxMessageRead,
    deleteInboxMessage,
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
