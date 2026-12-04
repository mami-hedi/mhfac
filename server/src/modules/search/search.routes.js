// Recherche globale : clients (nom, téléphone, matricule fiscal), fournisseurs (nom, téléphone), articles (nom, SKU, code-barres),
// factures (numéro ou nom du client). Chaque groupe n'est interrogé que si l'utilisateur a la permission de lecture correspondante ;
// company_id vient toujours de la session. Résultats limités (8 par groupe), requête de 2 caractères minimum.
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { authenticate } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { escapeLike } from '../../core/list.js';

const router = Router();
router.use(authenticate);
const LIMIT = 8;

router.get('/', validate({ query: z.object({ q: z.string().trim().min(2).max(60) }) }), asyncHandler(async (req, res) => {
  const cid = req.auth.companyId; const can = (p) => req.auth.permissions.has(p);
  const like = `%${escapeLike(req.query.q)}%`; const digits = req.query.q.replace(/[\s.\-/]/g, '');
  const phoneLike = digits.length >= 3 ? `%${escapeLike(digits)}%` : like;
  const out = { clients: [], suppliers: [], products: [], invoices: [] };
  const jobs = [];
  if (can('client.read')) jobs.push(pool.query(`SELECT public_id, code, name, phone, tax_id, status FROM clients WHERE company_id = ? AND (name LIKE ? OR REPLACE(REPLACE(phone,' ',''),'-','') LIKE ? OR tax_id LIKE ? OR code LIKE ?) ORDER BY name LIMIT ${LIMIT}`, [cid, like, phoneLike, like, like])
    .then(([r]) => { out.clients = r.map((x) => ({ id: x.public_id, code: x.code, name: x.name, phone: x.phone, taxId: x.tax_id, archived: x.status !== 'active' })); }));
  if (can('supplier.read')) jobs.push(pool.query(`SELECT public_id, code, name, phone, status FROM suppliers WHERE company_id = ? AND (name LIKE ? OR REPLACE(REPLACE(phone,' ',''),'-','') LIKE ? OR code LIKE ?) ORDER BY name LIMIT ${LIMIT}`, [cid, like, phoneLike, like])
    .then(([r]) => { out.suppliers = r.map((x) => ({ id: x.public_id, code: x.code, name: x.name, phone: x.phone, archived: x.status !== 'active' })); }));
  if (can('product.read')) jobs.push(pool.query(`SELECT public_id, sku, barcode, name, type, status FROM products WHERE company_id = ? AND (name LIKE ? OR sku LIKE ? OR barcode LIKE ?) ORDER BY name LIMIT ${LIMIT}`, [cid, like, like, like])
    .then(([r]) => { out.products = r.map((x) => ({ id: x.public_id, sku: x.sku, barcode: x.barcode, name: x.name, type: x.type, archived: x.status !== 'active' })); }));
  if (can('invoice.read')) jobs.push(pool.query(`SELECT i.public_id, i.number, i.status, i.total_ttc, i.currency, c.name AS client_name FROM invoices i JOIN clients c ON c.id = i.client_id
      WHERE i.company_id = ? AND i.kind = 'invoice' AND (i.number LIKE ? OR c.name LIKE ?) ORDER BY i.id DESC LIMIT ${LIMIT}`, [cid, like, like])
    .then(([r]) => { out.invoices = r.map((x) => ({ id: x.public_id, number: x.number, status: x.status, clientName: x.client_name, totalTtc: x.total_ttc, currency: x.currency })); }));
  await Promise.all(jobs);
  res.json({ data: out });
}));

export default router;
