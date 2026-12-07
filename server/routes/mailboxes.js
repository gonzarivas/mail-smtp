const express = require('express');
const { z } = require('zod');
const { requireAdminOrApiKey } = require('../middleware/auth');
const {
  listInboxMessages,
  findInboxMessage,
  markInboxMessageRead,
  deleteInboxMessage,
} = require('../db');
const {
  getActiveProvider,
  getCollectorEmail,
  getAvailableDomains,
  checkInboundMxStatus,
  listAllMailboxes,
  createMailbox,
  updateMailboxPassword,
  updateMailboxForwarding,
  removeMailbox,
  listAliases,
  createMaskedAlias,
  updateMaskedAlias,
  removeMaskedAlias,
  exportMigrationBackup,
  restoreMigrationBackup,
} = require('../services/mailboxes');
const {
  getImapStatus,
  replyToInboxMessage,
  syncInboxNow,
  syncIdleWatchers,
  listRealMailboxFolders,
  listRealMailboxMessages,
  getRealMailboxMessage,
  deleteRealMailboxMessage,
  replyToRealMailboxMessage,
} = require('../services/inbox');

const router = express.Router();

router.use(requireAdminOrApiKey);

/* ============================================================================
   OVERVIEW: MAILBOXES + ALIASES + DOMAINS + IMAP STATUS
   ============================================================================ */
router.get('/', async (req, res) => {
  try {
    const [domains, allMailboxes] = await Promise.all([
      getAvailableDomains(),
      listAllMailboxes(),
    ]);
    const filterDom = String(req.query.domain || '').trim().toLowerCase();
    const activeDom = filterDom || domains[0] || '';
    const suffix = filterDom ? `@${filterDom}` : '';
    const mailboxes = filterDom
      ? allMailboxes.filter((m) => m.domain === filterDom || String(m.email).endsWith(suffix))
      : allMailboxes;
    const allAliases = listAliases();
    const aliases = filterDom
      ? allAliases.filter((a) => a.domain === filterDom || String(a.email).endsWith(suffix))
      : allAliases;
    const mxCheck = await checkInboundMxStatus(activeDom);
    res.json({
      provider: getActiveProvider(),
      activeDomain: activeDom,
      collectorEmail: getCollectorEmail(activeDom),
      domains,
      mailboxes,
      aliases,
      totalMailboxes: allMailboxes.length,
      totalAliases: allAliases.length,
      imap: getImapStatus(),
      mxCheck,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ============================================================================
   REAL MAILBOXES (CREATE / PASSWORD / DELETE)
   ============================================================================ */
router.post('/', async (req, res) => {
  const schema = z.object({
    email: z.string().min(1),
    domain: z.string().optional(),
    password: z.string().min(6),
    quota: z.coerce.number().int().min(0).default(500),
    useAsSmtp: z.boolean().optional().default(false),
    fromName: z.string().optional(),
    forwardTo: z.union([z.string().email(), z.literal('')]).optional().default(''),
    tagSubject: z.boolean().optional().default(true),
    reverseAlias: z.boolean().optional().default(true),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Completa usuario, dominio, contraseña (mín. 6) y correo forwardTo válido si lo incluyes' });
  }
  try {
    const result = await createMailbox(parsed.data);
    if (result.forwarding?.active) {
      syncIdleWatchers();
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ============================================================================
   MASKED ALIASES (CREATE, TOGGLE, DELETE)
   ============================================================================ */
router.get('/aliases', (_req, res) => {
  res.json({ aliases: listAliases(), collectorEmail: getCollectorEmail() });
});

router.post('/aliases', async (req, res) => {
  const body = req.body || {};
  try {
    const singleSchema = z.object({
      email: z.string().min(1),
      domain: z.string().optional(),
      forwardTo: z.string().email(),
      label: z.string().max(80).optional().default(''),
      tagSubject: z.boolean().optional().default(true),
      reverseAlias: z.boolean().optional().default(true),
    });
    const parsed = singleSchema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Indica el nombre de la máscara y un correo destino válido' });
    }
    const created = await createMaskedAlias(parsed.data);
    res.json({ ok: true, alias: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.patch('/aliases/:email', async (req, res) => {
  const schema = z.object({
    forwardTo: z.string().email().optional(),
    label: z.string().max(80).optional(),
    active: z.boolean().optional(),
    tagSubject: z.boolean().optional(),
    reverseAlias: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Datos inválidos para actualizar máscara' });
  }
  try {
    const updated = await updateMaskedAlias(decodeURIComponent(req.params.email), parsed.data);
    res.json({ ok: true, alias: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/aliases/:email', async (req, res) => {
  try {
    const result = await removeMaskedAlias(decodeURIComponent(req.params.email));
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ============================================================================
   INBOX MESSAGES, SYNC & MASKED REPLIES
   ============================================================================ */
router.get('/messages', (req, res) => {
  const alias = String(req.query.alias || '');
  const domainFilter = String(req.query.domain || '').trim().toLowerCase();
  const limit = Number(req.query.limit) || 100;
  let rows = listInboxMessages({ alias, limit });
  if (domainFilter) {
    const suffix = `@${domainFilter}`;
    rows = rows.filter((m) =>
      String(m.alias_email || '').toLowerCase().endsWith(suffix) ||
      String(m.to_email || '').toLowerCase().endsWith(suffix)
    );
  }
  const messages = rows.map((m) => ({
    id: m.id,
    alias_email: m.alias_email,
    from_email: m.from_email,
    from_name: m.from_name,
    to_email: m.to_email,
    subject: m.subject,
    snippet: (m.text || '').replace(/\s+/g, ' ').trim().slice(0, 140),
    forwarded_to: m.forwarded_to,
    read: Boolean(m.read),
    attachments_count: (m.attachments || []).length,
    replies_count: (m.replies || []).length,
    created_at: m.created_at,
  }));
  res.json({ messages, imap: getImapStatus() });
});

router.get('/messages/:id', (req, res) => {
  const msg = findInboxMessage(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Mensaje no encontrado' });
  markInboxMessageRead(msg.id, true);
  res.json({ message: msg });
});

router.post('/messages/:id/reply', async (req, res) => {
  const schema = z.object({
    text: z.string().optional(),
    html: z.string().optional(),
    subject: z.string().max(200).optional(),
    fromName: z.string().max(120).optional(),
  }).refine((d) => Boolean(d.text?.trim() || d.html?.trim()), {
    message: 'Escribe una respuesta en text o html',
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Escribe el contenido de la respuesta' });
  }
  try {
    const result = await replyToInboxMessage(req.params.id, {
      ...parsed.data,
      via: req.authVia || 'dashboard',
    });
    res.json({ ok: true, ...result, message: findInboxMessage(req.params.id) });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/messages/:id', (req, res) => {
  deleteInboxMessage(req.params.id);
  res.json({ ok: true });
});

router.post('/sync', async (_req, res) => {
  const result = await syncInboxNow();
  res.status(result.ok ? 200 : 400).json({ ...result, imap: getImapStatus() });
});

/* ============================================================================
   MIGRATION BACKUP & RESTORE (REGENERATE ON NEW SERVER)
   ============================================================================ */
router.get('/backup', async (req, res) => {
  try {
    const includePasswords = req.query.includePasswords !== 'false';
    const backup = await exportMigrationBackup({ includePasswords });
    res.json(backup);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/restore', async (req, res) => {
  const body = req.body || {};
  const backup = body.backup || body;
  try {
    const report = await restoreMigrationBackup(backup, {
      recreateOnServer: body.recreateOnServer !== false,
      targetDomain: body.targetDomain || '',
      fallbackPassword: body.fallbackPassword || '',
    });
    syncIdleWatchers();
    res.json({ ok: true, report });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ============================================================================
   BULK FORWARDING FOR REAL MAILBOXES
   ============================================================================ */
router.post('/forwarding/bulk', (req, res) => {
  const schema = z.object({
    emails: z.array(z.string().email()).min(1).max(200),
    forwardTo: z.union([z.string().email(), z.literal('')]).optional(),
    active: z.boolean().optional(),
    tagSubject: z.boolean().optional(),
    reverseAlias: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Selecciona al menos un buzón y un correo destino (forwardTo) válido' });
  }
  const { emails, forwardTo, active, tagSubject, reverseAlias } = parsed.data;
  const updated = [];
  const errors = [];
  for (const em of emails) {
    try {
      const r = updateMailboxForwarding({
        email: em,
        forwardTo,
        active,
        tagSubject,
        reverseAlias,
      });
      updated.push(r);
    } catch (err) {
      errors.push({ email: em, error: err.message });
    }
  }
  if (updated.length) {
    syncIdleWatchers();
  }
  res.json({
    ok: errors.length === 0 || updated.length > 0,
    count: updated.length,
    updated,
    errors,
  });
});

/* ============================================================================
   REAL MAILBOX IMAP READER & MUTATIONS (KEEP LAST SO NAMED ROUTES MATCH FIRST)
   ============================================================================ */
router.get('/:email/folders', async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email);
    const passwordOverride = String(req.headers['x-mailbox-password'] || '');
    const result = await listRealMailboxFolders(email, { passwordOverride });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || null });
  }
});

router.get('/:email/messages', async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email);
    const folder = String(req.query.folder || 'INBOX');
    const limit = Number(req.query.limit) || 30;
    const unseenOnly = req.query.unseen === 'true' || req.query.unseen === '1';
    const passwordOverride = String(req.headers['x-mailbox-password'] || '');
    const result = await listRealMailboxMessages(email, {
      folder,
      limit,
      unseenOnly,
      passwordOverride,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || null });
  }
});

router.get('/:email/messages/:uid', async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email);
    const uid = Number(req.params.uid);
    const folder = String(req.query.folder || 'INBOX');
    const markSeen = req.query.markSeen !== 'false' && req.query.markSeen !== '0';
    const includeAttachments =
      req.query.includeAttachments === 'true' || req.query.includeAttachments === '1';
    const passwordOverride = String(req.headers['x-mailbox-password'] || '');
    const result = await getRealMailboxMessage(email, uid, {
      folder,
      markSeen,
      includeAttachments,
      passwordOverride,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || null });
  }
});

router.post('/:email/messages/:uid/reply', async (req, res) => {
  const emailListOpt = z.union([z.string().email(), z.array(z.string().email()).min(1)]).optional();
  const schema = z.object({
    folder: z.string().max(120).optional().default('INBOX'),
    text: z.string().optional(),
    html: z.string().optional(),
    subject: z.string().max(200).optional(),
    fromName: z.string().max(120).optional(),
    cc: emailListOpt,
    bcc: emailListOpt,
  }).refine((d) => Boolean(d.text?.trim() || d.html?.trim()), {
    message: 'Escribe una respuesta en text o html',
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Escribe el contenido de la respuesta (text o html)' });
  }
  try {
    const email = decodeURIComponent(req.params.email);
    const uid = Number(req.params.uid);
    const passwordOverride = String(req.headers['x-mailbox-password'] || '');
    const result = await replyToRealMailboxMessage(email, uid, {
      ...parsed.data,
      passwordOverride,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || null });
  }
});

router.delete('/:email/messages/:uid', async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email);
    const uid = Number(req.params.uid);
    const folder = String(req.query.folder || 'INBOX');
    const passwordOverride = String(req.headers['x-mailbox-password'] || '');
    const result = await deleteRealMailboxMessage(email, uid, {
      folder,
      passwordOverride,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || null });
  }
});

router.patch('/:email/forwarding', (req, res) => {
  const schema = z.object({
    forwardTo: z.union([z.string().email(), z.literal('')]).optional(),
    active: z.boolean().optional(),
    tagSubject: z.boolean().optional(),
    reverseAlias: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Correo de reenvío (forwardTo) inválido' });
  }
  try {
    const result = updateMailboxForwarding({
      email: decodeURIComponent(req.params.email),
      ...parsed.data,
    });
    syncIdleWatchers();
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.patch('/:email/password', async (req, res) => {
  const schema = z.object({ password: z.string().min(6) });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Contraseña de al menos 6 caracteres requerida' });
  }
  try {
    const result = await updateMailboxPassword({
      email: decodeURIComponent(req.params.email),
      password: parsed.data.password,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:email', async (req, res) => {
  try {
    const result = await removeMailbox({ email: decodeURIComponent(req.params.email) });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
