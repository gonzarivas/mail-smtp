const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const { execFileSync } = require('child_process');
const {
  getSettings,
  saveSettings,
  listManagedDomains,
  findManagedDomain,
  getCpanelConfig,
  getImapConfig,
  decryptSecret,
  listStoredMailboxes,
  findStoredMailbox,
  upsertStoredMailbox,
  updateStoredMailboxForwarding,
  deleteStoredMailbox,
  listAliases,
  findAlias,
  upsertAlias,
  deleteAlias,
} = require('../db');
const { getMailConfigDir } = require('../config');
const { extractDomain, createPublicDnsResolver, publicDnsLookup } = require('./mail');
const {
  listCpanelDomains,
  listCpanelEmails,
  createCpanelEmail,
  changeCpanelEmailPassword,
  deleteCpanelEmail,
  getCpanelClientSettings,
  listCpanelForwarders,
  addCpanelForwarder,
  deleteCpanelForwarder,
} = require('./cpanel');

/* ============================================================================
   PROVIDER & COLLECTOR RESOLUTION
   ============================================================================ */
function getActiveProvider() {
  const settings = getSettings();
  if (!settings) return 'coolify';
  if (settings.provider && ['coolify', 'cpanel', 'custom'].includes(settings.provider)) {
    return settings.provider;
  }
  if (settings.smtp_host === 'mail') return 'coolify';
  if (getCpanelConfig()?.token) return 'cpanel';
  return 'custom';
}

function getSavedCpanelCreds() {
  const cfg = getCpanelConfig();
  if (!cfg || !cfg.token || !cfg.url || !cfg.user) return null;
  return {
    cpanelUrl: cfg.url,
    cpanelUser: cfg.user,
    cpanelToken: cfg.token,
    allowSelfSigned: Boolean(cfg.allow_self_signed),
  };
}

/**
 * The collector mailbox is where masked aliases forward so the IMAP worker
 * can capture full original info, tag subject/body, and handle Reverse-Alias replies.
 */
function getCollectorEmail(domain = '') {
  const dom = extractDomain(domain);
  if (dom) {
    const managed = findManagedDomain(dom);
    if (managed?.smtp_user && String(managed.smtp_user).includes('@')) {
      return String(managed.smtp_user).trim().toLowerCase();
    }
  }
  const imapCfg = getImapConfig();
  if (imapCfg?.user) return String(imapCfg.user).trim().toLowerCase();
  const settings = getSettings();
  if (settings?.smtp_user && settings.smtp_user.includes('@')) {
    return settings.smtp_user.trim().toLowerCase();
  }
  if (settings?.from_email && settings.from_email.includes('@')) return settings.from_email.trim().toLowerCase();
  return '';
}

/* ============================================================================
   DOCKER-MAILSERVER (COOLIFY) NATIVE FILE HELPERS
   ============================================================================ */
function dmsPaths() {
  const dir = getMailConfigDir();
  return {
    dir,
    accountsFile: path.join(dir, 'postfix-accounts.cf'),
    virtualFile: path.join(dir, 'postfix-virtual.cf'),
  };
}

function canUseDmsFiles() {
  const { dir } = dmsPaths();
  try {
    return Boolean(dir && fs.existsSync(dir));
  } catch {
    return false;
  }
}

/**
 * Generates an official Dovecot/DMS {SHA512-CRYPT}$6$... hash using openssl (installed in Alpine).
 * Falls back to {SHA512} salted digest if openssl is unavailable (e.g. Windows dev).
 */
function generateDmsPasswordHash(password) {
  const pw = String(password || '');
  if (!pw) throw new Error('Contraseña requerida');
  try {
    const out = execFileSync('openssl', ['passwd', '-6', '-stdin'], {
      input: `${pw}\n`,
      encoding: 'utf8',
      timeout: 5000,
    }).trim();
    if (out.startsWith('$6$')) {
      return `{SHA512-CRYPT}${out}`;
    }
  } catch {
    // Fallback below (e.g. local Windows dev without openssl in PATH)
  }
  const salt = crypto.randomBytes(8);
  const digest = crypto.createHash('sha512').update(Buffer.concat([Buffer.from(pw, 'utf8'), salt])).digest();
  return `{SSHA512}${Buffer.concat([digest, salt]).toString('base64')}`;
}

function readDmsAccounts() {
  const { accountsFile } = dmsPaths();
  if (!fs.existsSync(accountsFile)) return [];
  const lines = fs.readFileSync(accountsFile, 'utf8').split(/\r?\n/);
  const list = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('|');
    if (idx <= 0) continue;
    const email = trimmed.slice(0, idx).trim().toLowerCase();
    const hash = trimmed.slice(idx + 1).trim();
    const [user, domain] = email.split('@');
    if (!user || !domain) continue;
    list.push({ email, user, domain, hash });
  }
  return list;
}

function writeDmsAccount(email, dmsHash) {
  const { dir, accountsFile } = dmsPaths();
  if (!fs.existsSync(dir)) {
    throw new Error(`No se encontró el volumen mail-config en ${dir}. Verifica el despliegue en Coolify.`);
  }
  const norm = String(email).trim().toLowerCase();
  const lines = fs.existsSync(accountsFile)
    ? fs.readFileSync(accountsFile, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0)
    : [];

  let updated = false;
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('#') && trimmed.toLowerCase().startsWith(`${norm}|`)) {
      updated = true;
      return `${norm}|${dmsHash}`;
    }
    return line;
  });
  if (!updated) next.push(`${norm}|${dmsHash}`);
  fs.writeFileSync(accountsFile, `${next.join('\n')}\n`, 'utf8');
}

function removeDmsAccount(email) {
  const { accountsFile } = dmsPaths();
  if (!fs.existsSync(accountsFile)) return;
  const norm = String(email).trim().toLowerCase();
  const lines = fs.readFileSync(accountsFile, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  const next = lines.filter((line) => {
    const trimmed = line.trim();
    return trimmed.startsWith('#') || !trimmed.toLowerCase().startsWith(`${norm}|`);
  });
  fs.writeFileSync(accountsFile, next.length ? `${next.join('\n')}\n` : '', 'utf8');
}

function setDmsVirtual(aliasEmail, targetEmail) {
  const { dir, virtualFile } = dmsPaths();
  if (!fs.existsSync(dir)) return false;
  const normAlias = String(aliasEmail).trim().toLowerCase();
  const normTarget = String(targetEmail).trim().toLowerCase();

  const lines = fs.existsSync(virtualFile)
    ? fs.readFileSync(virtualFile, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0)
    : [];

  let updated = false;
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('#')) {
      const parts = trimmed.split(/\s+/);
      if (parts[0]?.toLowerCase() === normAlias) {
        updated = true;
        return `${normAlias} ${normTarget}`;
      }
    }
    return line;
  });
  if (!updated) next.push(`${normAlias} ${normTarget}`);
  fs.writeFileSync(virtualFile, `${next.join('\n')}\n`, 'utf8');
  return true;
}

function removeDmsVirtual(aliasEmail) {
  const { virtualFile } = dmsPaths();
  if (!fs.existsSync(virtualFile)) return;
  const normAlias = String(aliasEmail).trim().toLowerCase();
  const lines = fs.readFileSync(virtualFile, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  const next = lines.filter((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) return true;
    const parts = trimmed.split(/\s+/);
    return parts[0]?.toLowerCase() !== normAlias;
  });
  fs.writeFileSync(virtualFile, next.length ? `${next.join('\n')}\n` : '', 'utf8');
}

function removeAllDmsVirtualForDomain(domain) {
  const { virtualFile } = dmsPaths();
  if (!fs.existsSync(virtualFile)) return 0;
  const dom = extractDomain(domain);
  if (!dom) return 0;
  const suffix = `@${dom}`;
  const lines = fs.readFileSync(virtualFile, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
  let removed = 0;
  const next = lines.filter((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) return true;
    const parts = trimmed.split(/\s+/);
    const src = (parts[0] || '').toLowerCase();
    const dst = (parts[1] || '').toLowerCase();
    if (src.endsWith(suffix) || dst.endsWith(suffix)) {
      removed++;
      return false;
    }
    return true;
  });
  fs.writeFileSync(virtualFile, next.length ? `${next.join('\n')}\n` : '', 'utf8');
  return removed;
}

/**
 * Ensures reply@<domain> forwards to collectorEmail so Reverse-Alias replies
 * (reply+<token>@<domain>) are delivered to the collector mailbox.
 */
async function ensureReplyAddressRouted(domain) {
  const dom = extractDomain(domain);
  const collector = getCollectorEmail(dom);
  if (!dom || !collector) return;
  const replyAddr = `reply@${dom}`;
  if (replyAddr === collector) return;

  const provider = getActiveProvider();
  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (!creds) return;
    try {
      const existing = await listCpanelForwarders({ ...creds, domain: dom });
      if (!existing.some((f) => f.email === replyAddr && f.forwardTo === collector)) {
        await addCpanelForwarder({ ...creds, email: replyAddr, domain: dom, forwardTo: collector });
      }
    } catch {
      // non-fatal if forwarder already exists or domain differs
    }
  } else if (provider === 'coolify' && canUseDmsFiles()) {
    try {
      setDmsVirtual(replyAddr, collector);
    } catch {
      // non-fatal
    }
  }
}

/* ============================================================================
   UNIFIED MAILBOX OPERATIONS (COOLIFY + CPANEL)
   ============================================================================ */
async function getAvailableDomains() {
  const settings = getSettings();
  const provider = getActiveProvider();
  const set = new Set();

  if (settings?.domain) set.add(extractDomain(settings.domain));
  listManagedDomains().forEach((d) => d.domain && set.add(d.domain));

  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (creds) {
      try {
        const list = await listCpanelDomains(creds);
        list.forEach((d) => set.add(d));
      } catch {
        // fallback below
      }
    }
  }
  listStoredMailboxes().forEach((m) => m.domain && set.add(m.domain));
  return [...set].filter(Boolean);
}

async function listAllMailboxes() {
  const provider = getActiveProvider();
  const stored = listStoredMailboxes();
  const storedMap = new Map(stored.map((m) => [m.email, m]));
  const map = new Map();

  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (creds) {
      const live = await listCpanelEmails(creds);
      for (const item of live) {
        const st = storedMap.get(item.email);
        map.set(item.email, {
          email: item.email,
          user: item.user,
          domain: item.domain,
          diskUsedMb: item.diskUsedMb,
          diskQuotaMb: item.diskQuotaMb,
          unlimited: item.unlimited,
          quota: item.unlimited ? 0 : (item.diskQuotaMb ?? st?.quota ?? 500),
          provider: 'cpanel',
          hasSavedPassword: Boolean(st?.password_enc),
          forwardTo: st?.forward_to || '',
          forwardActive: Boolean(st?.forward_active && st?.forward_to),
          forwardTagSubject: st?.forward_tag_subject !== false,
          forwardReverseAlias: st?.forward_reverse_alias !== false,
          suspended: Boolean(item.suspendedOutgoing || item.suspendedLogin),
          createdAt: st?.created_at || null,
        });
      }
    }
  } else if (provider === 'coolify' && canUseDmsFiles()) {
    const live = readDmsAccounts();
    for (const item of live) {
      const st = storedMap.get(item.email);
      map.set(item.email, {
        email: item.email,
        user: item.user,
        domain: item.domain,
        diskUsedMb: null,
        diskQuotaMb: null,
        unlimited: true,
        quota: st?.quota ?? 0,
        provider: 'coolify',
        hasSavedPassword: Boolean(st?.password_enc),
        forwardTo: st?.forward_to || '',
        forwardActive: Boolean(st?.forward_active && st?.forward_to),
        forwardTagSubject: st?.forward_tag_subject !== false,
        forwardReverseAlias: st?.forward_reverse_alias !== false,
        suspended: false,
        createdAt: st?.created_at || null,
      });
    }
  }

  // Merge any stored mailboxes not returned by live scan (e.g. local dev without /mail-config)
  for (const st of stored) {
    if (!map.has(st.email) && (st.provider === provider || !canUseDmsFiles())) {
      map.set(st.email, {
        email: st.email,
        user: st.user,
        domain: st.domain,
        diskUsedMb: null,
        diskQuotaMb: st.quota || null,
        unlimited: st.quota === 0,
        quota: st.quota ?? 500,
        provider: st.provider || provider,
        hasSavedPassword: Boolean(st.password_enc),
        forwardTo: st.forward_to || '',
        forwardActive: Boolean(st.forward_active && st.forward_to),
        forwardTagSubject: st.forward_tag_subject !== false,
        forwardReverseAlias: st.forward_reverse_alias !== false,
        suspended: false,
        createdAt: st.created_at,
      });
    }
  }

  return [...map.values()].sort((a, b) => a.email.localeCompare(b.email));
}

async function createMailbox({
  email,
  domain,
  password,
  quota = 500,
  useAsSmtp = false,
  fromName = '',
  forwardTo = '',
  tagSubject = true,
  reverseAlias = true,
}) {
  const local = String(email || '').trim().split('@')[0].toLowerCase();
  const dom = extractDomain(domain || email || getSettings()?.domain || '');
  if (!local || !dom) throw new Error('Usuario y dominio son requeridos');
  if (!/^[a-z0-9._+-]+$/i.test(local)) throw new Error('Nombre de usuario de correo inválido');
  if (!password || String(password).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

  const fullEmail = `${local}@${dom}`;
  const provider = getActiveProvider();
  let dmsHash = null;
  let smtpActivated = false;

  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (!creds) throw new Error('Conecta tu API Token de cPanel primero.');
    await createCpanelEmail({ ...creds, email: local, domain: dom, password, quota });

    if (useAsSmtp) {
      const clientCfg = await getCpanelClientSettings({ ...creds, email: fullEmail });
      const current = getSettings();
      saveSettings({
        provider: 'cpanel',
        smtp_host: clientCfg.smtpHost,
        smtp_port: clientCfg.smtpPort,
        smtp_secure: clientCfg.smtpSecure ? 1 : 0,
        smtp_user: fullEmail,
        smtp_pass: password,
        from_email: fullEmail,
        from_name: fromName?.trim() || current?.from_name || local,
        domain: dom,
      });
      smtpActivated = true;
    }
  } else {
    dmsHash = generateDmsPasswordHash(password);
    if (canUseDmsFiles()) {
      writeDmsAccount(fullEmail, dmsHash);
    }
    if (useAsSmtp) {
      const current = getSettings();
      saveSettings({
        ...(current || {}),
        provider: current?.provider || 'coolify',
        smtp_host: current?.smtp_host || 'mail',
        smtp_port: current?.smtp_port || 587,
        smtp_secure: current?.smtp_secure || 0,
        smtp_user: fullEmail,
        smtp_pass: password,
        from_email: fullEmail,
        from_name: fromName?.trim() || current?.from_name || local,
        domain: dom,
      });
      smtpActivated = true;
    }
  }

  const cleanFwd = String(forwardTo || '').trim().toLowerCase();
  upsertStoredMailbox({
    email: fullEmail,
    domain: dom,
    user: local,
    quota,
    provider,
    password,
    dmsHash,
    forwardTo: cleanFwd,
    forwardActive: Boolean(cleanFwd),
    forwardTagSubject: Boolean(tagSubject),
    forwardReverseAlias: Boolean(reverseAlias),
  });

  return {
    ok: true,
    email: fullEmail,
    user: local,
    domain: dom,
    provider,
    smtpActivated,
    forwarding: {
      active: Boolean(cleanFwd),
      forwardTo: cleanFwd,
      tagSubject: Boolean(tagSubject),
      reverseAlias: Boolean(reverseAlias),
    },
  };
}

function updateMailboxForwarding({ email, forwardTo, active, tagSubject, reverseAlias }) {
  const fullEmail = String(email || '').trim().toLowerCase();
  if (!fullEmail || !fullEmail.includes('@')) {
    throw new Error('Correo de buzón inválido');
  }
  const cleanFwd = forwardTo !== undefined ? String(forwardTo || '').trim().toLowerCase() : undefined;
  if (cleanFwd && cleanFwd === fullEmail) {
    throw new Error('No puedes reenviar un buzón hacia sí mismo');
  }
  const existing = findStoredMailbox(fullEmail);
  const nextActive = active !== undefined ? Boolean(active) : Boolean(cleanFwd ?? existing?.forward_to);
  if (nextActive && !(cleanFwd || existing?.forward_to)) {
    throw new Error('Indica un correo destino (forwardTo) para activar el reenvío');
  }
  if (nextActive && !existing?.password_enc) {
    throw new Error(
      `El buzón "${fullEmail}" aún no tiene contraseña guardada en el panel. Cambia su contraseña una vez para activar el reenvío automático por IMAP.`
    );
  }

  const updated = updateStoredMailboxForwarding(fullEmail, {
    forwardTo: cleanFwd,
    active: nextActive,
    tagSubject,
    reverseAlias,
  });

  return {
    ok: true,
    email: updated.email,
    forwarding: {
      active: Boolean(updated.forward_active && updated.forward_to),
      forwardTo: updated.forward_to || '',
      tagSubject: updated.forward_tag_subject !== false,
      reverseAlias: updated.forward_reverse_alias !== false,
    },
  };
}

async function updateMailboxPassword({ email, password }) {
  const fullEmail = String(email || '').trim().toLowerCase();
  if (!fullEmail.includes('@')) throw new Error('Correo inválido');
  if (!password || String(password).length < 6) throw new Error('Contraseña de al menos 6 caracteres requerida');

  const [local, dom] = fullEmail.split('@');
  const provider = getActiveProvider();
  let dmsHash = null;

  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (!creds) throw new Error('Conecta tu API Token de cPanel primero.');
    await changeCpanelEmailPassword({ ...creds, email: fullEmail, password });
  } else {
    dmsHash = generateDmsPasswordHash(password);
    if (canUseDmsFiles()) {
      writeDmsAccount(fullEmail, dmsHash);
    }
  }

  upsertStoredMailbox({ email: fullEmail, domain: dom, user: local, provider, password, dmsHash });

  const current = getSettings();
  let syncedSmtp = false;
  if (current && current.smtp_user?.toLowerCase() === fullEmail) {
    saveSettings({ ...current, smtp_pass: password });
    syncedSmtp = true;
  }

  return { ok: true, email: fullEmail, syncedSmtp };
}

async function removeMailbox({ email }) {
  const fullEmail = String(email || '').trim().toLowerCase();
  if (!fullEmail.includes('@')) throw new Error('Correo inválido');

  const provider = getActiveProvider();
  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (creds) {
      await deleteCpanelEmail({ ...creds, email: fullEmail });
    }
  } else if (canUseDmsFiles()) {
    removeDmsAccount(fullEmail);
  }

  deleteStoredMailbox(fullEmail);
  return { ok: true, email: fullEmail };
}

/* ============================================================================
   MASKED EMAILS / ALIASES (COOLIFY + CPANEL)
   ============================================================================ */
async function provisionAliasOnServer(aliasEmail, domain, { active = true } = {}) {
  const normAlias = String(aliasEmail).trim().toLowerCase();
  const dom = extractDomain(domain || normAlias);
  const collector = getCollectorEmail(dom);
  const provider = getActiveProvider();

  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (!creds || !collector) return;
    if (active) {
      const existing = await listCpanelForwarders({ ...creds, domain: dom });
      if (!existing.some((f) => f.email === normAlias && f.forwardTo === collector)) {
        await addCpanelForwarder({ ...creds, email: normAlias, domain: dom, forwardTo: collector });
      }
      await ensureReplyAddressRouted(dom);
    } else {
      try {
        await deleteCpanelForwarder({ ...creds, email: normAlias, forwardTo: collector });
      } catch {
        // ignore if already removed
      }
    }
  } else if (provider === 'coolify' && canUseDmsFiles() && collector) {
    if (active) {
      setDmsVirtual(normAlias, collector);
      await ensureReplyAddressRouted(dom);
    } else {
      removeDmsVirtual(normAlias);
    }
  }
}

async function createMaskedAlias({
  email,
  domain,
  forwardTo,
  label = '',
  tagSubject = true,
  reverseAlias = true,
  active = true,
}) {
  const local = String(email || '').trim().split('@')[0].toLowerCase();
  const dom = extractDomain(domain || email || getSettings()?.domain || '');
  const target = String(forwardTo || '').trim().toLowerCase();

  if (!local || !dom) throw new Error('Nombre de máscara y dominio requeridos');
  if (!/^[a-z0-9._+-]+$/i.test(local)) throw new Error('Nombre de máscara inválido');
  if (!target || !target.includes('@')) throw new Error('Correo destino válido requerido (ej. admin@dominio.com)');

  const fullAlias = `${local}@${dom}`;
  const provider = getActiveProvider();

  await provisionAliasOnServer(fullAlias, dom, { active });

  const row = upsertAlias({
    email: fullAlias,
    domain: dom,
    forwardTo: target,
    label,
    active,
    tagSubject,
    reverseAlias,
    provider,
  });

  return row;
}

async function updateMaskedAlias(email, patch) {
  const existing = findAlias(email);
  if (!existing) throw new Error('Máscara no encontrada');

  const nextActive = patch.active !== undefined ? Boolean(patch.active) : existing.active;
  if (patch.active !== undefined && nextActive !== existing.active) {
    await provisionAliasOnServer(existing.email, existing.domain, { active: nextActive });
  }

  return upsertAlias({
    email: existing.email,
    domain: existing.domain,
    forwardTo: patch.forwardTo !== undefined ? patch.forwardTo : existing.forward_to,
    label: patch.label !== undefined ? patch.label : existing.label,
    active: nextActive,
    tagSubject: patch.tagSubject !== undefined ? Boolean(patch.tagSubject) : existing.tag_subject,
    reverseAlias: patch.reverseAlias !== undefined ? Boolean(patch.reverseAlias) : existing.reverse_alias,
    provider: existing.provider,
  });
}

async function removeMaskedAlias(email) {
  const existing = findAlias(email);
  const norm = String(email || '').trim().toLowerCase();
  if (existing) {
    await provisionAliasOnServer(existing.email, existing.domain, { active: false });
  } else if (norm.includes('@')) {
    await provisionAliasOnServer(norm, extractDomain(norm), { active: false });
  }
  deleteAlias(norm);
  return { ok: true, email: norm };
}

/* ============================================================================
   MIGRATION BACKUP & SERVER RESTORE / REGENERATION
   ============================================================================ */
async function exportMigrationBackup({ includePasswords = true } = {}) {
  const settings = getSettings();
  const provider = getActiveProvider();
  const liveMailboxes = await listAllMailboxes();
  const storedMap = new Map(listStoredMailboxes().map((m) => [m.email, m]));
  const dmsAccounts = provider === 'coolify' && canUseDmsFiles()
    ? new Map(readDmsAccounts().map((a) => [a.email, a.hash]))
    : new Map();

  const mailboxes = liveMailboxes.map((m) => {
    const st = storedMap.get(m.email);
    const decryptedPass = includePasswords && st?.password_enc ? decryptSecret(st.password_enc) : null;
    const dmsHash = dmsAccounts.get(m.email) || st?.dms_hash || null;
    return {
      email: m.email,
      user: m.user,
      domain: m.domain,
      quota: m.quota ?? 500,
      forwardTo: st?.forward_to || '',
      forwardActive: Boolean(st?.forward_active && st?.forward_to),
      forwardTagSubject: st?.forward_tag_subject !== false,
      forwardReverseAlias: st?.forward_reverse_alias !== false,
      ...(decryptedPass ? { password: decryptedPass } : {}),
      ...(dmsHash ? { dmsHash } : {}),
    };
  });

  const aliases = listAliases().map((a) => ({
    email: a.email,
    domain: a.domain,
    forwardTo: a.forward_to,
    label: a.label || '',
    active: Boolean(a.active),
    tagSubject: Boolean(a.tag_subject),
    reverseAlias: Boolean(a.reverse_alias),
  }));

  return {
    format: 'dispatch-mail-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceProvider: provider,
    domain: settings?.domain || '',
    collectorEmail: getCollectorEmail(),
    mailboxes,
    aliases,
  };
}

async function restoreMigrationBackup(backup, { recreateOnServer = true, targetDomain = '', fallbackPassword = '' } = {}) {
  if (!backup || backup.format !== 'dispatch-mail-backup') {
    throw new Error('Archivo de backup inválido (se esperaba formato dispatch-mail-backup)');
  }

  const provider = getActiveProvider();
  const overrideDomain = extractDomain(targetDomain);
  const report = {
    provider,
    mailboxesCreated: 0,
    mailboxesSkipped: 0,
    aliasesRestored: 0,
    errors: [],
  };

  // Existing live mailboxes so restore is 100% idempotent
  const existingSet = new Set((await listAllMailboxes()).map((m) => m.email));

  for (const mb of Array.isArray(backup.mailboxes) ? backup.mailboxes : []) {
    const local = String(mb.user || String(mb.email || '').split('@')[0] || '').trim().toLowerCase();
    const dom = overrideDomain || extractDomain(mb.domain || mb.email);
    if (!local || !dom) continue;
    const fullEmail = `${local}@${dom}`;
    const fwdTo = String(mb.forwardTo || '').trim().toLowerCase();
    const fwdActive = mb.forwardActive !== undefined ? Boolean(mb.forwardActive && fwdTo) : Boolean(fwdTo);
    const fwdTag = mb.forwardTagSubject !== undefined ? Boolean(mb.forwardTagSubject) : true;
    const fwdRev = mb.forwardReverseAlias !== undefined ? Boolean(mb.forwardReverseAlias) : true;

    if (existingSet.has(fullEmail)) {
      upsertStoredMailbox({
        email: fullEmail,
        domain: dom,
        user: local,
        quota: mb.quota ?? 500,
        provider,
        password: mb.password || null,
        dmsHash: mb.dmsHash || null,
        forwardTo: fwdTo,
        forwardActive: fwdActive,
        forwardTagSubject: fwdTag,
        forwardReverseAlias: fwdRev,
      });
      report.mailboxesSkipped++;
      continue;
    }

    try {
      if (recreateOnServer) {
        if (provider === 'coolify' && canUseDmsFiles() && mb.dmsHash && !mb.password) {
          // Restore exact DMS SHA512-CRYPT hash directly without needing plaintext password
          writeDmsAccount(fullEmail, mb.dmsHash);
          upsertStoredMailbox({
            email: fullEmail,
            domain: dom,
            user: local,
            quota: mb.quota ?? 500,
            provider,
            dmsHash: mb.dmsHash,
            forwardTo: fwdTo,
            forwardActive: false, // requires plaintext password for IMAP forwarding
            forwardTagSubject: fwdTag,
            forwardReverseAlias: fwdRev,
          });
        } else {
          const pw = mb.password || fallbackPassword;
          if (!pw || pw.length < 6) {
            report.errors.push(`${fullEmail}: falta contraseña en el backup (define una contraseña por defecto al importar).`);
            continue;
          }
          await createMailbox({
            email: local,
            domain: dom,
            password: pw,
            quota: mb.quota ?? 500,
            useAsSmtp: false,
            forwardTo: fwdTo,
            tagSubject: fwdTag,
            reverseAlias: fwdRev,
          });
          if (fwdTo && !fwdActive) {
            updateMailboxForwarding({ email: fullEmail, active: false });
          }
        }
      } else {
        upsertStoredMailbox({
          email: fullEmail,
          domain: dom,
          user: local,
          quota: mb.quota ?? 500,
          provider,
          password: mb.password || null,
          dmsHash: mb.dmsHash || null,
          forwardTo: fwdTo,
          forwardActive: fwdActive,
          forwardTagSubject: fwdTag,
          forwardReverseAlias: fwdRev,
        });
      }
      report.mailboxesCreated++;
    } catch (err) {
      report.errors.push(`${fullEmail}: ${err.message}`);
    }
  }

  for (const al of Array.isArray(backup.aliases) ? backup.aliases : []) {
    const local = String(al.email || '').split('@')[0].trim().toLowerCase();
    const dom = overrideDomain || extractDomain(al.domain || al.email);
    const forwardTo = String(al.forwardTo || al.forward_to || '').trim().toLowerCase();
    if (!local || !dom || !forwardTo) continue;

    try {
      if (recreateOnServer) {
        await createMaskedAlias({
          email: local,
          domain: dom,
          forwardTo,
          label: al.label || '',
          tagSubject: al.tagSubject !== undefined ? Boolean(al.tagSubject) : true,
          reverseAlias: al.reverseAlias !== undefined ? Boolean(al.reverseAlias) : true,
          active: al.active !== undefined ? Boolean(al.active) : true,
        });
      } else {
        upsertAlias({
          email: `${local}@${dom}`,
          domain: dom,
          forwardTo,
          label: al.label || '',
          active: al.active !== undefined ? Boolean(al.active) : true,
          tagSubject: al.tagSubject !== undefined ? Boolean(al.tagSubject) : true,
          reverseAlias: al.reverseAlias !== undefined ? Boolean(al.reverseAlias) : true,
          provider,
        });
      }
      report.aliasesRestored++;
    } catch (err) {
      report.errors.push(`${local}@${dom}: ${err.message}`);
    }
  }

  return report;
}

/**
 * Verifies whether the active domain's public MX record actually routes inbound mail
 * to this server (so users immediately know if MX still points to Migadu/Google/etc.).
 */
async function checkInboundMxStatus(domain) {
  const dom = extractDomain(domain || getSettings()?.from_email || '');
  if (!dom) return null;

  const provider = getActiveProvider();
  const settings = getSettings();
  const expectedHost = provider === 'coolify'
    ? `mail.${dom}`
    : (settings?.smtp_host && settings.smtp_host !== 'mail' ? settings.smtp_host.toLowerCase() : `mail.${dom}`);

  const withTimeout = (p, ms = 2500) => Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);

  const resolver = createPublicDnsResolver();

  try {
    const mxList = await withTimeout(publicDnsLookup(resolver, 'resolveMx', dom));
    const sorted = [...mxList].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
    const exchanges = sorted.map((m) => String(m.exchange || '').replace(/\.$/, '').toLowerCase());
    const formatted = sorted.map((m) => `${String(m.exchange || '').replace(/\.$/, '')} (prioridad ${m.priority})`);

    // Direct hostname match (mail.dominio.com or domain itself on cPanel)
    let pointsHere = exchanges.some((ex) => ex === expectedHost || (provider === 'cpanel' && ex === dom));

    // Also compare IPv4 of expectedHost vs MX host (covers custom hostnames pointing to same VPS/cPanel IP)
    if (!pointsHere && expectedHost) {
      try {
        const expectedIps = await withTimeout(publicDnsLookup(resolver, 'resolve4', expectedHost), 1500);
        for (const ex of exchanges.slice(0, 3)) {
          try {
            const exIps = await withTimeout(publicDnsLookup(resolver, 'resolve4', ex), 1500);
            if (exIps.some((ip) => expectedIps.includes(ip))) {
              pointsHere = true;
              break;
            }
          } catch {}
        }
      } catch {}
    }

    return {
      domain: dom,
      checked: true,
      ok: pointsHere,
      expectedHost,
      actualMx: formatted,
      provider,
    };
  } catch (err) {
    if (err.code === 'ENODATA' || err.code === 'ENOTFOUND') {
      return {
        domain: dom,
        checked: true,
        ok: false,
        expectedHost,
        actualMx: [],
        provider,
      };
    }
    return {
      domain: dom,
      checked: false,
      ok: true,
      expectedHost,
      actualMx: [],
      provider,
    };
  }
}

/**
 * Garantiza que el buzón base del despliegue exista en docker-mailserver
 * y que su hash coincida con la clave actual (MAIL_PASS / SMTP_PASS).
 * Antes solo lo creaba si faltaba: si ya existía con otra clave, verify
 * devolvía 535 aunque el DNS del dominio estuviera perfecto.
 */
function ensureEnvMailboxInDms(overrides = {}) {
  try {
    const user = String(overrides.user || process.env.SMTP_USER || '')
      .trim()
      .toLowerCase();
    const pass = String(
      overrides.pass || process.env.SMTP_PASS || process.env.MAIL_PASS || ''
    );
    if (!user || !user.includes('@') || !pass) return false;
    if (!canUseDmsFiles()) return false;
    writeDmsAccount(user, generateDmsPasswordHash(pass));
    return true;
  } catch (err) {
    console.warn('[mailboxes] No se pudo sincronizar buzón env en DMS:', err.message);
    return false;
  }
}

/**
 * Restablece Postfix al estado inicial del despliegue: elimina cuentas y alias
 * adicionales pero CONSERVA el buzón base del entorno para que el Wizard pueda autenticar.
 */
function resetDmsToEnvMailbox() {
  const { dir, accountsFile, virtualFile } = dmsPaths();
  if (!dir || !fs.existsSync(dir)) return false;
  const envUser = String(process.env.SMTP_USER || '').trim().toLowerCase();
  let keepLine = '';
  try {
    if (envUser && fs.existsSync(accountsFile)) {
      keepLine =
        fs.readFileSync(accountsFile, 'utf8')
          .split(/\r?\n/)
          .find((l) => l.trim().toLowerCase().startsWith(`${envUser}|`)) || '';
    }
  } catch {}
  try {
    fs.writeFileSync(accountsFile, keepLine ? `${keepLine.trim()}\n` : '', 'utf8');
    if (virtualFile) fs.writeFileSync(virtualFile, '', 'utf8');
  } catch {}
  ensureEnvMailboxInDms();
  return true;
}

module.exports = {
  getActiveProvider,
  ensureEnvMailboxInDms,
  resetDmsToEnvMailbox,
  getSavedCpanelCreds,
  getCollectorEmail,
  getAvailableDomains,
  checkInboundMxStatus,
  canUseDmsFiles,
  generateDmsPasswordHash,
  removeAllDmsVirtualForDomain,
  ensureReplyAddressRouted,
  listAllMailboxes,
  createMailbox,
  updateMailboxPassword,
  updateMailboxForwarding,
  removeMailbox,
  createMaskedAlias,
  updateMaskedAlias,
  removeMaskedAlias,
  exportMigrationBackup,
  restoreMigrationBackup,
  listAliases,
  findAlias,
};
