// Marges et rentabilité (marge BRUTE, jamais un bénéfice net). Lecture seule, réservé aux rôles ayant « margin.read » (coûts d'achat sensibles).
// company_id vient toujours de la session. Voir margins.service.js pour la méthode de valorisation du coût.
import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { authenticate, requirePermission } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { HttpError } from '../../utils/httpError.js';
import { toCsv } from '../../core/csv.js';
import { audit } from '../../core/audit.js';
import { pool } from '../../config/db.js';
import { fromScaled } from '../../core/calc.js';
import { loadMargins, summarize, byProduct, byInvoice, checkRange, pct, M } from './margins.service.js';

const router = Router();
router.use(authenticate, requirePermission('margin.read'));
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date AAAA-MM-JJ');
const RANGE = z.object({ from: day, to: day });
const strip = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_')));

const dayMs = 86_400_000; const iso = (d) => d.toISOString().slice(0, 10);
const previousRange = (from, to) => { const len = Math.round((new Date(to) - new Date(from)) / dayMs) + 1; const pTo = new Date(new Date(from) - dayMs); return { from: iso(new Date(pTo - (len - 1) * dayMs)), to: iso(pTo) }; };
const delta = (a, b) => ({ revenue: M(BigInt(a.revenue.replace('.', '')) - BigInt(b.revenue.replace('.', ''))), grossMargin: M(BigInt(a.grossMargin.replace('.', '')) - BigInt(b.grossMargin.replace('.', ''))),
  marginPctPoints: a.marginPct != null && b.marginPct != null ? (Number(a.marginPct) - Number(b.marginPct)).toFixed(2) : null });

router.get('/summary', validate({ query: RANGE.extend({ compareFrom: day.optional(), compareTo: day.optional() }) }), asyncHandler(async (req, res) => {
  const { from, to } = req.query; checkRange(from, to);
  const cmp = req.query.compareFrom && req.query.compareTo ? { from: req.query.compareFrom, to: req.query.compareTo } : previousRange(from, to); checkRange(cmp.from, cmp.to);
  const cur = summarize(await loadMargins(req.auth.companyId, from, to)); const prev = summarize(await loadMargins(req.auth.companyId, cmp.from, cmp.to));
  res.json({ data: { period: { from, to }, ...cur, comparison: { period: cmp, ...prev, change: delta(cur, prev) } },
    meta: { note: 'Marge brute (ventes nettes − coût d\'achat des marchandises). Ce n\'est pas un bénéfice net : les charges ne sont pas déduites.' } });
}));

router.get('/products', validate({ query: RANGE.extend({ sort: z.enum(['margin', 'pct', 'revenue']).default('margin'), order: z.enum(['asc', 'desc']).default('desc'), limit: z.coerce.number().int().min(1).max(500).default(100) }) }), asyncHandler(async (req, res) => {
  const { from, to, sort, order, limit } = req.query; checkRange(from, to);
  const rows = byProduct(await loadMargins(req.auth.companyId, from, to));
  const key = { margin: (r) => r._m, pct: (r) => (r.marginPct == null ? -1e18 : Number(r.marginPct)), revenue: (r) => r._rev }[sort];
  rows.sort((a, b) => { const x = key(a); const y = key(b); const c = x < y ? -1 : x > y ? 1 : 0; return order === 'asc' ? c : -c; });
  res.json({ data: rows.slice(0, limit).map(strip), meta: { total: rows.length } });
}));

router.get('/invoices', validate({ query: RANGE.extend({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(25), q: z.string().trim().max(60).optional() }) }), asyncHandler(async (req, res) => {
  const { from, to, page, limit, q } = req.query; checkRange(from, to);
  let rows = byInvoice(await loadMargins(req.auth.companyId, from, to));
  if (q) rows = rows.filter((r) => `${r.number} ${r.clientName}`.toLowerCase().includes(q.toLowerCase()));
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  res.json({ data: rows.slice((page - 1) * limit, page * limit).map(strip), meta: { page, limit, total: rows.length, pages: Math.max(1, Math.ceil(rows.length / limit)) } });
}));

// Détail d'une facture / d'un avoir : marge par ligne de vente
router.get('/invoices/:id', validate({ params: z.object({ id: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  const [[inv]] = await pool.query("SELECT id, public_id, number, kind, DATE_FORMAT(issue_date,'%Y-%m-%d') AS d FROM invoices WHERE company_id = ? AND public_id = ? AND status = 'issued'", [req.auth.companyId, req.params.id]);
  if (!inv) throw new HttpError(404, 'NOT_FOUND', 'Facture introuvable');
  const { lines } = await loadMargins(req.auth.companyId, inv.d, inv.d);
  const mine = lines.filter((l) => l.invId === Number(inv.id));
  const BASIS = { stock: 'Coût réel (mouvements de stock)', estimated: 'Estimation (CMUP actuel / prix d\'achat indicatif)', credit: 'Avoir', none: 'Coût non disponible' };
  res.json({ data: { id: inv.public_id, number: inv.number, kind: inv.kind, date: inv.d,
    lines: mine.map((l) => { const margin = l.known ? l.revenue - l.cost : null; return { description: l.description, productName: l.productName, quantity: fromScaled(l.qty, 4), revenue: M(l.revenue), cost: l.known && l.basis !== 'credit' ? M(l.cost) : null,
      grossMargin: margin == null ? null : M(margin), marginPct: margin == null ? null : (l.revenue > 0n ? pct(margin, l.revenue) : null), costBasis: l.basis, costBasisLabel: BASIS[l.basis] }; }),
    totals: strip(byInvoice({ lines: mine })[0] ?? {}) } });
}));

router.get('/export.csv', validate({ query: RANGE.extend({ view: z.enum(['products', 'invoices']).default('products') }) }), asyncHandler(async (req, res) => {
  const { from, to, view } = req.query; checkRange(from, to);
  const data = await loadMargins(req.auth.companyId, from, to);
  const head = ['Ventes nettes HT', 'Ventes avec coût connu', 'Ventes sans coût connu', 'Coût', 'Marge brute', 'Taux de marge %'];
  const cols = (r) => [r.revenue, r.revenueWithCost, r.revenueWithoutCost, r.cost, r.grossMargin, r.marginPct ?? ''];
  const text = view === 'products'
    ? toCsv(['Article', 'Réf.', 'Quantité nette', ...head], byProduct(data).map((r) => [r.name, r.sku ?? '', r.quantity, ...cols(r)]))
    : toCsv(['Pièce', 'Type', 'Date', 'Client', ...head], byInvoice(data).map((r) => [r.number ?? '', r.kind === 'credit_note' ? 'Avoir' : 'Facture', r.date, r.clientName, ...cols(r)]));
  await audit(null, { companyId: req.auth.companyId, userId: req.auth.userId, action: 'margin.export', entityType: 'margins', ip: req.ip, meta: { view, from, to } });
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="marges-${view}-${from}_${to}.csv"` }).send(text);
}));

export default router;
