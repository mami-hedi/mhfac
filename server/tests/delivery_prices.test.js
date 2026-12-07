import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startApp, registerCompany } from './helpers.js';

let app, A, B, client, tax19;
// Texte extrait du PDF (pdftotext) — null si l'outil n'est pas installé.
const pdfText = async (id) => {
  const r = await fetch(`${app.base}/delivery-notes/${id}/pdf`, { headers: { authorization: `Bearer ${A.token}` } }); assert.equal(r.status, 200);
  const d = mkdtempSync(path.join(tmpdir(), 'pdf-'));
  try { const f = path.join(d, 'a.pdf'); writeFileSync(f, Buffer.from(await r.arrayBuffer())); const t = spawnSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); return t.status === 0 ? t.stdout : null; } finally { rmSync(d, { recursive: true, force: true }); }
};
const c = (...a) => app.call(...a);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Prix BL SARL'); B = await registerCompany(app.call, 'Autre SARL');
  client = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Prix' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
});
after(() => app.close());

test('BL généré depuis une facture : modification (véhicule, prix) en brouillon, prix recalculés côté serveur', async () => {
  const inv = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, lines: [{ description: 'Article A', quantity: 4, unitPrice: '50', discountPct: '10', taxRateId: tax19.id }] } }), 201);
  ok(await c('POST', `/invoices/${inv.id}/issue`, { token: A.token }));
  const g = ok(await c('POST', `/invoices/${inv.id}/delivery-note`, { token: A.token, body: {} }), 201);
  let bl = ok(await c('GET', `/delivery-notes/${g.deliveryNoteId}`, { token: A.token }));
  assert.equal(bl.showPrices, false); assert.equal(bl.pricing, null); assert.equal(bl.lines[0].unitPrice, undefined, 'aucun prix par défaut');
  // modification : véhicule + case « prix » ; les lignes suivent la facture (aucune ligne envoyée)
  bl = ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, vehiclePlate: '123 tun 4567', showPrices: true, deliveryAddress: 'Sousse', notes: null } }));
  assert.equal(bl.vehiclePlate, '123 TUN 4567'); assert.equal(bl.showPrices, true);
  assert.equal(bl.lines[0].unitPrice, '50.000'); assert.equal(Number(bl.lines[0].discountPct), 10);
  assert.equal(bl.lines[0].netAmount, '180.000'); // 4 × 50 − 10 %
  assert.equal(bl.pricing.totalHt, '180.000'); assert.equal(bl.pricing.totalTax, '34.200'); assert.equal(bl.pricing.totalTtc, '214.200');
  // showPrices absent à la modification suivante = inchangé
  bl = ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, vehiclePlate: '', notes: null } }));
  assert.equal(bl.showPrices, true); assert.equal(bl.vehiclePlate, null);
  // PDF avec prix
  const withPrices = await pdfText(bl.id);
  if (withPrices) { assert.match(withPrices, /180[,.\s]?000/); assert.match(withPrices, /214[,.\s]?200/); assert.match(withPrices, /Total TTC/i); assert.doesNotMatch(withPrices, /Net à payer/i); }
  // désactivation, puis validation : verrouillé
  bl = ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, showPrices: false } }));
  assert.equal(bl.pricing, null);
  const without = await pdfText(bl.id);
  if (without) { assert.doesNotMatch(without, /214[,.\s]?200/); assert.doesNotMatch(without, /Total TTC/i); }
  ok(await c('POST', `/delivery-notes/${bl.id}/validate`, { token: A.token }));
  assert.equal((await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, showPrices: true } })).status, 409);
  assert.equal((await c('PUT', `/delivery-notes/${bl.id}`, { token: B.token, body: { deliveryDate: today } })).status, 404, 'isolation entre entreprises');
});

test('BL généré depuis une commande : prix sur la quantité livrée (partielle)', async () => {
  const o = ok(await c('POST', '/orders', { token: A.token, body: { clientId: client.id, issueDate: today, lines: [{ description: 'Marchandise', quantity: 10, unitPrice: '10', taxRateId: tax19.id }] } }), 201);
  const co = ok(await c('POST', `/orders/${o.id}/confirm`, { token: A.token }));
  const bl = ok(await c('POST', '/delivery-notes', { token: A.token, body: { orderId: co.id, deliveryDate: today, showPrices: true, lines: [{ orderLineId: co.lines[0].id, quantity: 3 }] } }), 201);
  assert.equal(bl.pricing.totalHt, '30.000'); assert.equal(bl.pricing.totalTax, '5.700'); assert.equal(bl.pricing.totalTtc, '35.700');
  // modification depuis l'écran : mêmes quantités renvoyées au format de la lecture
  const upd = ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, vehiclePlate: '5 TUN 9', showPrices: true, lines: bl.lines.map((l) => ({ orderLineId: l.orderLineId, quantity: String(Number(l.quantity)) })) } }));
  assert.equal(upd.vehiclePlate, '5 TUN 9'); assert.equal(upd.pricing.totalTtc, '35.700');
});

test('BL avec prix : le FODEC de la commande / facture d\'origine est repris (mêmes totaux que le document source)', async () => {
  const F = await registerCompany(app.call, 'Fodec BL SARL');
  const cf = ok(await c('POST', '/clients', { token: F.token, body: { name: 'Client Fodec' } }), 201);
  const t19 = ok(await c('GET', '/tax-rates', { token: F.token })).find((t) => t.rate === '19.00');
  ok(await c('PATCH', '/companies/current/settings', { token: F.token, body: { sales: { fodecEnabled: true, fodecRate: '1.00' } } }));
  // commande : 1 000 soumis au FODEC + 500 non soumis → FODEC 10, HT 1 500, TVA 19 % sur 1 510 = 286,900, TTC 1 796,900
  const o = ok(await c('POST', '/orders', { token: F.token, body: { clientId: cf.id, issueDate: today, lines: [{ description: 'Soumis', quantity: 1, unitPrice: '1000', taxRateId: t19.id, fodec: true }, { description: 'Non soumis', quantity: 1, unitPrice: '500', taxRateId: t19.id, fodec: false }] } }), 201);
  const co = ok(await c('POST', `/orders/${o.id}/confirm`, { token: F.token }));
  assert.equal(co.fodecAmount, '10.000'); assert.equal(co.totalTtc, '1796.900');
  const bl = ok(await c('POST', '/delivery-notes', { token: F.token, body: { orderId: co.id, deliveryDate: today, showPrices: true, lines: co.lines.map((l) => ({ orderLineId: l.id, quantity: 1 })) } }), 201);
  assert.equal(bl.pricing.fodecAmount, '10.000'); assert.equal(bl.pricing.fodecRate, '1.00');
  assert.equal(bl.pricing.totalHt, co.totalHt); assert.equal(bl.pricing.totalTax, co.totalTax); assert.equal(bl.pricing.totalTtc, co.totalTtc, 'BL livré en totalité = même TTC que la commande');
  // livraison partielle : le FODEC suit la quantité livrée (2 × 1 000 soumis, 1 livré → FODEC 10, TVA 191,900, TTC 1 201,900)
  const o2 = ok(await c('POST', '/orders', { token: F.token, body: { clientId: cf.id, issueDate: today, lines: [{ description: 'Soumis', quantity: 2, unitPrice: '1000', taxRateId: t19.id, fodec: true }] } }), 201);
  const co2 = ok(await c('POST', `/orders/${o2.id}/confirm`, { token: F.token }));
  const bl2 = ok(await c('POST', '/delivery-notes', { token: F.token, body: { orderId: co2.id, deliveryDate: today, showPrices: true, lines: [{ orderLineId: co2.lines[0].id, quantity: 1 }] } }), 201);
  assert.equal(bl2.pricing.fodecAmount, '10.000'); assert.equal(bl2.pricing.totalHt, '1000.000'); assert.equal(bl2.pricing.totalTax, '191.900'); assert.equal(bl2.pricing.totalTtc, '1201.900');
});
