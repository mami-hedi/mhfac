// Journal d'activité (lecture seule) : qui a fait quoi, sur quel module, quand, avec les anciennes/nouvelles valeurs quand elles sont tracées.
// Aucune route d'écriture n'existe : les traces ne sont ni modifiables ni supprimables depuis l'application.
// Isolation : company_id vient toujours de la session. Réservé aux rôles ayant « audit.read » (propriétaire, administrateur).
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { authenticate, requirePermission } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { HttpError } from '../../utils/httpError.js';
import { escapeLike } from '../../core/list.js';
import { toCsv } from '../../core/csv.js';
import { audit } from '../../core/audit.js';

const router = Router();
router.use(authenticate, requirePermission('audit.read'));

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date AAAA-MM-JJ');
const Q = z.object({
  userId: z.string().uuid().optional(), from: day.optional(), to: day.optional(),
  module: z.string().trim().max(60).regex(/^[a-z_]+$/).optional(), action: z.string().trim().max(80).regex(/^[a-z_.]+$/).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50),
});

// Types d'enregistrements dont on sait afficher le libellé (table -> colonne lisible)
const LABELS = { clients: 'name', suppliers: 'name', products: 'name', invoices: 'number', quotes: 'number', sales_orders: 'number', delivery_notes: 'number', purchase_invoices: 'number', payments: 'number', supplier_payments: 'number' };
const SECRET = /pass|token|secret|hash|totp|recovery|code_|key/i;
const clean = (v) => {
  if (v == null) return null;
  const o = typeof v === 'string' ? JSON.parse(v) : v;
  if (typeof o !== 'object') return o;
  return Object.fromEntries(Object.entries(o).filter(([k]) => !SECRET.test(k)));
};
// Tunisie = UTC+1 fixe (pas d'heure d'été) : bornes de jour converties en UTC
const startOf = (d) => new Date(`${d}T00:00:00+01:00`);
const endOf = (d) => new Date(new Date(`${d}T00:00:00+01:00`).getTime() + 86_400_000);

function where(auth, q) {
  const w = ['a.company_id = ?']; const p = [auth.companyId];
  if (q.userId) { w.push('u.public_id = ?'); p.push(q.userId); }
  if (q.from) { w.push('a.created_at >= ?'); p.push(startOf(q.from)); }
  if (q.to) { w.push('a.created_at < ?'); p.push(endOf(q.to)); }
  if (q.module) { w.push('a.entity_type = ?'); p.push(q.module); }
  if (q.action) { w.push('a.action = ?'); p.push(q.action); }
  if (q.q) { w.push('(a.action LIKE ? OR a.entity_id LIKE ?)'); p.push(`%${escapeLike(q.q)}%`, `%${escapeLike(q.q)}%`); }
  return { sql: w.join(' AND '), p };
}
const FROM = 'FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id';

async function labelsFor(companyId, rows) {
  const out = new Map();
  for (const [table, col] of Object.entries(LABELS)) {
    const ids = [...new Set(rows.filter((r) => r.entity_type === table && r.entity_id).map((r) => r.entity_id))];
    if (!ids.length) continue;
    const [ex] = await pool.query(`SELECT public_id, ${col} AS label FROM ${table} WHERE company_id = ? AND public_id IN (?)`, [companyId, ids]);
    ex.forEach((e) => out.set(`${table}:${e.public_id}`, e.label));
  }
  return out;
}
const dto = (r, labels) => ({ id: String(r.id), at: r.created_at, userId: r.user_pid, userName: r.full_name ?? null, action: r.action, module: r.entity_type, entityId: r.entity_id,
  entityLabel: labels.get(`${r.entity_type}:${r.entity_id}`) ?? null, ip: r.ip, details: clean(r.meta) });

router.get('/', validate({ query: Q }), asyncHandler(async (req, res) => {
  const q = req.query; const { sql, p } = where(req.auth, q);
  if (q.from && q.to && q.from > q.to) throw new HttpError(422, 'INVALID_RANGE', 'La date de début dépasse la date de fin');
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${FROM} WHERE ${sql}`, p);
  const [rows] = await pool.query(`SELECT a.id, a.created_at, a.action, a.entity_type, a.entity_id, a.ip, a.meta, u.public_id AS user_pid, u.full_name ${FROM} WHERE ${sql} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...p, q.limit, (q.page - 1) * q.limit]);
  const labels = await labelsFor(req.auth.companyId, rows);
  res.json({ data: rows.map((r) => dto(r, labels)), meta: { page: q.page, limit: q.limit, total, pages: Math.max(1, Math.ceil(total / q.limit)) } });
}));

// Valeurs proposées dans les filtres (utilisateurs, modules, actions de l'entreprise)
router.get('/filters', asyncHandler(async (req, res) => {
  const cid = req.auth.companyId;
  const [users] = await pool.query('SELECT u.public_id AS id, u.full_name AS name FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = ? ORDER BY u.full_name', [cid]);
  const [mods] = await pool.query('SELECT DISTINCT entity_type AS v FROM audit_logs WHERE company_id = ? AND entity_type IS NOT NULL ORDER BY 1 LIMIT 200', [cid]);
  const [acts] = await pool.query('SELECT DISTINCT action AS v FROM audit_logs WHERE company_id = ? ORDER BY 1 LIMIT 500', [cid]);
  res.json({ data: { users, modules: mods.map((m) => m.v), actions: acts.map((a) => a.v) } });
}));

router.get('/export.csv', validate({ query: Q.omit({ page: true, limit: true }) }), asyncHandler(async (req, res) => {
  const { sql, p } = where(req.auth, req.query);
  const [rows] = await pool.query(`SELECT a.id, a.created_at, a.action, a.entity_type, a.entity_id, a.ip, a.meta, u.public_id AS user_pid, u.full_name ${FROM} WHERE ${sql} ORDER BY a.id DESC LIMIT 10000`, p);
  const labels = await labelsFor(req.auth.companyId, rows);
  await audit(null, { companyId: req.auth.companyId, userId: req.auth.userId, action: 'audit.export', entityType: 'audit_logs', ip: req.ip, meta: { rows: rows.length } });
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="journal-activite.csv"' });
  res.send(toCsv(['Date (UTC)', 'Utilisateur', 'Action', 'Module', 'Enregistrement', 'IP', 'Détails'],
    rows.map((r) => { const d = dto(r, labels); return [new Date(d.at).toISOString(), d.userName ?? 'Système', d.action, d.module ?? '', d.entityLabel ?? d.entityId ?? '', d.ip ?? '', d.details ? JSON.stringify(d.details) : '']; })));
}));

export default router;
