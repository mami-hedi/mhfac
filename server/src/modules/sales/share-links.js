// Lien public temporaire vers le PDF d'un document (WhatsApp ne permet pas de joindre un fichier automatiquement).
// Sécurité : jeton aléatoire de 256 bits (jamais stocké en clair), expiration obligatoire (défaut 7 jours, max 30), révocable,
// lecture seule, un seul fichier (le PDF) ; l'entreprise et le document viennent de la base, jamais de l'URL. Chaque création est journalisée.
import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { HttpError } from '../../utils/httpError.js';
import { audit } from '../../core/audit.js';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { requirePermission } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParam } from './common.js';

const MAX_PER_HOUR = 100;
const DEFAULT_DAYS = 7;
const registry = new Map(); // doc_type -> cfg de attachEmailRoutes
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const fileSafe = (s) => String(s ?? 'document').replace(/[^\w.\-]+/g, '_').slice(0, 80);
export const registerShareKind = (cfg) => registry.set(cfg.type, cfg);

const createBody = z.object({ days: z.coerce.number().int().min(1).max(30).default(DEFAULT_DAYS) });

export function attachShareRoutes(router, cfg) {
  registerShareKind(cfg);
  router.post('/:id/share-link', requirePermission(`${cfg.perm}.write`), validate({ params: idParam, body: createBody }), asyncHandler(async (req, res) => {
    const doc = await cfg.fetchDoc(pool, req.auth.companyId, req.params.id);
    cfg.assertSendable(doc);
    if (!doc.number) throw new HttpError(409, 'INVALID_STATE', 'Un brouillon sans numéro ne peut pas être partagé');
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM document_share_links WHERE company_id = ? AND created_at > (UTC_TIMESTAMP() - INTERVAL 1 HOUR)', [req.auth.companyId]);
    if (n >= MAX_PER_HOUR) throw new HttpError(429, 'SHARE_RATE_LIMIT', `Limite de ${MAX_PER_HOUR} liens par heure atteinte`);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('INSERT INTO document_share_links (company_id, doc_type, doc_public_id, token_hash, expires_at, created_by) VALUES (?,?,?,?, UTC_TIMESTAMP() + INTERVAL ? DAY, ?)',
      [req.auth.companyId, cfg.type, doc.id, hash(token), req.body.days, req.auth.userId]);
    await audit(null, { companyId: req.auth.companyId, userId: req.auth.userId, action: `${cfg.type}.share_link`, entityType: cfg.entity, entityId: doc.id, ip: req.ip, meta: { days: req.body.days } });
    const url = `${req.protocol}://${req.get('host')}/api/v1/public/documents/${token}`;
    const [[row]] = await pool.query('SELECT DATE_FORMAT(expires_at, \'%Y-%m-%dT%H:%i:%sZ\') AS e FROM document_share_links WHERE token_hash = ?', [hash(token)]);
    res.status(201).json({ data: { url, expiresAt: row.e, days: req.body.days } });
  }));

  // Révoque tous les liens encore actifs du document.
  router.delete('/:id/share-links', requirePermission(`${cfg.perm}.write`), validate({ params: idParam }), asyncHandler(async (req, res) => {
    const doc = await cfg.fetchDoc(pool, req.auth.companyId, req.params.id);
    const [r] = await pool.query('UPDATE document_share_links SET revoked_at = UTC_TIMESTAMP() WHERE company_id = ? AND doc_type = ? AND doc_public_id = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()', [req.auth.companyId, cfg.type, doc.id]);
    await audit(null, { companyId: req.auth.companyId, userId: req.auth.userId, action: `${cfg.type}.share_link_revoked`, entityType: cfg.entity, entityId: doc.id, ip: req.ip, meta: { revoked: r.affectedRows } });
    res.json({ data: { revoked: r.affectedRows } });
  }));

  router.get('/:id/share-links', requirePermission(`${cfg.perm}.read`), validate({ params: idParam }), asyncHandler(async (req, res) => {
    const doc = await cfg.fetchDoc(pool, req.auth.companyId, req.params.id);
    const [rows] = await pool.query('SELECT created_at, expires_at, revoked_at, last_access_at, access_count FROM document_share_links WHERE company_id = ? AND doc_type = ? AND doc_public_id = ? ORDER BY id DESC LIMIT 20', [req.auth.companyId, cfg.type, doc.id]);
    res.json({ data: rows.map((r) => ({ createdAt: r.created_at, expiresAt: r.expires_at, revokedAt: r.revoked_at, lastAccessAt: r.last_access_at, accessCount: r.access_count })) });
  }));
}

// Route PUBLIQUE (sans connexion) : GET /public/documents/:token
export const publicShareRouter = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Trop de demandes, réessayez dans une minute' } } });
const gone = () => new HttpError(404, 'LINK_INVALID', 'Ce lien est invalide, expiré ou a été révoqué. Demandez un nouveau lien à l\'expéditeur.');
publicShareRouter.get('/documents/:token', limiter, asyncHandler(async (req, res) => {
  const token = String(req.params.token);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw gone();
  const [[link]] = await pool.query('SELECT l.id, l.company_id, l.doc_type, l.doc_public_id FROM document_share_links l JOIN companies c ON c.id = l.company_id WHERE l.token_hash = ? AND l.revoked_at IS NULL AND l.expires_at > UTC_TIMESTAMP() AND c.status = \'active\'', [hash(token)]);
  const cfg = link && registry.get(link.doc_type);
  if (!cfg) throw gone();
  let doc;
  try { doc = await cfg.fetchDoc(pool, link.company_id, link.doc_public_id); } catch { throw gone(); }
  const buf = await cfg.render(doc, link.company_id);
  await pool.query('UPDATE document_share_links SET access_count = access_count + 1, last_access_at = UTC_TIMESTAMP() WHERE id = ?', [link.id]);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${fileSafe(doc.number)}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' }).send(buf);
}));
