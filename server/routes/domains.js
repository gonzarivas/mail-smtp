const express = require('express');
const { z } = require('zod');
const { requireAdmin } = require('../middleware/auth');
const {
  listDomainsOverview,
  addDomain,
  switchActiveDomain,
  removeDomainCascade,
} = require('../services/domains');

const router = express.Router();

// Solo sesión admin del dashboard (no API key pública)
router.use(requireAdmin);

/* GET /api/domains — List all managed domains, counts, DKIM & active status */
router.get('/', async (_req, res) => {
  try {
    const data = await listDomainsOverview();
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* POST /api/domains — Add and provision a new domain (mailbox + DKIM + settings) */
router.post('/', async (req, res) => {
  const schema = z.object({
    domain: z.string().min(3),
    fromLocalPart: z.string().min(1).max(64).optional().default('noreply'),
    fromName: z.string().min(1).max(120).optional().default('Dispatch'),
    password: z.string().optional().default(''),
    smtpHost: z.string().optional().default(''),
    smtpPort: z.coerce.number().int().min(1).max(65535).optional().default(587),
    smtpSecure: z.boolean().optional().default(false),
    smtpUser: z.string().optional().default(''),
    activate: z.boolean().optional().default(true),
  });

  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Ingresa un nombre de dominio válido (ej. midominio.com)' });
  }

  try {
    const created = await addDomain(parsed.data);
    const overview = await listDomainsOverview();
    res.json({ ...created, ...overview });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* POST /api/domains/:domain/activate — Select active workspace domain */
router.post('/:domain/activate', async (req, res) => {
  try {
    const switched = switchActiveDomain(decodeURIComponent(req.params.domain));
    const overview = await listDomainsOverview();
    res.json({ ...switched, ...overview });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* DELETE /api/domains/:domain — Delete domain + ALL its mailboxes, aliases, DKIM & messages */
router.delete('/:domain', async (req, res) => {
  try {
    const report = await removeDomainCascade(decodeURIComponent(req.params.domain));
    const overview = await listDomainsOverview();
    res.json({ ...report, ...overview });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
