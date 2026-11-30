import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startApp, registerCompany } from './helpers.js';
import { pool } from '../src/config/db.js';

let app, A, B, sup, tax19, prod;
const c = (...a) => app.call(...a);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const pdfText = async (url, token) => {
  const r = await fetch(`${app.base}${url}`, { headers: { authorization: `Bearer ${token}` } }); if (r.status !== 200) return { status: r.status };
  const d = mkdtempSync(path.join(tmpdir(), 'pdf-'));
  try { const f = path.join(d, 'a.pdf'); writeFileSync(f, Buffer.from(await r.arrayBuffer())); const t = spawnSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); return { status: 200, text: t.status === 0 ? t.stdout : null, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition') }; } finally { rmSync(d, { recursive: true, force: true }); }
};

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Reception SARL'); B = await registerCompany(app.call, 'Autre Reception');
  sup = ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur Matériaux SA', address: 'Zone industrielle, Ben Arous' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Souris sans fil', salePrice: '100', taxRateId: tax19.id, trackStock: true } }), 201);
});
after(() => app.close());

test('bon de réception : PDF (fournisseur, entrepôt, quantités, signatures, aucun prix), filigrane brouillon, isolation', async () => {
  const o = ok(await c('POST', '/purchase-orders', { token: A.token, body: { supplierId: sup.id, issueDate: today, lines: [{ productId: prod.id, description: 'Souris sans fil', quantity: 12, unitPrice: '25', taxRateId: tax19.id }] } }), 201);
  ok(await c('POST', `/purchase-orders/${o.id}/confirm`, { token: A.token }));
  const full = ok(await c('GET', `/purchase-orders/${o.id}`, { token: A.token }));
  const r = ok(await c('POST', '/purchase-receipts', { token: A.token, body: { orderId: o.id, receiptDate: today, vehiclePlate: '88 tun 123', supplierRef: 'BL-7788', notes: 'Palette abîmée au coin', lines: [{ orderLineId: full.lines[0].id, quantity: 8 }] } }), 201);
  const d = await pdfText(`/purchase-receipts/${r.id}/pdf`, A.token);
  assert.equal(d.status, 200); assert.equal(d.type, 'application/pdf'); assert.match(d.disp, /BR-brouillon\.pdf/);
  if (d.text) {
    for (const t of [/BON DE\s+RÉCEPTION/, /Fournisseur Matériaux SA/, /Ben Arous/, /BL-7788/, /88 TUN 123/, /Souris sans fil/, /Réceptionné par/, /Palette abîmée/, /Brouillon/]) assert.match(d.text, t);
    assert.doesNotMatch(d.text, /TND|TVA|Total|25,000/, 'un bon de réception ne montre aucun prix');
  }
  ok(await c('POST', `/purchase-receipts/${r.id}/validate`, { token: A.token }));
  const v = await pdfText(`/purchase-receipts/${r.id}/pdf`, A.token);
  assert.match(v.disp, /BR-\d{4}-\d{5}\.pdf/);
  if (v.text) { assert.doesNotMatch(v.text, /Brouillon/); assert.match(v.text, /Commande|CMD|ACH|BC/i); }
  assert.equal((await pdfText(`/purchase-receipts/${r.id}/pdf`, B.token)).status, 404, 'autre entreprise');
  assert.equal((await fetch(`${app.base}/purchase-receipts/${r.id}/pdf`)).status, 401);
});

test('bon de transfert : adresse des DEUX entrepôts obligatoire pour valider (brouillon libre), stock intact tant que refusé', async () => {
  const wh1 = ok(await c('GET', '/stock/warehouses', { token: A.token }))[0];
  const wh2 = ok(await c('POST', '/stock/warehouses', { token: A.token, body: { code: 'SFX', name: 'Dépôt Sfax' } }), 201);
  const prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Câble transfert', salePrice: '10', taxRateId: tax19.id, trackStock: true } }), 201);
  const e = ok(await c('POST', '/stock/entries', { token: A.token, body: { warehouseId: wh1.id, date: today, lines: [{ productId: prod.id, quantity: 10, unitCost: '20' }] } }), 201);
  ok(await c('POST', `/stock/entries/${e.id}/validate`, { token: A.token }));
  const t = ok(await c('POST', '/stock/transfers', { token: A.token, body: { warehouseId: wh1.id, toWarehouseId: wh2.id, date: today, vehiclePlate: '5 TUN 9', lines: [{ productId: prod.id, quantity: 4 }] } }), 201); // brouillon accepté sans adresse
  const refused = await c('POST', `/stock/transfers/${t.id}/validate`, { token: A.token });
  assert.equal(refused.status, 422); assert.equal(refused.body.error.code, 'WAREHOUSE_ADDRESS_REQUIRED'); assert.match(refused.body.error.message, new RegExp(wh1.name));
  await pool.query("UPDATE warehouses SET address = 'Rue de la Liberté, Sousse' WHERE public_id = ?", [wh1.id]);
  const refused2 = await c('POST', `/stock/transfers/${t.id}/validate`, { token: A.token });
  assert.equal(refused2.body.error.code, 'WAREHOUSE_ADDRESS_REQUIRED'); assert.match(refused2.body.error.message, /Dépôt Sfax/);
  const lv = ok(await c('GET', `/stock/levels?q=${encodeURIComponent(prod.name)}`, { token: A.token })).find((x) => x.productId === prod.id);
  assert.equal(Number(lv.quantity), 10, 'aucun mouvement tant que le bon est refusé');
  await pool.query("UPDATE warehouses SET address = '   ' WHERE public_id = ?", [wh2.id]);
  assert.equal((await c('POST', `/stock/transfers/${t.id}/validate`, { token: A.token })).status, 422, 'une adresse faite d\'espaces ne compte pas');
  await pool.query("UPDATE warehouses SET address = 'Route de Tunis km 3, Sfax' WHERE public_id = ?", [wh2.id]);
  assert.equal((await c('POST', `/stock/transfers/${t.id}/validate`, { token: A.token })).status, 200);
  // les entrées et prélèvements n'exigent pas d'adresse
  const w = ok(await c('POST', '/stock/withdrawals', { token: A.token, body: { warehouseId: wh2.id, date: today, reason: 'Usage', lines: [{ productId: prod.id, quantity: 1 }] } }), 201);
  assert.equal((await c('POST', `/stock/withdrawals/${w.id}/validate`, { token: A.token })).status, 200);
});

test('stock négatif : autorisé par défaut pour les prélèvements ; réglage désactivé = refus avec message qui dit où le changer', async () => {
  const wh = ok(await c('GET', '/stock/warehouses', { token: A.token }))[0];
  const p2 = ok(await c('POST', '/products', { token: A.token, body: { name: 'Article rare', salePrice: '10', taxRateId: tax19.id, trackStock: true } }), 201);
  const mk = async () => ok(await c('POST', '/stock/withdrawals', { token: A.token, body: { warehouseId: wh.id, date: today, reason: 'Test', lines: [{ productId: p2.id, quantity: 3 }] } }), 201);
  const a = await mk(); assert.equal((await c('POST', `/stock/withdrawals/${a.id}/validate`, { token: A.token })).status, 200, 'défaut : jamais refusé');
  ok(await c('PATCH', '/companies/current/settings', { token: A.token, body: { stock: { allowNegative: false } } }));
  const b = await mk(); const r = await c('POST', `/stock/withdrawals/${b.id}/validate`, { token: A.token });
  assert.equal(r.status, 409); assert.equal(r.body.error.code, 'STOCK_INSUFFICIENT'); assert.match(r.body.error.message, /Autoriser le stock négatif/);
});
