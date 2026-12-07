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
    webhook: null,
    domains: [],
    mailboxes: [],
    aliases: [],
    inboxMessages: [],
    apiKeys: [],
    mailLogs: [],
    sequences: { users: 1, apiKeys: 1, mailLogs: 1, domains: 1, mailboxes: 1, aliases: 1, inboxMessages: 1 },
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
    delete state.meta.manual_wizard_reset;
    setMeta('setup_complete', '1');
  }

  function resetAllData() {
    state = defaultState();
    state.meta.manual_wizard_reset = '1';
    lastTouchPersistMap.clear();
    persist();
  }

  function normDomain(val) {
    if (!val) return '';
    const s = String(val).trim().toLowerCase();
    const d = s.includes('@') ? s.split('@').pop() : s;
    return d.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  }

  function getSettings() {
    return state.settings;
  }

  function syncDomainFromSettings(settingsObj) {
    if (!settingsObj) return;
    const dom = normDomain(settingsObj.domain || settingsObj.from_email);
    if (!dom || !dom.includes('.')) return;
    if (!Array.isArray(state.domains)) state.domains = [];
    const now = new Date().toISOString();
    const existing = state.domains.find((d) => d.domain === dom);
    state.domains.forEach((d) => { d.active = false; });
    if (existing) {
      existing.provider = settingsObj.provider || existing.provider || 'coolify';
      existing.from_email = settingsObj.from_email || existing.from_email || `noreply@${dom}`;
      existing.from_name = settingsObj.from_name ?? existing.from_name ?? 'Dispatch';
      existing.smtp_host = settingsObj.smtp_host || existing.smtp_host || 'mail';
      existing.smtp_port = Number(settingsObj.smtp_port) || existing.smtp_port || 587;
      existing.smtp_secure = Boolean(settingsObj.smtp_secure);
      existing.smtp_user = settingsObj.smtp_user ?? existing.smtp_user ?? '';
      if (settingsObj.smtp_pass) {
        existing.smtp_pass_enc = encryptSecret(settingsObj.smtp_pass);
      }
      existing.active = true;
      existing.updated_at = now;
    } else {
      state.domains.push({
        id: state.sequences.domains++,
        domain: dom,
        provider: settingsObj.provider || (settingsObj.smtp_host === 'mail' ? 'coolify' : 'custom'),
        from_email: settingsObj.from_email || `noreply@${dom}`,
        from_name: settingsObj.from_name || 'Dispatch',
        smtp_host: settingsObj.smtp_host || 'mail',
        smtp_port: Number(settingsObj.smtp_port) || 587,
        smtp_secure: Boolean(settingsObj.smtp_secure),
        smtp_user: settingsObj.smtp_user || `noreply@${dom}`,
        smtp_pass_enc: settingsObj.smtp_pass ? encryptSecret(settingsObj.smtp_pass) : null,
        active: true,
        created_at: now,
        updated_at: now,
      });
    }
  }

  function ensureDomainsSeeded() {
    if (!Array.isArray(state.domains)) state.domains = [];
    if (state.domains.length === 0 && state.settings) {
      const dom = normDomain(state.settings.domain || state.settings.from_email);
      if (dom && dom.includes('.')) {
        syncDomainFromSettings({ ...state.settings, domain: dom });
        persist();
      }
    }
    return state.domains;
  }

  function saveSettings(data) {
    const dom = normDomain(data.domain || data.from_email);
    state.settings = {
      id: 1,
      ...data,
      domain: dom || data.domain || '',
      updated_at: new Date().toISOString(),
    };
    if (dom) {
      syncDomainFromSettings(state.settings);
    }
    persist();
    return state.settings;
  }

  function listManagedDomains() {
    ensureDomainsSeeded();
    return [...state.domains].sort((a, b) => {
      if (a.active && !b.active) return -1;
      if (!a.active && b.active) return 1;
      return a.domain.localeCompare(b.domain);
    });
  }

  function findManagedDomain(domain) {
    ensureDomainsSeeded();
    const dom = normDomain(domain);
    return state.domains.find((d) => d.domain === dom) || null;
  }

  function getActiveManagedDomain() {
    ensureDomainsSeeded();
    return state.domains.find((d) => d.active) || state.domains[0] || null;
  }

  function upsertManagedDomain({
    domain,
    provider,
    fromEmail,
    fromName,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    active,
  }) {
    ensureDomainsSeeded();
    const dom = normDomain(domain);
    if (!dom || !dom.includes('.')) throw new Error('Dominio inválido');
    const now = new Date().toISOString();
    let row = state.domains.find((d) => d.domain === dom);
    const shouldActivate = active !== undefined ? Boolean(active) : (state.domains.length === 0);

    if (shouldActivate) {
      state.domains.forEach((d) => { d.active = false; });
    }

    if (row) {
      if (provider !== undefined) row.provider = provider;
      if (fromEmail !== undefined) row.from_email = fromEmail;
      if (fromName !== undefined) row.from_name = fromName;
      if (smtpHost !== undefined) row.smtp_host = smtpHost;
      if (smtpPort !== undefined) row.smtp_port = Number(smtpPort);
      if (smtpSecure !== undefined) row.smtp_secure = Boolean(smtpSecure);
      if (smtpUser !== undefined) row.smtp_user = smtpUser;
      if (smtpPass) row.smtp_pass_enc = encryptSecret(smtpPass);
      if (shouldActivate) row.active = true;
      row.updated_at = now;
    } else {
      row = {
        id: state.sequences.domains++,
        domain: dom,
        provider: provider || 'coolify',
        from_email: fromEmail || `noreply@${dom}`,
        from_name: fromName || 'Dispatch',
        smtp_host: smtpHost || 'mail',
        smtp_port: Number(smtpPort) || 587,
        smtp_secure: Boolean(smtpSecure),
        smtp_user: smtpUser || `noreply@${dom}`,
        smtp_pass_enc: smtpPass ? encryptSecret(smtpPass) : null,
        active: shouldActivate,
        created_at: now,
        updated_at: now,
      };
      state.domains.push(row);
    }

    if (row.active) {
      const prev = state.settings || {};
      state.settings = {
        id: 1,
        ...prev,
        provider: row.provider || prev.provider || 'coolify',
        domain: row.domain,
        from_email: row.from_email,
        from_name: row.from_name,
        smtp_host: row.smtp_host || prev.smtp_host || 'mail',
        smtp_port: Number(row.smtp_port || prev.smtp_port || 587),
        smtp_secure: Boolean(row.smtp_secure),
        smtp_user: row.smtp_user || prev.smtp_user || '',
        smtp_pass: row.smtp_pass_enc ? decryptSecret(row.smtp_pass_enc) : (prev.smtp_pass || ''),
        updated_at: now,
      };
    }

    persist();
    return row;
  }

  function setActiveManagedDomain(domain) {
    ensureDomainsSeeded();
    const dom = normDomain(domain);
    const target = state.domains.find((d) => d.domain === dom);
    if (!target) throw new Error(`El dominio ${dom} no está registrado`);
    const now = new Date().toISOString();
    state.domains.forEach((d) => { d.active = d.domain === dom; });
    const prev = state.settings || {};
    state.settings = {
      id: 1,
      ...prev,
      provider: target.provider || prev.provider || 'coolify',
      domain: target.domain,
      from_email: target.from_email,
      from_name: target.from_name,
      smtp_host: target.smtp_host || prev.smtp_host || 'mail',
      smtp_port: Number(target.smtp_port || prev.smtp_port || 587),
      smtp_secure: Boolean(target.smtp_secure),
      smtp_user: target.smtp_user || prev.smtp_user || '',
      smtp_pass: target.smtp_pass_enc ? decryptSecret(target.smtp_pass_enc) : (prev.smtp_pass || ''),
      updated_at: now,
    };
    persist();
    return target;
  }

  function deleteManagedDomainRecord(domain) {
    ensureDomainsSeeded();
    const dom = normDomain(domain);
    const wasActive = state.domains.some((d) => d.domain === dom && d.active);
    state.domains = state.domains.filter((d) => d.domain !== dom);

    if (wasActive) {
      if (state.domains.length > 0) {
        setActiveManagedDomain(state.domains[0].domain);
        return { nextActive: state.domains[0].domain };
      }
      if (state.settings) {
        state.settings = {
          ...state.settings,
          domain: '',
          from_email: '',
          smtp_user: state.settings.provider === 'coolify' ? '' : state.settings.smtp_user,
          updated_at: new Date().toISOString(),
        };
      }
    }
    persist();
    return { nextActive: state.domains.find((d) => d.active)?.domain || null };
  }

  function deleteInboxMessagesByDomain(domain) {
    const dom = normDomain(domain);
    if (!dom || !Array.isArray(state.inboxMessages)) return 0;
    const suffix = `@${dom}`;
    const before = state.inboxMessages.length;
    state.inboxMessages = state.inboxMessages.filter((m) => {
      const a = String(m.alias_email || '').toLowerCase();
      const t = String(m.to_email || '').toLowerCase();
      const mb = String(m.mailbox || '').toLowerCase();
      return !a.endsWith(suffix) && !t.endsWith(suffix) && !mb.endsWith(suffix);
    });
    const removed = before - state.inboxMessages.length;
    if (removed > 0) persist();
    return removed;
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

  function upsertStoredMailbox({
    email,
    domain,
    user,
    quota = 500,
    provider = 'coolify',
    password = null,
    dmsHash = null,
    forwardTo = undefined,
    forwardActive = undefined,
    forwardTagSubject = undefined,
    forwardReverseAlias = undefined,
  }) {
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
      if (forwardTo !== undefined) existing.forward_to = String(forwardTo || '').trim().toLowerCase();
      if (forwardActive !== undefined) existing.forward_active = Boolean(forwardActive);
      if (forwardTagSubject !== undefined) existing.forward_tag_subject = Boolean(forwardTagSubject);
      if (forwardReverseAlias !== undefined) existing.forward_reverse_alias = Boolean(forwardReverseAlias);
      existing.updated_at = now;
      persist();
      return existing;
    }
    const cleanFwd = String(forwardTo || '').trim().toLowerCase();
    const row = {
      id: state.sequences.mailboxes++,
      email: normEmail,
      domain: String(domain || normEmail.split('@')[1] || '').toLowerCase(),
      user: String(user || normEmail.split('@')[0] || ''),
      quota: Number(quota) >= 0 ? Number(quota) : 500,
      provider,
      password_enc: password ? encryptSecret(password) : null,
      dms_hash: dmsHash || null,
      forward_to: cleanFwd,
      forward_active: forwardActive !== undefined ? Boolean(forwardActive && cleanFwd) : Boolean(cleanFwd),
      forward_tag_subject: forwardTagSubject !== undefined ? Boolean(forwardTagSubject) : true,
      forward_reverse_alias: forwardReverseAlias !== undefined ? Boolean(forwardReverseAlias) : true,
      created_at: now,
      updated_at: now,
    };
    state.mailboxes.push(row);
    persist();
    return row;
  }

  function updateStoredMailboxForwarding(email, { forwardTo, active, tagSubject, reverseAlias } = {}) {
    const normEmail = String(email || '').trim().toLowerCase();
    let existing = state.mailboxes.find((m) => m.email === normEmail);
    const now = new Date().toISOString();
    if (!existing) {
      existing = upsertStoredMailbox({ email: normEmail });
    }
    if (forwardTo !== undefined) {
      existing.forward_to = String(forwardTo || '').trim().toLowerCase();
    }
    if (tagSubject !== undefined) {
      existing.forward_tag_subject = Boolean(tagSubject);
    } else if (existing.forward_tag_subject === undefined) {
      existing.forward_tag_subject = true;
    }
    if (reverseAlias !== undefined) {
      existing.forward_reverse_alias = Boolean(reverseAlias);
    } else if (existing.forward_reverse_alias === undefined) {
      existing.forward_reverse_alias = true;
    }
    if (active !== undefined) {
      existing.forward_active = Boolean(active && existing.forward_to);
    } else {
      existing.forward_active = Boolean(existing.forward_to);
    }
    existing.updated_at = now;
    persist();
    return existing;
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
      text: String(text || '').slice(0, 100_000),
      html: String(html || '').slice(0, 250_000),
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

  function findUserById(id) {
    const num = Number(id);
    return state.users.find((u) => u.id === num) || state.users[0] || null;
  }

  function updateUserCredentials(id, { email, passwordHash } = {}) {
    const u = findUserById(id);
    if (!u) return null;
    if (email) {
      const norm = String(email).trim().toLowerCase();
      const conflict = state.users.find((other) => other.id !== u.id && other.email === norm);
      if (conflict) throw new Error('Ya existe otro usuario con ese correo');
      u.email = norm;
    }
    if (passwordHash) {
      u.password_hash = passwordHash;
    }
    u.updated_at = new Date().toISOString();
    persist();
    return { id: u.id, email: u.email, created_at: u.created_at };
  }

  function getAdminUser() {
    if (!state.users.length) return null;
    const u = state.users[0];
    return { id: u.id, email: u.email, created_at: u.created_at };
  }

  function getWebhookConfig({ includeSecret = false } = {}) {
    const w = state.webhook;
    if (!w) {
      return {
        url: '',
        enabled: false,
        events: ['alias.received', 'mailbox.forwarded', 'collector.received'],
        hasSecret: false,
        ...(includeSecret ? { secret: '' } : {}),
        updatedAt: null,
      };
    }
    const secret = w.secret_enc ? decryptSecret(w.secret_enc) : '';
    return {
      url: w.url || '',
      enabled: Boolean(w.enabled && w.url),
      events: Array.isArray(w.events) && w.events.length
        ? w.events
        : ['alias.received', 'mailbox.forwarded', 'collector.received'],
      hasSecret: Boolean(secret),
      ...(includeSecret ? { secret } : {}),
      updatedAt: w.updated_at || null,
    };
  }

  function saveWebhookConfig({ url, enabled, secret, events } = {}) {
    const prev = state.webhook || {};
    const cleanUrl = url !== undefined ? String(url || '').trim() : (prev.url || '');
    let nextSecretEnc = prev.secret_enc || null;
    if (secret !== undefined && secret !== null) {
      const s = String(secret).trim();
      if (s) nextSecretEnc = encryptSecret(s);
    } else if (!nextSecretEnc) {
      nextSecretEnc = encryptSecret(`whsec_${crypto.randomBytes(20).toString('hex')}`);
    }
    const nextEvents = Array.isArray(events) && events.length
      ? events
      : (prev.events || ['alias.received', 'mailbox.forwarded', 'collector.received']);

    state.webhook = {
      url: cleanUrl,
      enabled: enabled !== undefined ? Boolean(enabled && cleanUrl) : Boolean(cleanUrl),
      secret_enc: nextSecretEnc,
      events: nextEvents,
      updated_at: new Date().toISOString(),
    };
    persist();
    return getWebhookConfig({ includeSecret: false });
  }

  const lastTouchPersistMap = new Map();

  function createApiKey(name, keyHash, keyPrefix, rawKey = '', scope = 'full') {
    const keyEnc = rawKey ? encryptSecret(rawKey) : null;
    const validScope = scope === 'send_only' ? 'send_only' : 'full';
    const row = {
      id: state.sequences.apiKeys++,
      name,
      key_hash: keyHash,
      key_enc: keyEnc,
      key_prefix: keyPrefix,
      scope: validScope,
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
      scope: row.scope,
      created_at: row.created_at,
      last_used_at: row.last_used_at,
      revoked: row.revoked,
      can_reveal: Boolean(row.key_enc),
    };
  }

  function listApiKeys() {
    return [...state.apiKeys]
      .sort((a, b) => b.id - a.id)
      .map(({ key_hash, key_enc, ...rest }) => ({
        ...rest,
        scope: rest.scope || 'full',
        can_reveal: Boolean(key_enc) && !rest.revoked,
      }));
  }

  function revealApiKey(id) {
    const row = state.apiKeys.find((k) => k.id === id);
    if (!row || row.revoked || !row.key_enc) return null;
    return decryptSecret(row.key_enc) || null;
  }

  function findApiKeyByHash(keyHash) {
    return state.apiKeys.find((k) => k.key_hash === keyHash && !k.revoked) || null;
  }

  function touchApiKey(id) {
    const row = state.apiKeys.find((k) => k.id === id);
    if (row) {
      row.last_used_at = new Date().toISOString();
      const nowMs = Date.now();
      const lastPersisted = lastTouchPersistMap.get(id) || 0;
      if (nowMs - lastPersisted >= 60_000) {
        lastTouchPersistMap.set(id, nowMs);
        persist();
      }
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
    resetAllData,
    getSettings,
    saveSettings,
    ensureDomainsSeeded,
    listManagedDomains,
    findManagedDomain,
    getActiveManagedDomain,
    upsertManagedDomain,
    setActiveManagedDomain,
    deleteManagedDomainRecord,
    deleteInboxMessagesByDomain,
    getCpanelConfig,
    saveCpanelConfig,
    clearCpanelConfig,
    getImapConfig,
    saveImapConfig,
    listStoredMailboxes,
    findStoredMailbox,
    upsertStoredMailbox,
    updateStoredMailboxForwarding,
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
    findUserById,
    updateUserCredentials,
    getAdminUser,
    getWebhookConfig,
    saveWebhookConfig,
    createApiKey,
    listApiKeys,
    revealApiKey,
    findApiKeyByHash,
    touchApiKey,
    revokeApiKey,
    logMail,
    listMailLogs,
  };
