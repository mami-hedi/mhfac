// Marge BRUTE = ventes nettes (HT, après remises de ligne et remise globale, avoirs déduits) − coût d'achat des marchandises vendues.
// Ce n'est PAS un bénéfice net : charges, salaires, loyers, etc. ne sont pas pris en compte.
//
// Valorisation du coût (méthode unique, documentée) : coût moyen pondéré (CMUP) APPLIQUÉ PAR LE STOCK AU MOMENT DE LA SORTIE.
//  1. 'stock'     : coût réel des mouvements de stock de la vente (sortie liée à la ligne de facture, ou au bon de livraison de la commande / de la facture).
//  2. 'estimated' : aucun mouvement lié (vente sans sortie de stock) → CMUP actuel de l'article, à défaut prix d'achat indicatif de la fiche. Signalé comme estimation.
//  3. aucun coût disponible (services, lignes libres, article sans coût) → marge NON calculée (jamais de coût inventé) ; la ligne est comptée dans « ventes sans coût connu ».
// Avoirs : le chiffre d'affaires est diminué du montant de l'avoir. Retours clients validés : le coût de la marchandise remise en stock (au coût de sortie d'origine) est restitué.
// Montants en BigInt (millimes), devise de l'entreprise (taux figé à l'émission). Seules les factures/avoirs émis comptent (brouillons et annulés exclus).
import { pool } from '../../config/db.js';
import { toScaled, fromScaled } from '../../core/calc.js';
import { HttpError } from '../../utils/httpError.js';

const dr = (n, d) => (n + d / 2n) / d;
const s3 = (v) => { const s = String(v ?? '0'); const neg = s.startsWith('-'); const b = toScaled(neg ? s.slice(1) : s, 3); return neg ? -b : b; };
const s4 = (v) => { const t = String(v ?? '0'); const neg = t.startsWith('-'); const b = toScaled(neg ? t.slice(1) : t, 4); return neg ? -b : b; };
export const M = (n) => fromScaled(n, 3);
export const pct = (m, r) => (r > 0n ? fromScaled(dr(m * 10000n, r), 2) : null); // taux de marge = marge / ventes (2 décimales)

export function checkRange(from, to) {
  if (from > to) throw new HttpError(422, 'INVALID_RANGE', 'La date de début dépasse la date de fin');
  if ((new Date(to) - new Date(from)) / 86_400_000 > 1100) throw new HttpError(422, 'RANGE_TOO_LARGE', 'Période limitée à 3 ans');
}

// Lignes de vente de la période avec ventes nettes et coût
export async function loadMargins(companyId, from, to) {
  const [lines] = await pool.query(
    `SELECT l.id AS line_id, l.position, l.product_id, l.description, l.quantity, l.net_amount, i.id AS inv_id, i.public_id AS inv_pid, i.number, i.kind, DATE_FORMAT(i.issue_date,'%Y-%m-%d') AS d,
            i.exchange_rate, i.subtotal, i.global_discount_amount, i.credited_invoice_id, i.delivery_note_id, i.order_id, c.name AS client_name, c.public_id AS client_pid,
            p.public_id AS prod_pid, p.type AS ptype, p.name AS pname, p.sku, p.purchase_price, p.track_stock, ps.avg_cost
     FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id JOIN clients c ON c.id = i.client_id
     LEFT JOIN products p ON p.id = l.product_id LEFT JOIN product_stock ps ON ps.product_id = p.id
     WHERE i.company_id = ? AND i.status = 'issued' AND i.issue_date BETWEEN ? AND ? ORDER BY i.issue_date, i.id, l.position`, [companyId, from, to]);
  const invPids = [...new Set(lines.filter((l) => l.kind === 'invoice').map((l) => l.inv_pid))];
  const exact = new Map(); // ligne de facture -> coût réel net
  for (let k = 0; k < invPids.length; k += 500) {
    const [mv] = await pool.query("SELECT source_line_id, SUM(total_cost) AS tc FROM stock_movements WHERE company_id = ? AND source_type = 'invoice' AND source_id IN (?) GROUP BY source_line_id", [companyId, invPids.slice(k, k + 500)]);
    mv.forEach((m) => exact.set(Number(m.source_line_id), -s3(m.tc)));
  }
  // coût unitaire réel par (bon de livraison, article) pour les factures issues d'un BL / d'une commande
  const dnIds = [...new Set(lines.map((l) => l.delivery_note_id).filter(Boolean))]; const orderIds = [...new Set(lines.filter((l) => !l.delivery_note_id).map((l) => l.order_id).filter(Boolean))];
  const dnByInv = new Map(); // inv_id -> [dn public ids]
  const dnPidById = new Map(); const dnPidsByOrder = new Map();
  if (dnIds.length) { const [r] = await pool.query("SELECT id, public_id FROM delivery_notes WHERE company_id = ? AND id IN (?) AND status = 'validated'", [companyId, dnIds]); r.forEach((x) => dnPidById.set(Number(x.id), x.public_id)); }
  if (orderIds.length) { const [r] = await pool.query("SELECT order_id, public_id FROM delivery_notes WHERE company_id = ? AND order_id IN (?) AND status = 'validated'", [companyId, orderIds]); r.forEach((x) => { const a = dnPidsByOrder.get(Number(x.order_id)) ?? []; a.push(x.public_id); dnPidsByOrder.set(Number(x.order_id), a); }); }
  for (const l of lines) if (!dnByInv.has(l.inv_id)) dnByInv.set(l.inv_id, l.delivery_note_id ? [dnPidById.get(Number(l.delivery_note_id))].filter(Boolean) : (dnPidsByOrder.get(Number(l.order_id)) ?? []));
  const allDn = [...new Set([...dnByInv.values()].flat())]; const dnUnit = new Map(); // `${dn}:${product}` -> {cost, qty}
  for (let k = 0; k < allDn.length; k += 500) {
    const [mv] = await pool.query("SELECT source_id, product_id, SUM(total_cost) AS tc, SUM(quantity) AS q FROM stock_movements WHERE company_id = ? AND source_type = 'delivery_note' AND source_id IN (?) GROUP BY source_id, product_id", [companyId, allDn.slice(k, k + 500)]);
    mv.forEach((m) => dnUnit.set(`${m.source_id}:${m.product_id}`, { cost: -s3(m.tc), qty: -s4(m.q) }));
  }

  const out = lines.map((l) => {
    const sign = l.kind === 'credit_note' ? -1n : 1n;
    const net = s3(l.net_amount); const sub = s3(l.subtotal); const gd = s3(l.global_discount_amount); const rate = toScaled(l.exchange_rate, 6);
    const afterGlobal = sub > 0n ? dr(net * (sub - gd), sub) : net;
    const revenue = sign * dr(afterGlobal * rate, 1000000n);
    const qty = toScaled(l.quantity, 4);
    const physical = l.product_id && l.ptype === 'product';
    let cost = 0n; let basis = 'none';
    if (physical && l.kind === 'invoice') {
      if (exact.has(Number(l.line_id))) { cost = exact.get(Number(l.line_id)); basis = 'stock'; }
      else {
        const u = (dnByInv.get(l.inv_id) ?? []).map((dn) => dnUnit.get(`${dn}:${l.product_id}`)).find((x) => x && x.qty > 0n);
        if (u) { cost = dr(u.cost * qty, u.qty); basis = 'stock'; } // coût moyen des sorties × quantité facturée
        else {
          const avg = l.avg_cost != null ? toScaled(l.avg_cost, 4) : 0n; const pp = l.purchase_price != null ? toScaled(l.purchase_price, 3) * 10n : 0n;
          const unit = l.track_stock && avg > 0n ? avg : pp;
          if (unit > 0n) { cost = dr(unit * qty, 100000n); basis = 'estimated'; }
        }
      }
    } else if (physical && l.kind === 'credit_note') basis = 'credit';
    const known = basis !== 'none';
    return { lineId: l.line_id, invId: l.inv_id, invPid: l.inv_pid, number: l.number, kind: l.kind, date: l.d, clientName: l.client_name, creditedInvoiceId: l.credited_invoice_id,
      productPid: l.prod_pid ?? null, productName: l.pname ?? null, sku: l.sku ?? null, productId: l.product_id ? Number(l.product_id) : null, description: l.description,
      qty: sign * qty, revenue, cost, basis, known };
  });

  const [ret] = await pool.query("SELECT m.product_id, p.public_id AS prod_pid, p.name, p.sku, DATE_FORMAT(m.movement_date,'%Y-%m') AS ym, SUM(m.total_cost) AS tc FROM stock_movements m JOIN products p ON p.id = m.product_id WHERE m.company_id = ? AND m.source_type = 'sales_return' AND m.movement_date BETWEEN ? AND ? GROUP BY m.product_id, p.public_id, p.name, p.sku, DATE_FORMAT(m.movement_date,'%Y-%m')", [companyId, from, to]);
  const returns = ret.map((r) => ({ productId: Number(r.product_id), productPid: r.prod_pid, name: r.name, sku: r.sku, ym: r.ym, cost: s3(r.tc) }));
  return { lines: out, returns };
}

const blank = () => ({ revenue: 0n, revenueKnown: 0n, revenueUnknown: 0n, cost: 0n, estimatedCost: 0n, returnsCost: 0n });
function add(t, l) { t.revenue += l.revenue; if (l.known) { t.revenueKnown += l.revenue; t.cost += l.cost; if (l.basis === 'estimated') t.estimatedCost += l.cost; } else t.revenueUnknown += l.revenue; }
export const finish = (t) => { const margin = t.revenueKnown - (t.cost - t.returnsCost); return { revenue: M(t.revenue), revenueWithCost: M(t.revenueKnown), revenueWithoutCost: M(t.revenueUnknown), cost: M(t.cost - t.returnsCost), costOfReturnsRestored: M(t.returnsCost),
  estimatedCost: M(t.estimatedCost), grossMargin: M(margin), marginPct: pct(margin, t.revenueKnown), coveragePct: t.revenue > 0n ? pct(t.revenueKnown, t.revenue) : null }; };

export function summarize({ lines, returns }) {
  const total = blank(); const months = new Map();
  const mon = (ym) => { if (!months.has(ym)) months.set(ym, blank()); return months.get(ym); };
  for (const l of lines) { add(total, l); add(mon(l.date.slice(0, 7)), l); }
  for (const r of returns) { total.returnsCost += r.cost; mon(r.ym).returnsCost += r.cost; }
  return { ...finish(total), monthly: [...months.entries()].sort().map(([month, t]) => ({ month, ...finish(t) })) };
}

export function byProduct({ lines, returns }) {
  const m = new Map(); const get = (k, init) => { if (!m.has(k)) m.set(k, { ...blank(), qty: 0n, ...init }); return m.get(k); };
  for (const l of lines) { const key = l.productId ?? `free:${l.description}`; const r = get(key, { id: l.productPid, name: l.productName ?? l.description, sku: l.sku, free: !l.productId }); add(r, l); r.qty += l.qty; }
  for (const x of returns) { const r = get(x.productId, { id: x.productPid, name: x.name, sku: x.sku }); r.returnsCost += x.cost; }
  return [...m.values()].map((r) => ({ id: r.id, name: r.name, sku: r.sku, quantity: fromScaled(r.qty, 4), ...finish(r), _m: r.revenueKnown - (r.cost - r.returnsCost), _rev: r.revenue, _k: r.revenueKnown }));
}

export function byInvoice({ lines }) {
  const m = new Map();
  for (const l of lines) { if (!m.has(l.invId)) m.set(l.invId, { ...blank(), id: l.invPid, number: l.number, kind: l.kind, date: l.date, clientName: l.clientName }); add(m.get(l.invId), l); }
  return [...m.values()].map((r) => ({ id: r.id, number: r.number, kind: r.kind, date: r.date, clientName: r.clientName, ...finish(r), _m: r.revenueKnown - r.cost, _k: r.revenueKnown }));
}
