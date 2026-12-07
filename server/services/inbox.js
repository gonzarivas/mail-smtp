const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const {
  isSetupComplete,
  getSettings,
  listManagedDomains,
  getCpanelConfig,
  getImapConfig,
  saveImapConfig,
  decryptSecret,
  listStoredMailboxes,
  findStoredMailbox,
  listAliases,
  findAlias,
  touchAliasReceived,
  findInboxMessage,
  findInboxMessageByReplyToken,
  findInboxMessageByMessageId,
  createInboxMessage,
  appendInboxReply,
} = require('../db');
const { sendMail, extractDomain } = require('./mail');
const { getActiveProvider } = require('./mailboxes');
const { dispatchIncomingWebhook } = require('./webhook');

let syncInFlight = false;
let pollTimer = null;

function escHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function resolveImapSettings() {
  const custom = getImapConfig();
  const settings = getSettings();
  const cp = getCpanelConfig();

  if (custom?.host && custom?.user && custom?.pass_enc) {
    const isInternal = ['mail', 'smtp', 'localhost', '127.0.0.1'].includes(String(custom.host).toLowerCase());
    return {
      host: custom.host,
      port: Number(custom.port) || (isInternal ? 143 : 993),
      secure: custom.secure !== undefined ? Boolean(custom.secure) : !isInternal,
      user: custom.user,
      pass: decryptSecret(custom.pass_enc),
      rejectUnauthorized: isInternal ? false : !Boolean(cp?.allow_self_signed),
      enabled: custom.enabled !== false,
    };
  }

  if (!settings || !settings.smtp_user || !settings.smtp_pass) return null;

  const isInternal = ['mail', 'smtp', 'localhost', '127.0.0.1'].includes(String(settings.smtp_host).toLowerCase());
  return {
    host: settings.smtp_host,
    port: isInternal ? 143 : 993,
    secure: !isInternal,
    user: settings.smtp_user,
    pass: settings.smtp_pass,
    rejectUnauthorized: isInternal ? false : !Boolean(cp?.allow_self_signed),
    enabled: custom ? custom.enabled !== false : true,
  };
}

function getImapStatus() {
  const cfg = getImapConfig() || {};
  const resolved = resolveImapSettings();
  return {
    configured: Boolean(resolved),
    enabled: resolved ? resolved.enabled : false,
    host: resolved?.host || '',
    port: resolved?.port || null,
    user: resolved?.user || '',
    lastUid: cfg.last_uid || 0,
    lastSyncAt: cfg.last_sync_at || null,
    lastError: cfg.last_error || null,
    syncing: syncInFlight,
  };
}

function extractRecipientAddresses(parsed) {
  const set = new Set();
  const addEmail = (val) => {
    if (!val) return;
    const str = String(val);
    for (const m of str.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)) {
      set.add(m[0].toLowerCase());
    }
  };

  const hdrs = parsed.headers;
  if (hdrs) {
    for (const key of ['x-original-to', 'delivered-to', 'envelope-to', 'x-forwarded-to']) {
      const v = hdrs.get(key);
      if (v) addEmail(typeof v === 'object' && v.text ? v.text : v);
    }
  }
  if (parsed.to?.value) parsed.to.value.forEach((a) => addEmail(a.address));
  if (parsed.cc?.value) parsed.cc.value.forEach((a) => addEmail(a.address));
  return [...set];
}

function aliasDisplayParts(alias = {}) {
  const email = String(alias.email || '').trim();
  const label = String(alias.label || '').trim();
  const labelUseful = Boolean(label) && label.toLowerCase() !== email.toLowerCase();
  return { email, label: labelUseful ? label : '', kind: alias.kind === 'mailbox' ? 'mailbox' : 'mask' };
}

function buildMaskedForwardHtml({ alias, origFromName, origFromEmail, origSubject, origHtml, origText, reverseAlias }) {
  const fromDisplay = origFromName ? `${origFromName} <${origFromEmail}>` : (origFromEmail || '—');
  const { email, label, kind } = aliasDisplayParts(alias);
  const title = kind === 'mailbox' ? 'Reenvío de buzón' : 'Correo enmascarado';
  const receivedLabel = kind === 'mailbox' ? 'Buzón' : 'Máscara';
  const replyTip = reverseAlias
    ? `Este mensaje te llegó por reenvío. Si pulsas <strong>Responder</strong>, tu respuesta saldrá <strong>como ${escHtml(email)}</strong> hacia el remitente original (sin mostrar tu correo personal).`
    : `Puedes responder como <strong>${escHtml(email)}</strong> desde el panel de Dispatch.`;

  const banner = `
    <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #3b82f6;border-radius:10px;padding:12px 14px;margin:0 0 16px;color:#0f172a;font-size:13px;line-height:1.5">
      <div style="font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#1d4ed8;margin-bottom:8px">${escHtml(title)}</div>
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:13px">
        <tr>
          <td style="color:#64748b;padding:2px 14px 2px 0;white-space:nowrap;vertical-align:top">${escHtml(receivedLabel)}</td>
          <td style="font-weight:650;color:#0f172a;word-break:break-all">${escHtml(email)}</td>
        </tr>
        ${label ? `
        <tr>
          <td style="color:#64748b;padding:2px 14px 2px 0;white-space:nowrap;vertical-align:top">Etiqueta</td>
          <td style="color:#0f172a">${escHtml(label)}</td>
        </tr>` : ''}
        <tr>
          <td style="color:#64748b;padding:2px 14px 2px 0;white-space:nowrap;vertical-align:top">Remitente original</td>
          <td style="color:#0f172a;word-break:break-word">${escHtml(fromDisplay)}</td>
        </tr>
        <tr>
          <td style="color:#64748b;padding:2px 14px 2px 0;white-space:nowrap;vertical-align:top">Asunto</td>
          <td style="color:#0f172a;word-break:break-word">${escHtml(origSubject || '(Sin asunto)')}</td>
        </tr>
      </table>
      <div style="margin-top:10px;padding-top:8px;border-top:1px solid #bfdbfe;color:#475569;font-size:12px">${replyTip}</div>
    </div>
  `;

  const body = origHtml
    ? origHtml
    : `<pre style="font-family:inherit;white-space:pre-wrap;margin:0">${escHtml(origText || '')}</pre>`;

  return `${banner}${body}`;
}

function buildMaskedForwardText({ alias, origFromName, origFromEmail, origSubject, origText, reverseAlias }) {
  const fromDisplay = origFromName ? `${origFromName} <${origFromEmail}>` : (origFromEmail || '—');
  const { email, label, kind } = aliasDisplayParts(alias);
  const title = kind === 'mailbox' ? 'Reenvío de buzón' : 'Correo enmascarado';
  const receivedLabel = kind === 'mailbox' ? 'Buzón' : 'Máscara';
  const replyTip = reverseAlias
    ? `Este mensaje te llegó por reenvío. Si pulsas Responder, tu respuesta saldrá como ${email} hacia el remitente original.`
    : `Puedes responder como ${email} desde el panel de Dispatch.`;
  const header = [
    `--- ${title} ---`,
    `${receivedLabel}: ${email}`,
    ...(label ? [`Etiqueta: ${label}`] : []),
    `Remitente original: ${fromDisplay}`,
    `Asunto: ${origSubject || '(Sin asunto)'}`,
    replyTip,
    `------------------------------`,
    '',
  ].join('\n');
  return header + (origText || '');
}

/**
 * Core message processor (also callable directly in tests without needing a live IMAP socket).
 */
async function processIncomingMessage({ uid = null, rawSource, collectorEmail = '' }) {
  const parsed = await simpleParser(rawSource);

  // Prevent any forwarding loop
  const relayHdr = parsed.headers?.get('x-dispatch-relay');
  if (relayHdr) return { action: 'ignored-loop' };

  const messageId = String(parsed.messageId || '').trim();
  if (messageId && findInboxMessageByMessageId(messageId)) {
    return { action: 'duplicate' };
  }

  const fromAddr = parsed.from?.value?.[0] || {};
  const fromEmail = String(fromAddr.address || '').trim().toLowerCase();
  const fromName = String(fromAddr.name || '').trim();
  const subject = String(parsed.subject || '(Sin asunto)');
  const text = String(parsed.text || '');
  const html = typeof parsed.html === 'string' ? parsed.html : '';
  const recipients = extractRecipientAddresses(parsed);
  const refsRaw = parsed.references;
  const references = Array.isArray(refsRaw) ? refsRaw.join(' ') : String(refsRaw || '');

  const rawAttachments = (parsed.attachments || []).slice(0, 10);
  const attachmentMeta = rawAttachments.map((a) => ({
    filename: a.filename || 'adjunto',
    contentType: a.contentType || 'application/octet-stream',
    size: a.size || (a.content ? a.content.length : 0),
  }));
  const mailAttachments = rawAttachments.map((a) => ({
    filename: a.filename || 'adjunto',
    content: a.content,
    contentType: a.contentType,
  }));

  /* --- 1. Check Reverse-Alias reply: reply+<token>@<domain> or <user>+reply-<token>@<domain> --- */
  for (const rcpt of recipients) {
    const m =
      rcpt.match(/^reply\+([a-f0-9]{8,24})@(.+)$/i) ||
      rcpt.match(/^[a-z0-9._-]+\+reply-([a-f0-9]{8,24})@(.+)$/i);
    if (!m) continue;
    const token = m[1].toLowerCase();
    const orig = findInboxMessageByReplyToken(token);
    if (!orig) continue;

    // Verify sender is the authorized forward target
    const alias = findAlias(orig.alias_email);
    const fwdMb = findStoredMailbox(orig.alias_email);
    const allowedSender = (orig.forwarded_to || alias?.forward_to || fwdMb?.forward_to || '').toLowerCase();
    if (allowedSender && fromEmail !== allowedSender) {
      return { action: 'reverse-alias-unauthorized', fromEmail, expected: allowedSender };
    }

    const replySubject =
      subject.replace(/^(Re:\s*)?(\[[^\]]+\]\s*)+/i, (_m, re) => (re ? 'Re: ' : '')).trim() ||
      `Re: ${orig.subject}`;
    const result = await sendMaskedReply(orig, {
      text,
      html,
      subject: replySubject,
      attachments: mailAttachments,
      via: 'reverse-alias',
    });
    return { action: 'reverse-alias-sent', messageId: result.messageId, origId: orig.id };
  }

  /* --- 2. Check if addressed to a configured masked alias --- */
  const aliases = listAliases();
  const matchedAlias = aliases.find((a) => recipients.includes(a.email));

  if (matchedAlias) {
    if (!matchedAlias.active) {
      return { action: 'alias-paused', alias: matchedAlias.email };
    }

    const stored = createInboxMessage({
      uid,
      mailbox: collectorEmail,
      aliasEmail: matchedAlias.email,
      fromEmail,
      fromName,
      toEmail: matchedAlias.email,
      subject,
      text,
      html,
      attachments: attachmentMeta,
      messageId,
      references,
      forwardedTo: matchedAlias.forward_to,
    });
    touchAliasReceived(matchedAlias.email);

    // Forward to real destination preserving all original info + masked Reply-To
    // (X-Dispatch-Relay: 1 prevents any loop even if forward_to === collectorEmail)
    if (matchedAlias.forward_to) {
      const aliasParts = aliasDisplayParts({ ...matchedAlias, kind: 'mask' });
      const prefix = aliasParts.label
        ? `[${aliasParts.label} · ${aliasParts.email}]`
        : `[${aliasParts.email}]`;
      const fwdSubject = matchedAlias.tag_subject ? `${prefix} ${subject}` : subject;
      const domain = extractDomain(matchedAlias.email);
      const replyToAddr = matchedAlias.reverse_alias
        ? `reply+${stored.reply_token}@${domain}`
        : fromEmail;

      await sendMail({
        to: matchedAlias.forward_to,
        subject: fwdSubject,
        html: buildMaskedForwardHtml({
          alias: { ...matchedAlias, kind: 'mask' },
          origFromName: fromName,
          origFromEmail: fromEmail,
          origSubject: subject,
          origHtml: html,
          origText: text,
          reverseAlias: matchedAlias.reverse_alias,
        }),
        text: buildMaskedForwardText({
          alias: { ...matchedAlias, kind: 'mask' },
          origFromName: fromName,
          origFromEmail: fromEmail,
          origSubject: subject,
          origText: text,
          reverseAlias: matchedAlias.reverse_alias,
        }),
        replyTo: replyToAddr,
        fromName: (() => {
          const { email, label } = aliasDisplayParts(matchedAlias);
          const aliasTag = label || email.split('@')[0] || email;
          return fromName ? `${fromName} (vía ${aliasTag})` : aliasTag;
        })(),
        attachments: mailAttachments,
        headers: {
          'X-Dispatch-Relay': '1',
          'X-Dispatch-Alias': matchedAlias.email,
          'X-Dispatch-Original-From': fromEmail,
        },
      });
    }

    dispatchIncomingWebhook('alias.received', {
      id: stored.id,
      aliasEmail: matchedAlias.email,
      forwardedTo: matchedAlias.forward_to || null,
      fromEmail,
      fromName,
      subject,
      textSnippet: text.slice(0, 500),
      attachmentsCount: attachmentMeta.length,
      receivedAt: stored.created_at,
    });

    return { action: 'alias-forwarded', id: stored.id, alias: matchedAlias.email, forwardedTo: matchedAlias.forward_to };
  }

  /* --- 2b. Check if this is a real mailbox with Forwarding enabled --- */
  const normCollector = String(collectorEmail || '').trim().toLowerCase();
  const fwdMb = normCollector ? findStoredMailbox(normCollector) : null;
  if (fwdMb && fwdMb.forward_active && fwdMb.forward_to && fromEmail !== fwdMb.email) {
    const forwardDest = String(fwdMb.forward_to || '').trim().toLowerCase();
    const hdrs = parsed.headers;
    const alreadyRelayed =
      Boolean(hdrs?.get('x-original-mailbox')) ||
      Boolean(hdrs?.get('x-dispatch-alias')) ||
      /recibido en (correo enmascarado|m[aá]scara|buz[oó]n)|reenv[ií]o de buz[oó]n/i.test(
        `${text}\n${html}`
      );
    // Evita bucle: destino del forwarding vuelve a escribir al buzón
    if (fromEmail && forwardDest && fromEmail === forwardDest) {
      return {
        action: 'ignored-forward-loop',
        mailbox: fwdMb.email,
        fromEmail,
        forwardTo: forwardDest,
      };
    }
    // Evita eco de reverse-alias / reenvíos ya procesados que volvieron al INBOX
    if (
      alreadyRelayed ||
      /^reply\+[a-f0-9]+@/i.test(fromEmail) ||
      /\+reply-[a-f0-9]+@/i.test(fromEmail)
    ) {
      return {
        action: 'ignored-relay-echo',
        mailbox: fwdMb.email,
        fromEmail,
      };
    }
    // Evita re-taggear mensajes que ya pasaron por este reenvío
    const escapedMb = fwdMb.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const alreadyTagged = new RegExp(`\\[${escapedMb}\\]`, 'i').test(subject);
    if (alreadyTagged) {
      return {
        action: 'ignored-already-tagged',
        mailbox: fwdMb.email,
        subject,
      };
    }

    const stored = createInboxMessage({
      uid,
      mailbox: fwdMb.email,
      aliasEmail: fwdMb.email,
      fromEmail,
      fromName,
      toEmail: fwdMb.email,
      subject,
      text,
      html,
      attachments: attachmentMeta,
      messageId,
      references,
      forwardedTo: fwdMb.forward_to,
    });

    const tagSubject = fwdMb.forward_tag_subject !== false;
    const useReverse = fwdMb.forward_reverse_alias !== false;
    const domain = extractDomain(fwdMb.email);
    const localPart = fwdMb.email.split('@')[0];
    const fwdSubject = tagSubject ? `[${fwdMb.email}] ${subject}` : subject;
    const replyToAddr = useReverse
      ? `${localPart}+reply-${stored.reply_token}@${domain}`
      : fromEmail;

    const pseudoAlias = {
      email: fwdMb.email,
      label: '',
      kind: 'mailbox',
      forward_to: fwdMb.forward_to,
    };

    // Flujo esperado:
    // 1) Alguien (p.ej. iCloud) escribe a prueba123@
    // 2) Aquí reenviamos a grivas@ CON From=prueba123@ (para que no parezca
    //    un correo "de ti mismo" desde iCloud) + Reply-To reverse-alias
    // 3) Si grivas pulsa Responder, la respuesta sale como prueba123@ hacia iCloud
    await sendMail({
      to: fwdMb.forward_to,
      fromEmail: fwdMb.email,
      fromName: fromName
        ? `${fromName} (vía ${localPart})`
        : localPart,
      subject: fwdSubject,
      html: buildMaskedForwardHtml({
        alias: pseudoAlias,
        origFromName: fromName,
        origFromEmail: fromEmail,
        origSubject: subject,
        origHtml: html,
        origText: text,
        reverseAlias: useReverse,
      }),
      text: buildMaskedForwardText({
        alias: pseudoAlias,
        origFromName: fromName,
        origFromEmail: fromEmail,
        origSubject: subject,
        origText: text,
        reverseAlias: useReverse,
      }),
      replyTo: replyToAddr,
      attachments: mailAttachments,
      headers: {
        'X-Dispatch-Relay': '1',
        'X-Original-Mailbox': fwdMb.email,
        'X-Original-From': fromEmail,
      },
    });

    dispatchIncomingWebhook('mailbox.forwarded', {
      id: stored.id,
      mailbox: fwdMb.email,
      forwardedTo: fwdMb.forward_to,
      fromEmail,
      fromName,
      subject,
      textSnippet: text.slice(0, 500),
      attachmentsCount: attachmentMeta.length,
      receivedAt: stored.created_at,
    });

    return {
      action: 'mailbox-forwarded',
      id: stored.id,
      mailbox: fwdMb.email,
      forwardedTo: fwdMb.forward_to,
    };
  }

  /* --- 3. Direct email to collector mailbox --- */
  const primaryTo = recipients[0] || collectorEmail;
  const stored = createInboxMessage({
    uid,
    mailbox: collectorEmail,
    aliasEmail: primaryTo,
    fromEmail,
    fromName,
    toEmail: primaryTo,
    subject,
    text,
    html,
    attachments: attachmentMeta,
    messageId,
    references,
    forwardedTo: null,
  });

  dispatchIncomingWebhook('collector.received', {
    id: stored.id,
    toEmail: primaryTo,
    fromEmail,
    fromName,
    subject,
    textSnippet: text.slice(0, 500),
    attachmentsCount: attachmentMeta.length,
    receivedAt: stored.created_at,
  });

  return { action: 'inbox-stored', id: stored.id, to: primaryTo };
}

/**
 * Replies to any stored inbox message sending FROM the original receiving address (masked alias or mailbox).
 */
async function sendMaskedReply(orig, { text = '', html = '', subject = '', fromName = '', attachments = [], via = 'dashboard' }) {
  if (!orig) throw new Error('Mensaje original no encontrado');
  if (!orig.from_email) throw new Error('El mensaje original no tiene remitente al cual responder');
  if (!text && !html) throw new Error('Escribe un mensaje de respuesta');

  const senderEmail = orig.alias_email || orig.to_email;
  const alias = findAlias(senderEmail);
  const replySubject = subject?.trim() || (orig.subject.toLowerCase().startsWith('re:') ? orig.subject : `Re: ${orig.subject}`);
  const refs = [orig.references, orig.message_id].filter(Boolean).join(' ').trim();

  // If the sender address is a real stored mailbox with its own password (helpful on strict cPanel hosts),
  // authenticate as that mailbox so Exim never rejects the From: header!
  let authOverride = null;
  const storedMb = findStoredMailbox(senderEmail);
  if (storedMb?.password_enc && getActiveProvider() === 'cpanel') {
    const mbPass = decryptSecret(storedMb.password_enc);
    if (mbPass) {
      authOverride = { smtp_user: senderEmail, smtp_pass: mbPass };
    }
  }

  const resolvedFromName = fromName?.trim() || alias?.label || senderEmail.split('@')[0];

  const result = await sendMail({
    to: orig.from_email,
    fromEmail: senderEmail,
    fromName: resolvedFromName,
    subject: replySubject,
    text: text || undefined,
    html: html || (text ? `<div style="font-family:Inter,Segoe UI,Arial,sans-serif;line-height:1.55">${escHtml(text).replace(/\n/g, '<br/>')}</div>` : undefined),
    inReplyTo: orig.message_id || undefined,
    references: refs || undefined,
    attachments,
    headers: {
      'X-Dispatch-Relay': '1',
      'X-Dispatch-Alias': senderEmail,
    },
    authOverride,
  });

  appendInboxReply(orig.id, {
    fromEmail: senderEmail,
    toEmail: orig.from_email,
    subject: replySubject,
    text: text || '(Respuesta HTML)',
    messageId: result.messageId,
    via,
  });

  return {
    ...result,
    from: senderEmail,
    to: orig.from_email,
    subject: replySubject,
  };
}

async function replyToInboxMessage(id, payload) {
  const orig = findInboxMessage(id);
  if (!orig) throw Object.assign(new Error('Mensaje no encontrado'), { status: 404 });
  return sendMaskedReply(orig, payload);
}

/**
 * Resolves all unique IMAP collector mailboxes across configured domains.
 */
function resolveAllImapCollectors() {
  const map = new Map();
  const cp = getCpanelConfig();
  const primary = resolveImapSettings();
  if (primary?.host && primary?.user && primary?.pass) {
    map.set(primary.user.toLowerCase(), primary);
  }
  for (const dom of listManagedDomains()) {
    const user = String(dom.smtp_user || '').trim();
    const pass = dom.smtp_pass_enc ? decryptSecret(dom.smtp_pass_enc) : '';
    const host = String(dom.smtp_host || '').trim();
    if (!user || !user.includes('@') || !pass || !host) continue;
    const key = user.toLowerCase();
    if (map.has(key)) continue;
    const isInternal = ['mail', 'smtp', 'localhost', '127.0.0.1'].includes(host.toLowerCase());
    map.set(key, {
      host,
      port: isInternal ? 143 : 993,
      secure: !isInternal,
      user,
      pass,
      rejectUnauthorized: isInternal ? false : !Boolean(cp?.allow_self_signed),
      enabled: true,
    });
  }
  for (const mb of listStoredMailboxes()) {
    if (!mb.forward_active || !mb.forward_to || !mb.password_enc) continue;
    const key = mb.email.toLowerCase();
    if (map.has(key)) continue;
    try {
      const cfg = resolveImapForMailbox(mb.email);
      map.set(key, {
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        user: cfg.user,
        pass: cfg.pass,
        rejectUnauthorized: cfg.rejectUnauthorized,
        enabled: true,
        isForwardMailbox: true,
      });
    } catch {
      // skip if mailbox cannot resolve IMAP credentials
    }
  }
  return [...map.values()];
}

function hasActiveForwardMailboxes() {
  return listStoredMailboxes().some((m) => Boolean(m.forward_active && m.forward_to && m.password_enc));
}

/**
 * Connects to all configured collector mailboxes via IMAP and processes new emails.
 */
async function syncInboxNow() {
  if (syncInFlight) return { ok: true, skipped: true, processed: 0 };
  const collectors = resolveAllImapCollectors();
  if (!collectors.length) {
    return { ok: false, error: 'IMAP no configurado todavía' };
  }

  syncInFlight = true;
  let processed = 0;
  let lastError = null;
  const imapCfg = getImapConfig() || {};
  const uidMap = { ...(imapCfg.uid_map || {}) };

  try {
    for (const cfg of collectors) {
      const key = cfg.user.toLowerCase();
      let maxUid = uidMap[key] ?? (key === collectors[0].user.toLowerCase() ? (imapCfg.last_uid || 0) : 0);

      const client = new ImapFlow({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
        tls: { rejectUnauthorized: cfg.rejectUnauthorized },
        logger: false,
        connectionTimeout: 12000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
      });

      try {
        await client.connect();
        const lock = await client.getMailboxLock('INBOX');
        try {
          if (cfg.isForwardMailbox && uidMap[key] === undefined) {
            const existingUids = await client.search({ all: true }, { uid: true });
            maxUid = existingUids && existingUids.length ? Math.max(...existingUids) : 0;
          } else {
            const range = maxUid > 0 ? `${maxUid + 1}:*` : '1:*';
            const uids = await client.search(maxUid > 0 ? { uid: range } : { all: true }, { uid: true });
            const recentUids = (uids || []).filter((u) => u > maxUid).slice(-40);

            for (const uid of recentUids) {
              const msg = await client.fetchOne(uid, { source: true, uid: true }, { uid: true });
              if (msg?.source) {
                try {
                  await processIncomingMessage({
                    uid: msg.uid,
                    rawSource: msg.source,
                    collectorEmail: key,
                  });
                  processed++;
                } catch (err) {
                  console.error(`Error procesando mensaje IMAP UID ${uid} (${key}):`, err.message);
                }
              }
              if (uid > maxUid) maxUid = uid;
            }
          }
        } finally {
          lock.release();
        }
        await client.logout().catch(() => {});
        uidMap[key] = maxUid;
      } catch (err) {
        lastError = `${key}: ${err.message || 'Error al conectar por IMAP'}`;
      } finally {
        try { client.close(); } catch {}
      }
    }

    const primaryKey = collectors[0].user.toLowerCase();
    saveImapConfig({
      last_uid: uidMap[primaryKey] || 0,
      uid_map: uidMap,
      last_sync_at: new Date().toISOString(),
      last_error: lastError,
    });

    if (lastError && collectors.length === 1) {
      return { ok: false, error: lastError };
    }
    return { ok: true, processed, lastUid: uidMap[primaryKey] || 0, collectors: collectors.length };
  } finally {
    syncInFlight = false;
  }
}

let pendingResync = false;
let fastSyncTimer = null;
const idleWatchers = new Map();

function triggerFastSync() {
  clearTimeout(fastSyncTimer);
  fastSyncTimer = setTimeout(() => {
    if (syncInFlight) {
      pendingResync = true;
      return;
    }
    syncInboxNow()
      .catch(() => {})
      .finally(() => {
        if (pendingResync) {
          pendingResync = false;
          triggerFastSync();
        }
      });
  }, 350);
  if (fastSyncTimer.unref) fastSyncTimer.unref();
}

async function startIdleWatcherForCollector(cfg) {
  const key = cfg.user.toLowerCase();
  if (idleWatchers.has(key)) return;

  const entry = { key, client: null, closing: false };
  idleWatchers.set(key, entry);

  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: cfg.rejectUnauthorized },
    logger: false,
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 0,
  });
  entry.client = client;

  const cleanup = () => {
    if (idleWatchers.get(key) === entry) {
      idleWatchers.delete(key);
    }
    try { client.close(); } catch {}
  };

  client.on('error', () => cleanup());
  client.on('close', () => cleanup());
  client.on('exists', (ev) => {
    if (!ev || ev.count > (ev.prevCount || 0)) {
      triggerFastSync();
    }
  });

  try {
    await client.connect();
    await client.mailboxOpen('INBOX');
    // Immediately catch anything that arrived before IDLE opened
    triggerFastSync();
  } catch {
    cleanup();
  }
}

function stopAllIdleWatchers() {
  clearTimeout(fastSyncTimer);
  for (const [, entry] of idleWatchers.entries()) {
    try { entry.client?.close(); } catch {}
  }
  idleWatchers.clear();
}

function syncIdleWatchers() {
  if (!isSetupComplete()) return;
  if (!listAliases().length && !getImapConfig()?.enabled && !hasActiveForwardMailboxes()) return;
  const collectors = resolveAllImapCollectors();
  const activeKeys = new Set(collectors.map((c) => c.user.toLowerCase()));

  // Close watchers for deleted/removed domains
  for (const [key, entry] of idleWatchers.entries()) {
    if (!activeKeys.has(key)) {
      idleWatchers.delete(key);
      try { entry.client?.close(); } catch {}
    }
  }

  for (const cfg of collectors) {
    if (cfg.enabled !== false && !idleWatchers.has(cfg.user.toLowerCase())) {
      startIdleWatcherForCollector(cfg).catch(() => {});
    }
  }
}

function startInboxWorker() {
  if (pollTimer) return;
  const intervalMs = Math.max(10000, Number(process.env.INBOX_POLL_MS) || 15000);

  // Start real-time IMAP IDLE watchers shortly after boot
  const bootTimer = setTimeout(() => syncIdleWatchers(), 3000);
  if (bootTimer.unref) bootTimer.unref();

  // Keep IDLE watchers healthy + fallback poll for IMAP servers without IDLE
  pollTimer = setInterval(() => {
    if (!isSetupComplete()) return;
    if (!listAliases().length && !getImapConfig()?.enabled && !hasActiveForwardMailboxes()) return;
    syncIdleWatchers();
    if (idleWatchers.size === 0) {
      syncInboxNow().catch(() => {});
    }
  }, intervalMs);
  if (pollTimer.unref) pollTimer.unref();
}

function formatImapAddressList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((a) => ({
      name: a.name || '',
      address: String(a.address || '').toLowerCase(),
    }))
    .filter((a) => a.address);
}

function resolveImapForMailbox(email, { passwordOverride = '' } = {}) {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail || !normEmail.includes('@')) {
    throw Object.assign(new Error('Correo de buzón inválido'), { status: 400 });
  }

  const domain = extractDomain(normEmail);
  const settings = getSettings();
  const cp = getCpanelConfig();
  const stored = findStoredMailbox(normEmail);
  const managed = listManagedDomains().find((d) => d.domain === domain) || null;

  let pass = String(passwordOverride || '').trim();
  if (!pass && stored?.password_enc) {
    pass = decryptSecret(stored.password_enc) || '';
  }
  if (!pass && managed?.smtp_user?.toLowerCase() === normEmail && managed?.smtp_pass_enc) {
    pass = decryptSecret(managed.smtp_pass_enc) || '';
  }
  if (!pass && settings?.smtp_user?.toLowerCase() === normEmail && settings?.smtp_pass) {
    pass = settings.smtp_pass;
  }

  if (!pass) {
    throw Object.assign(
      new Error(
        `No hay contraseña guardada para "${normEmail}". Crea o actualiza su clave desde el panel, o envía el header X-Mailbox-Password.`
      ),
      { status: 400, code: 'MAILBOX_PASSWORD_REQUIRED' }
    );
  }

  const provider = managed?.provider || stored?.provider || settings?.provider || 'custom';
  let host = managed?.smtp_host || settings?.smtp_host || `mail.${domain}`;
  if (provider === 'cpanel' && domain && (!host || host === 'mail')) {
    host = `mail.${domain}`;
  }
  if (provider === 'cpanel' && domain && settings?.domain && settings.domain !== domain && !managed?.smtp_host) {
    host = `mail.${domain}`;
  }

  const isInternal = ['mail', 'smtp', 'localhost', '127.0.0.1'].includes(String(host).toLowerCase());
  return {
    email: normEmail,
    domain,
    host,
    port: isInternal ? 143 : 993,
    secure: !isInternal,
    user: normEmail,
    pass,
    rejectUnauthorized: isInternal ? false : !Boolean(cp?.allow_self_signed),
  };
}

function buildMailboxImapClient(cfg) {
  return new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: cfg.rejectUnauthorized },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000,
  });
}

async function listRealMailboxFolders(email, { passwordOverride = '' } = {}) {
  const cfg = resolveImapForMailbox(email, { passwordOverride });
  const client = buildMailboxImapClient(cfg);
  try {
    await client.connect();
    const list = await client.list();
    return {
      ok: true,
      email: cfg.email,
      folders: list.map((f) => ({
        path: f.path,
        name: f.name,
        specialUse: f.specialUse || null,
      })),
    };
  } catch (err) {
    throw Object.assign(new Error(`No se pudo conectar por IMAP a ${cfg.email}: ${err.message}`), {
      status: 502,
      code: 'IMAP_ERROR',
    });
  } finally {
    try { await client.logout(); } catch {}
  }
}

async function listRealMailboxMessages(
  email,
  { folder = 'INBOX', limit = 30, unseenOnly = false, passwordOverride = '' } = {}
) {
  const cfg = resolveImapForMailbox(email, { passwordOverride });
  const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
  const targetFolder = String(folder || 'INBOX').trim() || 'INBOX';
  const client = buildMailboxImapClient(cfg);

  try {
    await client.connect();
    const lock = await client.getMailboxLock(targetFolder);
    try {
      const uids = await client.search(unseenOnly ? { seen: false } : { all: true }, { uid: true });
      const total = uids.length;
      if (!total) {
        return { ok: true, email: cfg.email, folder: targetFolder, total: 0, messages: [] };
      }

      const selected = [...uids].sort((a, b) => b - a).slice(0, safeLimit);
      const messages = [];
      for await (const msg of client.fetch(
        selected,
        { uid: true, envelope: true, flags: true, internalDate: true, size: true },
        { uid: true }
      )) {
        const env = msg.envelope || {};
        const fromList = formatImapAddressList(env.from);
        const toList = formatImapAddressList(env.to);
        const ccList = formatImapAddressList(env.cc);
        const flags = msg.flags ? [...msg.flags] : [];
        messages.push({
          uid: msg.uid,
          messageId: env.messageId || null,
          subject: env.subject || '(Sin asunto)',
          from: fromList[0] || { name: '', address: '' },
          to: toList,
          cc: ccList,
          date: (env.date || msg.internalDate || new Date()).toISOString(),
          seen: flags.includes('\\Seen'),
          flagged: flags.includes('\\Flagged'),
          size: msg.size || 0,
        });
      }

      messages.sort((a, b) => b.uid - a.uid);
      return {
        ok: true,
        email: cfg.email,
        folder: targetFolder,
        total,
        count: messages.length,
        messages,
      };
    } finally {
      lock.release();
    }
  } catch (err) {
    throw Object.assign(new Error(`No se pudieron leer los correos de ${cfg.email}: ${err.message}`), {
      status: err.status || 502,
      code: err.code || 'IMAP_ERROR',
    });
  } finally {
    try { await client.logout(); } catch {}
  }
}

async function getRealMailboxMessage(
  email,
  uid,
  { folder = 'INBOX', markSeen = true, includeAttachments = false, passwordOverride = '' } = {}
) {
  const numUid = Number(uid);
  if (!Number.isInteger(numUid) || numUid <= 0) {
    throw Object.assign(new Error('UID de mensaje inválido'), { status: 400 });
  }
  const cfg = resolveImapForMailbox(email, { passwordOverride });
  const targetFolder = String(folder || 'INBOX').trim() || 'INBOX';
  const client = buildMailboxImapClient(cfg);

  try {
    await client.connect();
    const lock = await client.getMailboxLock(targetFolder);
    try {
      const msg = await client.fetchOne(
        String(numUid),
        { uid: true, flags: true, internalDate: true, size: true, source: true },
        { uid: true }
      );
      if (!msg || !msg.source) {
        throw Object.assign(new Error('Correo no encontrado en este buzón'), { status: 404 });
      }

      const parsed = await simpleParser(msg.source);
      if (markSeen) {
        try {
          await client.messageFlagsAdd(String(numUid), ['\\Seen'], { uid: true });
        } catch {}
      }

      const mapAddrObj = (obj) =>
        (obj?.value || [])
          .map((a) => ({ name: a.name || '', address: String(a.address || '').toLowerCase() }))
          .filter((a) => a.address);

      const fromList = mapAddrObj(parsed.from);
      const attachments = (parsed.attachments || []).map((att) => ({
        filename: att.filename || 'adjunto',
        contentType: att.contentType || 'application/octet-stream',
        size: att.size || (att.content ? att.content.length : 0),
        cid: att.cid || null,
        ...(includeAttachments && att.content
          ? { encoding: 'base64', content: att.content.toString('base64') }
          : {}),
      }));

      return {
        ok: true,
        email: cfg.email,
        folder: targetFolder,
        message: {
          uid: msg.uid,
          messageId: parsed.messageId || null,
          subject: parsed.subject || '(Sin asunto)',
          from: fromList[0] || { name: '', address: '' },
          to: mapAddrObj(parsed.to),
          cc: mapAddrObj(parsed.cc),
          replyTo: mapAddrObj(parsed.replyTo),
          date: (parsed.date || msg.internalDate || new Date()).toISOString(),
          seen: markSeen ? true : Boolean(msg.flags?.has('\\Seen')),
          size: msg.size || 0,
          text: parsed.text || '',
          html: parsed.html || '',
          attachments,
        },
      };
    } finally {
      lock.release();
    }
  } catch (err) {
    throw Object.assign(new Error(err.status === 404 ? err.message : `No se pudo abrir el correo #${numUid} de ${cfg.email}: ${err.message}`), {
      status: err.status || 502,
      code: err.code || 'IMAP_ERROR',
    });
  } finally {
    try { await client.logout(); } catch {}
  }
}

async function deleteRealMailboxMessage(
  email,
  uid,
  { folder = 'INBOX', passwordOverride = '' } = {}
) {
  const numUid = Number(uid);
  if (!Number.isInteger(numUid) || numUid <= 0) {
    throw Object.assign(new Error('UID de mensaje inválido'), { status: 400 });
  }
  const cfg = resolveImapForMailbox(email, { passwordOverride });
  const targetFolder = String(folder || 'INBOX').trim() || 'INBOX';
  const client = buildMailboxImapClient(cfg);

  try {
    await client.connect();
    const lock = await client.getMailboxLock(targetFolder);
    try {
      const exists = await client.fetchOne(String(numUid), { uid: true }, { uid: true });
      if (!exists) {
        throw Object.assign(new Error('Correo no encontrado en este buzón'), { status: 404 });
      }
      await client.messageDelete(String(numUid), { uid: true });
      return { ok: true, email: cfg.email, folder: targetFolder, uid: numUid };
    } finally {
      lock.release();
    }
  } catch (err) {
    throw Object.assign(
      new Error(
        err.status === 404
          ? err.message
          : `No se pudo borrar el correo #${numUid} de ${cfg.email}: ${err.message}`
      ),
      { status: err.status || 502, code: err.code || 'IMAP_ERROR' }
    );
  } finally {
    try { await client.logout(); } catch {}
  }
}

async function replyToRealMailboxMessage(
  email,
  uid,
  {
    folder = 'INBOX',
    text = '',
    html = '',
    subject = '',
    fromName = '',
    cc = undefined,
    bcc = undefined,
    attachments = undefined,
    passwordOverride = '',
  } = {}
) {
  const numUid = Number(uid);
  if (!Number.isInteger(numUid) || numUid <= 0) {
    throw Object.assign(new Error('UID de mensaje inválido'), { status: 400 });
  }
  if (!String(text || '').trim() && !String(html || '').trim()) {
    throw Object.assign(new Error('Escribe una respuesta en text o html'), { status: 400 });
  }

  const cfg = resolveImapForMailbox(email, { passwordOverride });
  const targetFolder = String(folder || 'INBOX').trim() || 'INBOX';
  const client = buildMailboxImapClient(cfg);

  let origParsed = null;
  try {
    await client.connect();
    const lock = await client.getMailboxLock(targetFolder);
    try {
      const msg = await client.fetchOne(
        String(numUid),
        { uid: true, source: true },
        { uid: true }
      );
      if (!msg || !msg.source) {
        throw Object.assign(new Error('Correo original no encontrado en este buzón'), { status: 404 });
      }
      origParsed = await simpleParser(msg.source);
      try {
        await client.messageFlagsAdd(String(numUid), ['\\Seen', '\\Answered'], { uid: true });
      } catch {}
    } finally {
      lock.release();
    }
  } catch (err) {
    throw Object.assign(
      new Error(err.status === 404 ? err.message : `No se pudo leer el correo original #${numUid}: ${err.message}`),
      { status: err.status || 502, code: err.code || 'IMAP_ERROR' }
    );
  } finally {
    try { await client.logout(); } catch {}
  }

  const replyToAddr = origParsed.replyTo?.value?.[0]?.address || origParsed.from?.value?.[0]?.address || '';
  const targetTo = String(replyToAddr || '').trim().toLowerCase();
  if (!targetTo || !targetTo.includes('@')) {
    throw Object.assign(new Error('El correo original no tiene dirección remitente válida para responder'), { status: 400 });
  }

  const origSubj = String(origParsed.subject || '(Sin asunto)');
  const replySubject =
    String(subject || '').trim() ||
    (origSubj.toLowerCase().startsWith('re:') ? origSubj : `Re: ${origSubj}`);

  const origMsgId = String(origParsed.messageId || '').trim();
  const refsRaw = origParsed.references;
  const origRefs = Array.isArray(refsRaw) ? refsRaw.join(' ') : String(refsRaw || '');
  const references = [origRefs, origMsgId].filter(Boolean).join(' ').trim();

  const sent = await sendMail({
    to: targetTo,
    cc: cc || undefined,
    bcc: bcc || undefined,
    fromEmail: cfg.email,
    fromName: String(fromName || '').trim() || cfg.email.split('@')[0],
    subject: replySubject,
    text: text || undefined,
    html: html || undefined,
    inReplyTo: origMsgId || undefined,
    references: references || undefined,
    attachments: Array.isArray(attachments) && attachments.length ? attachments : undefined,
    ...(passwordOverride ? { authOverride: { smtp_user: cfg.user, smtp_pass: cfg.pass } } : {}),
  });

  return {
    ok: true,
    email: cfg.email,
    uid: numUid,
    to: targetTo,
    subject: replySubject,
    messageId: sent.messageId || null,
  };
}

module.exports = {
  resolveImapSettings,
  getImapStatus,
  processIncomingMessage,
  replyToInboxMessage,
  syncInboxNow,
  stopAllIdleWatchers,
  syncIdleWatchers,
  startInboxWorker,
  listRealMailboxFolders,
  listRealMailboxMessages,
  getRealMailboxMessage,
  deleteRealMailboxMessage,
  replyToRealMailboxMessage,
};
