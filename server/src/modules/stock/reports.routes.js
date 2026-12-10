// Stock : valorisation (valeur du stock par entrepôt / catégorie / article) et liste « à réapprovisionner ».
// Lecture seule : aucune écriture de stock ici. Valorisation = quantité × coût moyen pondéré (CMUP) de l'article.
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { requirePermission } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { fromScaled } from '../../core/calc.js';
import { signedScaled } from './stock.service.js';

const router = Router();

// Même périmètre que l'écran Inventaire : articles actifs, de type « produit », avec suivi de stock.
const SCOPE = "p.company_id = ? AND p.track_stock = 1 AND p.type = 'product' AND p.status = 'active'";

// ---------- Valorisation
router.get('/valuation', requirePermission('stock.read'), asyncHandler(async (req, res) => {
  const cid = req.auth.companyId;
  const [[tot]] = await pool.query(
    `SELECT COUNT(*) AS articles, COALESCE(SUM(ROUND(COALESCE(ps.quantity, 0) * COALESCE(ps.avg_cost, 0), 3)), 0) AS value,
            COALESCE(SUM(CASE WHEN COALESCE(ps.quantity, 0) > 0 AND COALESCE(ps.avg_cost, 0) = 0 THEN 1 ELSE 0 END), 0) AS no_cost,
            COALESCE(SUM(CASE WHEN COALESCE(ps.quantity, 0) < 0 THEN 1 ELSE 0 END), 0) AS negative
       FROM products p LEFT JOIN product_stock ps ON ps.product_id = p.id WHERE ${SCOPE}`, [cid]);
  const [byWarehouse] = await pool.query(
    `SELECT w.public_id, w.name, w.status, COUNT(DISTINCT p.id) AS articles, COALESCE(SUM(ROUND(l.quantity * COALESCE(ps.avg_cost, 0), 3)), 0) AS value
       FROM stock_levels l JOIN warehouses w ON w.id = l.warehouse_id JOIN products p ON p.id = l.product_id LEFT JOIN product_stock ps ON ps.product_id = p.id
      WHERE ${SCOPE} AND l.company_id = p.company_id AND l.quantity <> 0 GROUP BY w.id ORDER BY value DESC, w.name`, [cid]);
  const [byCategory] = await pool.query(
    `SELECT c.name AS category, COUNT(*) AS articles, COALESCE(SUM(ROUND(COALESCE(ps.quantity, 0) * COALESCE(ps.avg_cost, 0), 3)), 0) AS value
       FROM products p LEFT JOIN product_stock ps ON ps.product_id = p.id LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE ${SCOPE} GROUP BY c.id, c.name ORDER BY value DESC, c.name`, [cid]);
  const [top] = await pool.query(
    `SELECT p.public_id, p.sku, p.name, p.unit, COALESCE(ps.quantity, 0) AS qty, COALESCE(ps.avg_cost, 0) AS avg_cost, ROUND(COALESCE(ps.quantity, 0) * COALESCE(ps.avg_cost, 0), 3) AS value
       FROM products p LEFT JOIN product_stock ps ON ps.product_id = p.id WHERE ${SCOPE} AND COALESCE(ps.quantity, 0) > 0
      ORDER BY value DESC, p.name LIMIT 10`, [cid]);
  res.json({ data: {
    totalValue: tot.value, articles: Number(tot.articles), withoutCost: Number(tot.no_cost), negativeStock: Number(tot.negative), method: 'Coût moyen pondéré',
    byWarehouse: byWarehouse.map((r) => ({ id: r.public_id, name: r.name, archived: r.status !== 'active', articles: Number(r.articles), value: r.value })),
    byCategory: byCategory.map((r) => ({ category: r.category ?? 'Sans catégorie', articles: Number(r.articles), value: r.value })),
    topArticles: top.map((r) => ({ productId: r.public_id, sku: r.sku, name: r.name, unit: r.unit, quantity: r.qty, avgCost: r.avg_cost, value: r.value })),
  } });
}));

// ---------- À réapprovisionner
// Règle de suggestion (affichée à l'écran, modifiable avant commande) : revenir à 2 × le seuil d'alerte,
// moins ce qui est déjà en stock et ce qui est déjà commandé (commandes fournisseur confirmées non encore reçues).
const upToWhole = (s4) => ((s4 + 9999n) / 10000n) * 10000n;
router.get('/reorder', requirePermission('stock.read'), validate({ query: z.object({}).passthrough() }), asyncHandler(async (req, res) => {
  const cid = req.auth.companyId;
  const [rows] = await pool.query(
    `SELECT p.id, p.public_id, p.sku, p.name, p.unit, p.stock_alert_threshold AS thr, COALESCE(ps.quantity, 0) AS qty, COALESCE(ps.avg_cost, 0) AS avg_cost, p.purchase_price
       FROM products p LEFT JOIN product_stock ps ON ps.product_id = p.id
      WHERE ${SCOPE} AND p.stock_alert_threshold IS NOT NULL AND COALESCE(ps.quantity, 0) <= p.stock_alert_threshold ORDER BY p.name, p.id LIMIT 500`, [cid]);
  if (!rows.length) return res.json({ data: [], meta: { rule: 'Quantité suggérée = 2 × seuil d\'alerte − stock − déjà commandé' } });
  const ids = rows.map((r) => r.id);
  // déjà commandé : lignes de commandes confirmées moins les réceptions validées
  const [ordered] = await pool.query(
    `SELECT ol.product_id, SUM(ol.quantity - COALESCE(rc.q, 0)) AS pending
       FROM purchase_order_lines ol JOIN purchase_orders o ON o.id = ol.purchase_order_id AND o.status = 'confirmed' AND o.company_id = ?
       LEFT JOIN (SELECT l.order_line_id, SUM(l.quantity) AS q FROM purchase_receipt_lines l JOIN purchase_receipts r ON r.id = l.purchase_receipt_id AND r.status = 'validated' GROUP BY l.order_line_id) rc ON rc.order_line_id = ol.id
      WHERE ol.product_id IN (?) GROUP BY ol.product_id`, [cid, ids]);
  const pending = new Map(ordered.map((r) => [Number(r.product_id), signedScaled(r.pending, 4)]));
  // fournisseur habituel = celui du document d'achat (commande ou facture non annulée) le plus récent contenant l'article
  const [sup] = await pool.query(
    `SELECT x.product_id, s.public_id AS supplier_pid, s.name AS supplier_name FROM (
        SELECT ol.product_id, o.supplier_id, o.issue_date, o.id AS doc_id, 1 AS rk FROM purchase_order_lines ol JOIN purchase_orders o ON o.id = ol.purchase_order_id WHERE o.company_id = ? AND o.status <> 'cancelled' AND ol.product_id IN (?)
        UNION ALL
        SELECT il.product_id, i.supplier_id, i.issue_date, i.id AS doc_id, 2 AS rk FROM purchase_invoice_lines il JOIN purchase_invoices i ON i.id = il.purchase_invoice_id WHERE i.company_id = ? AND i.status <> 'cancelled' AND il.product_id IN (?)
      ) x JOIN suppliers s ON s.id = x.supplier_id AND s.status = 'active' ORDER BY x.issue_date DESC, x.rk, x.doc_id DESC`, [cid, ids, cid, ids]);
  const lastSupplier = new Map(); for (const r of sup) if (!lastSupplier.has(Number(r.product_id))) lastSupplier.set(Number(r.product_id), { id: r.supplier_pid, name: r.supplier_name });
  const data = rows.map((r) => {
    const qty = signedScaled(r.qty, 4); const thr = signedScaled(r.thr, 4); const onOrder = pending.get(Number(r.id)) ?? 0n;
    let sugg = thr * 2n - qty - (onOrder > 0n ? onOrder : 0n);
    sugg = sugg > 0n ? upToWhole(sugg) : 0n;
    return {
      productId: r.public_id, sku: r.sku, name: r.name, unit: r.unit, quantity: r.qty, threshold: r.thr, onOrder: fromScaled(onOrder > 0n ? onOrder : 0n, 4), suggestedQuantity: fromScaled(sugg, 4),
      alreadyOrdered: sugg === 0n, purchasePrice: r.purchase_price ?? null, supplier: lastSupplier.get(Number(r.id)) ?? null,
    };
  });
  res.json({ data, meta: { rule: 'Quantité suggérée = 2 × seuil d\'alerte − stock − déjà commandé (arrondie à l\'unité supérieure)' } });
}));

export default router;
