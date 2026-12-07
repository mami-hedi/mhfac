// Adresses de livraison supplémentaires d'un client : /clients/:clientId/addresses
// company_id vient de la session ; chaque adresse est toujours cherchée avec (entreprise, client). Une adresse déjà utilisée par un document
// ne peut pas être supprimée, seulement archivée (le document garde de toute façon sa copie figée).
import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../../config/db.js';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { authenticate, requirePermission } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { HttpError } from '../../utils/httpError.js';
import { audit, diffChanges } from '../../core/audit.js';
import { newPublicId } from '../../core/ids.js';
import { addressSnapshot } from './address-helpers.js';

const MAX_PER_CLIENT = 50;
const opt = (max) => z.preprocess((v) => (v === '' || v === undefined ? null : v), z.string().trim().max(max).nullable());
const shape = {
  label: z.string().trim().min(1, 'Libellé requis').max(100),
  recipientName: opt(190), phone: opt(40), address: z.string().trim().min(3, 'Adresse requise').max(255),
  governorate: opt(100), postalCode: opt(20), instructions: opt(500), isDefault: z.boolean().default(false),
};
const createSchema = z.object(shape);
const updateSchema = z.object(shape).partial();
const params = z.object({ clientId: z.string().uuid() });
const paramsAddr = params.extend({ addrId: z.string().uuid() });
const KEYS = ['label', 'recipientName', 'phone', 'address', 'governorate', 'postalCode', 'instructions', 'isDefault'];

const dto = (a) => ({ ...addressSnapshot(a), isDefault: !!a.is_default, status: a.status, createdAt: a.created_at, updatedAt: a.updated_at });
const flat = (a) => ({ label: a.label, recipientName: a.recipient_name, phone: a.phone, address: a.address, governorate: a.governorate, postalCode: a.postal_code, instructions: a.instructions, isDefault: !!a.is_default });

async function clientOf(conn, companyId, publicId) {
  const [[c]] = await conn.query('SELECT id, public_id, name, address, governorate, postal_code, phone FROM clients WHERE company_id = ? AND public_id = ?', [companyId, publicId]);
  if (!c) throw new HttpError(404, 'NOT_FOUND', 'Client introuvable');
  return c;
}
async function addressOf(conn, companyId, clientId, publicId, forUpdate = false) {
  const [[a]] = await conn.query(`SELECT * FROM client_addresses WHERE company_id = ? AND client_id = ? AND public_id = ? ${forUpdate ? 'FOR UPDATE' : ''}`, [companyId, clientId, publicId]);
  if (!a) throw new HttpError(404, 'NOT_FOUND', 'Adresse introuvable');
  return a;
}
async function usedBy(conn, id) {
  let n = 0;
  for (const t of ['quotes', 'sales_orders', 'invoices', 'delivery_notes']) { const [[r]] = await conn.query(`SELECT COUNT(*) AS n FROM ${t} WHERE delivery_address_id = ?`, [id]); n += Number(r.n); }
  return n;
}

const router = Router();
router.use(authenticate);

router.get('/:clientId/addresses', requirePermission('client.read'), validate({ params, query: z.object({ includeArchived: z.enum(['true', 'false']).optional() }) }), asyncHandler(async (req, res) => {
  const c = await clientOf(pool, req.auth.companyId, req.params.clientId);
  const [rows] = await pool.query(`SELECT * FROM client_addresses WHERE company_id = ? AND client_id = ? ${req.query.includeArchived === 'true' ? '' : "AND status = 'active'"} ORDER BY is_default DESC, label, id`, [req.auth.companyId, c.id]);
  res.json({ data: { principal: { label: 'Adresse principale', recipientName: c.name, phone: c.phone, address: c.address, governorate: c.governorate, postalCode: c.postal_code }, addresses: rows.map(dto) } });
}));

router.post('/:clientId/addresses', requirePermission('client.write'), validate({ params, body: createSchema }), asyncHandler(async (req, res) => {
  const out = await withTransaction(async (conn) => {
    const c = await clientOf(conn, req.auth.companyId, req.params.clientId);
    await conn.query('SELECT id FROM clients WHERE id = ? FOR UPDATE', [c.id]); // sérialise les créations concurrentes (limite, adresse par défaut)
    const [[n]] = await conn.query("SELECT COUNT(*) AS n FROM client_addresses WHERE client_id = ? AND status = 'active'", [c.id]);
    if (Number(n.n) >= MAX_PER_CLIENT) throw new HttpError(422, 'TOO_MANY_ADDRESSES', `Maximum ${MAX_PER_CLIENT} adresses actives par client`);
    const b = req.body; const publicId = newPublicId();
    if (b.isDefault) await conn.query('UPDATE client_addresses SET is_default = 0 WHERE client_id = ?', [c.id]);
    await conn.query('INSERT INTO client_addresses (public_id, company_id, client_id, label, recipient_name, phone, address, governorate, postal_code, instructions, is_default, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [publicId, req.auth.companyId, c.id, b.label, b.recipientName, b.phone, b.address, b.governorate, b.postalCode, b.instructions, b.isDefault ? 1 : 0, req.auth.userId]);
    await audit(conn, { companyId: req.auth.companyId, userId: req.auth.userId, action: 'client.address_created', entityType: 'clients', entityId: c.public_id, ip: req.ip, meta: { label: b.label, address: publicId } });
    return dto(await addressOf(conn, req.auth.companyId, c.id, publicId));
  });
  res.status(201).json({ data: out });
}));

router.patch('/:clientId/addresses/:addrId', requirePermission('client.write'), validate({ params: paramsAddr, body: updateSchema }), asyncHandler(async (req, res) => {
  const out = await withTransaction(async (conn) => {
    const c = await clientOf(conn, req.auth.companyId, req.params.clientId);
    const a = await addressOf(conn, req.auth.companyId, c.id, req.params.addrId, true);
    const b = req.body; const next = { ...flat(a), ...b };
    if (b.isDefault === true && a.status !== 'active') throw new HttpError(422, 'ADDRESS_ARCHIVED', 'Une adresse archivée ne peut pas être l\'adresse par défaut');
    if (b.isDefault === true) await conn.query('UPDATE client_addresses SET is_default = 0 WHERE client_id = ?', [c.id]);
    await conn.query('UPDATE client_addresses SET label = ?, recipient_name = ?, phone = ?, address = ?, governorate = ?, postal_code = ?, instructions = ?, is_default = ? WHERE id = ?',
      [next.label, next.recipientName, next.phone, next.address, next.governorate, next.postalCode, next.instructions, next.isDefault ? 1 : 0, a.id]);
    const changes = diffChanges(flat(a), next, KEYS);
    if (Object.keys(changes).length) await audit(conn, { companyId: req.auth.companyId, userId: req.auth.userId, action: 'client.address_updated', entityType: 'clients', entityId: c.public_id, ip: req.ip, meta: { address: a.public_id, changes } });
    return dto(await addressOf(conn, req.auth.companyId, c.id, a.public_id));
  });
  res.json({ data: out });
}));

for (const [verb, status] of [['archive', 'archived'], ['restore', 'active']]) {
  router.post(`/:clientId/addresses/:addrId/${verb}`, requirePermission('client.write'), validate({ params: paramsAddr }), asyncHandler(async (req, res) => {
    const out = await withTransaction(async (conn) => {
      const c = await clientOf(conn, req.auth.companyId, req.params.clientId);
      const a = await addressOf(conn, req.auth.companyId, c.id, req.params.addrId, true);
      await conn.query('UPDATE client_addresses SET status = ?, is_default = IF(? = \'archived\', 0, is_default) WHERE id = ?', [status, status, a.id]);
      await audit(conn, { companyId: req.auth.companyId, userId: req.auth.userId, action: `client.address_${status === 'archived' ? 'archived' : 'restored'}`, entityType: 'clients', entityId: c.public_id, ip: req.ip, meta: { address: a.public_id, label: a.label } });
      return dto(await addressOf(conn, req.auth.companyId, c.id, a.public_id));
    });
    res.json({ data: out });
  }));
}

router.delete('/:clientId/addresses/:addrId', requirePermission('client.write'), validate({ params: paramsAddr }), asyncHandler(async (req, res) => {
  await withTransaction(async (conn) => {
    const c = await clientOf(conn, req.auth.companyId, req.params.clientId);
    const a = await addressOf(conn, req.auth.companyId, c.id, req.params.addrId, true);
    const n = await usedBy(conn, a.id);
    if (n > 0) throw new HttpError(409, 'ADDRESS_IN_USE', `Cette adresse figure sur ${n} document(s) : archivez-la plutôt que de la supprimer`);
    await conn.query('DELETE FROM client_addresses WHERE id = ?', [a.id]);
    await audit(conn, { companyId: req.auth.companyId, userId: req.auth.userId, action: 'client.address_deleted', entityType: 'clients', entityId: c.public_id, ip: req.ip, meta: { address: a.public_id, label: a.label } });
  });
  res.status(204).end();
}));

export default router;
