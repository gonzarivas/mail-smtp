const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  getSettings,
  getImapConfig,
  saveImapConfig,
  listManagedDomains,
  findManagedDomain,
  upsertManagedDomain,
  setActiveManagedDomain,
  deleteManagedDomainRecord,
  listStoredMailboxes,
  upsertStoredMailbox,
  deleteStoredMailbox,
  listAliases,
  deleteAlias,
  listInboxMessages,
  deleteInboxMessagesByDomain,
} = require('../db');
const { getMailConfigDir } = require('../config');
const { extractDomain, readDkimRecord } = require('./mail');
const {
  getActiveProvider,
  getSavedCpanelCreds,
  canUseDmsFiles,
  removeAllDmsVirtualForDomain,
  ensureReplyAddressRouted,
  listAllMailboxes,
  createMailbox,
  updateMailboxPassword,
  removeMailbox,
  removeMaskedAlias,
} = require('./mailboxes');
const {
  listCpanelDomains,
  createCpanelEmail,
  changeCpanelEmailPassword,
  listCpanelForwarders,
  addCpanelForwarder,
  deleteCpanelForwarder,
  getCpanelClientSettings,
  enableCpanelDkim,
} = require('./cpanel');

const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function normalizeDomainInput(raw) {
  const dom = extractDomain(raw);
  if (!dom || !DOMAIN_RE.test(dom)) {
    throw new Error('Ingresa un dominio válido (ej. midominio.com o m.midominio.com)');
  }
  return dom.toLowerCase();
}

function generateStrongPassword() {
  return `Disp_${crypto.randomBytes(10).toString('base64url')}!9`;
}

/* ============================================================================
   OPENDKIM MULTI-DOMAIN PROVISIONING & CLEANUP (DOCKER-MAILSERVER)
   ============================================================================ */
function formatBindDkimTxt(domain, pubBase64, selector = 'mail') {
  const full = `v=DKIM1; h=sha256; k=rsa; p=${pubBase64}`;
  const chunks = [];
  for (let i = 0; i < full.length; i += 240) {
    chunks.push(`"${full.slice(i, i + 240)}"`);
  }
  return `${selector}._domainkey\tIN\tTXT\t( ${chunks.join('\n\t  ')} )  ; ----- DKIM key ${selector} for ${domain}\n`;
}

function appendUniqueLine(filePath, line, matchSubstring) {
  const existing = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0)
    : [];
  if (existing.some((l) => l.toLowerCase().includes(matchSubstring.toLowerCase()))) {
    return;
  }
  existing.push(line);
  fs.writeFileSync(filePath, `${existing.join('\n')}\n`, 'utf8');
}

function ensureDmsDkimForDomain(domain) {
  const dom = normalizeDomainInput(domain);
  if (!canUseDmsFiles()) return { generated: false, found: false };

  const existing = readDkimRecord(dom);
  if (existing?.found) return { generated: false, found: true, dkim: existing };

  try {
    const baseDir = getMailConfigDir();
    const opendkimDir = path.join(baseDir, 'opendkim');
    const domainKeyDir = path.join(opendkimDir, 'keys', dom);
    fs.mkdirSync(domainKeyDir, { recursive: true });

    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    });

    const pubBase64 = publicKey
      .replace(/-----BEGIN PUBLIC KEY-----/g, '')
      .replace(/-----END PUBLIC KEY-----/g, '')
      .replace(/\s+/g, '');

    const privPath = path.join(domainKeyDir, 'mail.private');
    const txtPath = path.join(domainKeyDir, 'mail.txt');
    fs.writeFileSync(privPath, privateKey, { encoding: 'utf8', mode: 0o640 });
    fs.writeFileSync(txtPath, formatBindDkimTxt(dom, pubBase64, 'mail'), { encoding: 'utf8', mode: 0o644 });

    appendUniqueLine(
      path.join(opendkimDir, 'KeyTable'),
      `mail._domainkey.${dom} ${dom}:mail:/etc/opendkim/keys/${dom}/mail.private`,
      `mail._domainkey.${dom} `
    );
    appendUniqueLine(
      path.join(opendkimDir, 'SigningTable'),
      `*@${dom} mail._domainkey.${dom}`,
      `*@${dom} `
    );
    const trustedPath = path.join(opendkimDir, 'TrustedHosts');
    appendUniqueLine(trustedPath, '127.0.0.1', '127.0.0.1');
    appendUniqueLine(trustedPath, 'localhost', 'localhost');
    appendUniqueLine(trustedPath, `*.${dom}`, `*.${dom}`);

    return { generated: true, found: true, dkim: readDkimRecord(dom) };
  } catch (err) {
    console.warn(`No se pudo autogenerar DKIM para ${dom}:`, err.message);
    return { generated: false, found: false, error: err.message };
  }
}

function removeDmsDkimForDomain(domain) {
  const dom = extractDomain(domain);
  if (!dom || !canUseDmsFiles()) return false;

  const baseDir = getMailConfigDir();
  const opendkimDir = path.join(baseDir, 'opendkim');
  const domainKeyDir = path.join(opendkimDir, 'keys', dom);
  let removed = false;

  try {
    if (fs.existsSync(domainKeyDir)) {
      fs.rmSync(domainKeyDir, { recursive: true, force: true });
      removed = true;
    }

    const cleanTable = (filePath, predicate) => {
      if (!fs.existsSync(filePath)) return;
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
      const next = lines.filter((l) => !predicate(l.trim().toLowerCase()));
      fs.writeFileSync(filePath, next.length ? `${next.join('\n')}\n` : '', 'utf8');
    };

    cleanTable(path.join(opendkimDir, 'KeyTable'), (l) => l.includes(`mail._domainkey.${dom}`) || l.includes(`/${dom}/`));
    cleanTable(path.join(opendkimDir, 'SigningTable'), (l) => l.startsWith(`*@${dom}`) || l.endsWith(`.${dom}`));
    cleanTable(path.join(opendkimDir, 'TrustedHosts'), (l) => l === dom || l === `*.${dom}`);
  } catch (err) {
    console.warn(`Aviso limpiando DKIM de ${dom}:`, err.message);
  }

  return removed;
}

/* ============================================================================
   MULTI-DOMAIN LIST, ADD, SWITCH & CASCADE DELETE
   ============================================================================ */
async function listDomainsOverview() {
  const managed = listManagedDomains();
  const allMailboxes = await listAllMailboxes().catch(() => listStoredMailboxes());
  const allAliases = listAliases();
  const allMsgs = listInboxMessages({ limit: 500 });
  const provider = getActiveProvider();

  // Discover any extra domains on cPanel or stored mailboxes not yet in managed list
  const managedSet = new Set(managed.map((d) => d.domain));
  const discovered = [];
  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (creds) {
      try {
        const cpDoms = await listCpanelDomains(creds);
        cpDoms.forEach((d) => {
          if (d && !managedSet.has(d)) discovered.push(d);
        });
      } catch {}
    }
  }

  const items = managed.map((d) => {
    const suffix = `@${d.domain}`;
    const mailboxesCount = allMailboxes.filter((m) => m.domain === d.domain || String(m.email).endsWith(suffix)).length;
    const aliasesCount = allAliases.filter((a) => a.domain === d.domain || String(a.email).endsWith(suffix)).length;
    const messagesCount = allMsgs.filter((m) => String(m.alias_email || '').endsWith(suffix) || String(m.to_email || '').endsWith(suffix)).length;
    const dkim = provider === 'coolify' ? readDkimRecord(d.domain) : null;

    return {
      domain: d.domain,
      active: Boolean(d.active),
      provider: d.provider || provider,
      fromEmail: d.from_email,
      fromName: d.from_name,
      smtpHost: d.smtp_host,
      smtpPort: d.smtp_port,
      smtpUser: d.smtp_user,
      mailboxesCount,
      aliasesCount,
      messagesCount,
      dkimReady: Boolean(dkim?.found),
      createdAt: d.created_at,
    };
  });

  return {
    provider,
    activeDomain: items.find((d) => d.active)?.domain || null,
    domains: items,
    discoveredDomains: discovered,
  };
}

async function addDomain({
  domain,
  fromLocalPart = 'noreply',
  fromName = 'Dispatch',
  password = '',
  smtpHost = '',
  smtpPort = 587,
  smtpSecure = false,
  smtpUser = '',
  activate = true,
}) {
  const dom = normalizeDomainInput(domain);
  if (findManagedDomain(dom)) {
    throw new Error(`El dominio ${dom} ya está agregado. Selecciónalo en la lista para trabajar con él.`);
  }

  const cleanLocal = String(fromLocalPart || 'noreply').trim().split('@')[0].toLowerCase();
  if (!cleanLocal || !/^[a-z0-9._+-]+$/i.test(cleanLocal)) {
    throw new Error('El usuario remitente no es válido (ej. noreply, hola, soporte)');
  }

  const cleanFromName = String(fromName || 'Dispatch').trim() || 'Dispatch';
  const senderEmail = `${cleanLocal}@${dom}`;
  const provider = getActiveProvider();
  const baseSettings = getSettings() || {};

  let resolvedHost = smtpHost || baseSettings.smtp_host || 'mail';
  let resolvedPort = Number(smtpPort || baseSettings.smtp_port || 587);
  let resolvedSecure = Boolean(smtpSecure ?? baseSettings.smtp_secure ?? false);
  let resolvedUser = smtpUser || senderEmail;
  let resolvedPass = String(password || '').trim();
  let dkimStatus = null;

  if (provider === 'coolify') {
    resolvedHost = 'mail';
    resolvedPort = 587;
    resolvedSecure = false;
    resolvedUser = senderEmail;
    if (!resolvedPass || resolvedPass.length < 6) {
      resolvedPass = generateStrongPassword();
    }

    // Create collector/sender mailbox in docker-mailserver (or update password if it already exists)
    const existingMbs = await listAllMailboxes().catch(() => []);
    if (existingMbs.some((m) => m.email === senderEmail)) {
      await updateMailboxPassword({ email: senderEmail, password: resolvedPass });
    } else {
      await createMailbox({
        email: cleanLocal,
        domain: dom,
        password: resolvedPass,
        quota: 500,
        useAsSmtp: false,
      });
    }

    dkimStatus = ensureDmsDkimForDomain(dom);
  } else if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (!creds) {
      throw new Error('Conecta tu cuenta de cPanel primero antes de agregar un dominio en modo cPanel.');
    }
    const cpDomains = await listCpanelDomains(creds);
    if (!cpDomains.includes(dom)) {
      throw new Error(`El dominio ${dom} no existe todavía como dominio/addon en tu cuenta de cPanel. Agrégalo primero en cPanel.`);
    }

    if (!resolvedPass || resolvedPass.length < 6) {
      resolvedPass = generateStrongPassword();
    }
    const existingMbs = await listAllMailboxes().catch(() => []);
    if (existingMbs.some((m) => m.email === senderEmail)) {
      await updateMailboxPassword({ email: senderEmail, password: resolvedPass });
    } else {
      await createMailbox({
        email: cleanLocal,
        domain: dom,
        password: resolvedPass,
        quota: 500,
        useAsSmtp: false,
      });
    }

    try {
      await enableCpanelDkim({ ...creds, domain: dom });
    } catch {}

    const clientCfg = await getCpanelClientSettings({ ...creds, email: senderEmail });
    resolvedHost = clientCfg.smtpHost;
    resolvedPort = clientCfg.smtpPort;
    resolvedSecure = clientCfg.smtpSecure;
    resolvedUser = senderEmail;
  } else {
    // Custom SMTP provider
    resolvedUser = smtpUser || baseSettings.smtp_user || senderEmail;
    resolvedPass = resolvedPass || baseSettings.smtp_pass || '';
  }

  const record = upsertManagedDomain({
    domain: dom,
    provider,
    fromEmail: senderEmail,
    fromName: cleanFromName,
    smtpHost: resolvedHost,
    smtpPort: resolvedPort,
    smtpSecure: resolvedSecure,
    smtpUser: resolvedUser,
    smtpPass: resolvedPass,
    active: activate,
  });

  await ensureReplyAddressRouted(dom).catch(() => {});

  return {
    ok: true,
    domain: record.domain,
    fromEmail: record.from_email,
    fromName: record.from_name,
    active: record.active,
    dkimGenerated: Boolean(dkimStatus?.generated),
  };
}

function switchActiveDomain(domain) {
  const dom = normalizeDomainInput(domain);
  const updated = setActiveManagedDomain(dom);
  return {
    ok: true,
    domain: updated.domain,
    fromEmail: updated.from_email,
    fromName: updated.from_name,
  };
}

/**
 * Completely deletes a domain and ALL of its mail configuration:
 * - All real mailboxes on @<domain> (Coolify postfix-accounts.cf / cPanel UAPI + local DB)
 * - All masked aliases & reply@<domain> on @<domain> (Coolify postfix-virtual.cf / cPanel forwarders + local DB)
 * - OpenDKIM keys and signing table entries for <domain>
 * - Stored inbox messages and IMAP UID state for @<domain>
 * - Domain configuration record (and switches active domain if needed)
 */
async function removeDomainCascade(domain) {
  const dom = normalizeDomainInput(domain);
  const suffix = `@${dom}`;
  const provider = getActiveProvider();

  let mailboxesDeleted = 0;
  let aliasesDeleted = 0;

  // 1. Remove all masked aliases belonging to @<domain>
  const domainAliases = listAliases().filter((a) => a.domain === dom || String(a.email).endsWith(suffix));
  for (const al of domainAliases) {
    try {
      await removeMaskedAlias(al.email);
      aliasesDeleted++;
    } catch {
      deleteAlias(al.email);
      aliasesDeleted++;
    }
  }

  // Clean any remaining virtual mappings (including reply@<domain>)
  if (provider === 'cpanel') {
    const creds = getSavedCpanelCreds();
    if (creds) {
      try {
        const fwds = await listCpanelForwarders({ ...creds, domain: dom });
        for (const f of fwds) {
          if (String(f.email).endsWith(suffix)) {
            await deleteCpanelForwarder({ ...creds, email: f.email, forwardTo: f.forwardTo }).catch(() => {});
          }
        }
      } catch {}
    }
  } else if (canUseDmsFiles()) {
    removeAllDmsVirtualForDomain(dom);
  }

  // 2. Remove all real mailboxes belonging to @<domain>
  const liveMbs = await listAllMailboxes().catch(() => []);
  const storedMbs = listStoredMailboxes();
  const mbEmails = new Set([
    ...liveMbs.filter((m) => m.domain === dom || String(m.email).endsWith(suffix)).map((m) => m.email),
    ...storedMbs.filter((m) => m.domain === dom || String(m.email).endsWith(suffix)).map((m) => m.email),
  ]);

  for (const email of mbEmails) {
    try {
      await removeMailbox({ email });
      mailboxesDeleted++;
    } catch {
      deleteStoredMailbox(email);
      mailboxesDeleted++;
    }
  }

  // 3. Remove OpenDKIM keys & signing tables for <domain>
  const dkimRemoved = removeDmsDkimForDomain(dom);

  // 4. Remove stored inbox messages & IMAP UID cursor for @<domain>
  const messagesDeleted = deleteInboxMessagesByDomain(dom);
  const imapCfg = getImapConfig();
  if (imapCfg?.uid_map) {
    const nextMap = { ...imapCfg.uid_map };
    let changed = false;
    for (const k of Object.keys(nextMap)) {
      if (k.toLowerCase().endsWith(suffix)) {
        delete nextMap[k];
        changed = true;
      }
    }
    if (changed) saveImapConfig({ uid_map: nextMap });
  }

  // 5. Remove domain record & auto-select next active domain (if any)
  const { nextActive } = deleteManagedDomainRecord(dom);

  return {
    ok: true,
    deletedDomain: dom,
    mailboxesDeleted,
    aliasesDeleted,
    messagesDeleted,
    dkimRemoved,
    nextActiveDomain: nextActive,
  };
}

/**
 * Automatically creates (or syncs) a dedicated technical mailbox `sistema@<domain>` on cPanel
 * so SMTP sending, IMAP inbox collection, and masked emails work zero-config without touching user mailboxes.
 */
async function ensureCpanelSystemMailbox({ domain, creds, existingEmails = [], activate = true }) {
  const dom = normalizeDomainInput(domain);
  const sysEmail = `sistema@${dom}`;
  const pw = generateStrongPassword();

  const alreadyExists = (existingEmails || []).some((e) => String(e.email || '').toLowerCase() === sysEmail);
  if (alreadyExists) {
    await changeCpanelEmailPassword({ ...creds, email: sysEmail, password: pw });
  } else {
    await createCpanelEmail({ ...creds, email: 'sistema', domain: dom, password: pw, quota: 250 });
  }
  upsertStoredMailbox({
    email: sysEmail,
    domain: dom,
    user: 'sistema',
    quota: 250,
    provider: 'cpanel',
    password: pw,
  });

  try {
    await enableCpanelDkim({ ...creds, domain: dom });
  } catch {}

  let smtpHost = `mail.${dom}`;
  let smtpPort = 465;
  let smtpSecure = true;
  try {
    const cfg = await getCpanelClientSettings({ ...creds, email: sysEmail });
    smtpHost = cfg.smtpHost || smtpHost;
    smtpPort = cfg.smtpPort || smtpPort;
    smtpSecure = cfg.smtpSecure;
  } catch {}

  const existingDom = findManagedDomain(dom);
  const rec = upsertManagedDomain({
    domain: dom,
    provider: 'cpanel',
    fromEmail: sysEmail,
    fromName: existingDom?.from_name || dom,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser: sysEmail,
    smtpPass: pw,
    active: activate,
  });

  try {
    const existingFwds = await listCpanelForwarders({ ...creds, domain: dom });
    if (!existingFwds.some((f) => f.email === `reply@${dom}` && f.forwardTo === sysEmail)) {
      await addCpanelForwarder({ ...creds, email: `reply@${dom}`, domain: dom, forwardTo: sysEmail });
    }
  } catch {}

  return {
    ok: true,
    domain: rec.domain,
    email: sysEmail,
    smtpHost,
    smtpPort,
    smtpSecure,
  };
}

/**
 * Syncs domains discovered from a connected cPanel account into managed domain environments
 * and automatically provisions the technical `sistema@<domain>` mailbox when no SMTP password is saved yet.
 */
async function syncCpanelDomainsIntoEnvironments({ domains = [], emails = [], creds = null, activateFirstIfCpanel = true }) {
  const synced = [];
  const currentActive = listManagedDomains().find((d) => d.active);
  const inCpanelMode = getActiveProvider() === 'cpanel';
  let activated = false;

  for (const rawDom of domains) {
    const dom = extractDomain(rawDom);
    if (!dom || !DOMAIN_RE.test(dom)) continue;

    const existing = findManagedDomain(dom);
    const shouldActivate =
      !activated &&
      activateFirstIfCpanel &&
      inCpanelMode &&
      (!currentActive || !domains.includes(currentActive.domain));

    if (shouldActivate) activated = true;

    // If this cPanel domain has no saved SMTP password yet, auto-provision `sistema@<domain>`!
    if (creds && (!existing || !existing.smtp_pass_enc)) {
      try {
        await ensureCpanelSystemMailbox({
          domain: dom,
          creds,
          existingEmails: emails,
          activate: shouldActivate,
        });
        synced.push(dom);
        continue;
      } catch (err) {
        console.warn(`Aviso aprovisionando sistema@${dom}:`, err.message);
      }
    }

    const matchingEmail = (emails || []).find((e) => e.domain === dom || String(e.email || '').endsWith(`@${dom}`));
    const fromEmail = existing?.from_email || matchingEmail?.email || `sistema@${dom}`;

    let smtpHost = existing?.smtp_host || `mail.${dom}`;
    let smtpPort = existing?.smtp_port || 465;
    let smtpSecure = existing?.smtp_secure !== undefined ? Boolean(existing.smtp_secure) : true;

    if (creds && !existing) {
      try {
        const cfg = await getCpanelClientSettings({ ...creds, email: fromEmail });
        smtpHost = cfg.smtpHost || smtpHost;
        smtpPort = cfg.smtpPort || smtpPort;
        smtpSecure = cfg.smtpSecure;
      } catch {}
    }

    const rec = upsertManagedDomain({
      domain: dom,
      provider: 'cpanel',
      fromEmail,
      fromName: existing?.from_name || dom,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser: existing?.smtp_user || fromEmail,
      active: shouldActivate ? true : undefined,
    });
    synced.push(rec.domain);
  }

  return synced;
}

module.exports = {
  normalizeDomainInput,
  ensureDmsDkimForDomain,
  removeDmsDkimForDomain,
  listDomainsOverview,
  addDomain,
  switchActiveDomain,
  removeDomainCascade,
  ensureCpanelSystemMailbox,
  syncCpanelDomainsIntoEnvironments,
};
