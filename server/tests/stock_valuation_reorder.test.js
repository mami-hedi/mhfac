import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';

let app, A, B, sup, tax19, pa, pb, wh;
const c = (...a) => app.call(...a);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
let n = 0; const ref = () => `VR-${Date.now()}-${++n}`;
const L = (p, q, price) => ({ productId: p.id, description: p.name, quantity: q, unitPrice: price, taxRateId: tax19.id });
const enter = async (p, q, price) => {
  const d = ok(await c('POST', '/purchase-invoices', { token: A.token, body: { supplierId: sup.id, issueDate: today, supplierRef: ref(), stockEntry: true, lines: [L(p, q, price)] } }), 201);
  ok(await c('POST', `/purchase-invoices/${d.id}/record`, { token: A.token }));
};
const reorderOf = async (p) => ok(await c('GET', '/stock/reorder', { token: A.token })).find((x) => x.productId === p.id);

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Valorisation A'); B = await registerCompany(app.call, 'Valorisation B');
  sup = ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur Habituel' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  pa = ok(await c('POST', '/products', { token: A.token, body: { name: 'Article A', salePrice: '100', taxRateId: tax19.id, trackStock: true, stockAlertThreshold: '20' } }), 201);
  pb = ok(await c('POST', '/products', { token: A.token, body: { name: 'Article B', salePrice: '40', taxRateId: tax19.id, trackStock: true, stockAlertThreshold: '2' } }), 201);
  await enter(pa, 10, '50'); await enter(pb, 4, '20');
  wh = ok(await c('GET', '/stock/warehouses', { token: A.token }))[0];
});
after(() => app.close());

test('valorisation : total, entrepôts, catégories, plus grosses valeurs, isolation entre sociétés', async () => {
  const v = ok(await c('GET', '/stock/valuation', { token: A.token }));
  assert.equal(Number(v.totalValue), 580); assert.equal(v.articles, 2); assert.equal(v.withoutCost, 0); assert.equal(v.negativeStock, 0);
  assert.equal(v.byWarehouse.reduce((s, w) => s + Number(w.value), 0), 580);
  assert.equal(v.byCategory[0].category, 'Sans catégorie'); assert.equal(Number(v.byCategory[0].value), 580);
  assert.equal(v.topArticles[0].name, 'Article A'); assert.equal(Number(v.topArticles[0].value), 500);
  // même total que l'écran Inventaire
  const lv = await c('GET', '/stock/levels', { token: A.token }); assert.equal(Number(lv.body.meta.totalValue), 580);
  // autre société : rien
  const vb = ok(await c('GET', '/stock/valuation', { token: B.token })); assert.equal(Number(vb.totalValue), 0); assert.equal(vb.articles, 0);
  assert.equal((await c('GET', '/stock/valuation')).status, 401);
});

test('à réapprovisionner : seuil, quantité suggérée, fournisseur habituel, déjà commandé', async () => {
  const r = await reorderOf(pa);
  assert.ok(r, 'A (10 ≤ 20) est listé'); assert.equal(Number(r.suggestedQuantity), 30); assert.equal(r.supplier.name, 'Fournisseur Habituel'); assert.equal(r.alreadyOrdered, false);
  assert.equal(await reorderOf(pb), undefined, 'B (4 > 2) n\'est pas listé');
  // commande brouillon : ne compte pas comme « déjà commandé »
  const o = ok(await c('POST', '/purchase-orders', { token: A.token, body: { supplierId: sup.id, issueDate: today, lines: [L(pa, 25, '50')] } }), 201);
  assert.equal(Number((await reorderOf(pa)).suggestedQuantity), 30);
  // confirmée : 25 déjà commandés -> 40 - 10 - 25 = 5
  ok(await c('POST', `/purchase-orders/${o.id}/confirm`, { token: A.token }));
  const r2 = await reorderOf(pa); assert.equal(Number(r2.onOrder), 25); assert.equal(Number(r2.suggestedQuantity), 5);
  // suffisamment commandé -> plus de suggestion
  const o2 = ok(await c('POST', '/purchase-orders', { token: A.token, body: { supplierId: sup.id, issueDate: today, lines: [L(pa, 30, '50')] } }), 201); ok(await c('POST', `/purchase-orders/${o2.id}/confirm`, { token: A.token }));
  const r3 = await reorderOf(pa); assert.equal(r3.alreadyOrdered, true); assert.equal(Number(r3.suggestedQuantity), 0);
  // commande annulée : ne compte plus
  ok(await c('POST', `/purchase-orders/${o2.id}/cancel`, { token: A.token, body: { reason: 'Annulée par test' } }));
  assert.equal(Number((await reorderOf(pa)).suggestedQuantity), 5);
  // le brouillon de commande se crée avec la route existante à partir de la suggestion
  const d = ok(await c('POST', '/purchase-orders', { token: A.token, body: { supplierId: sup.id, issueDate: today, lines: [{ productId: pa.id, quantity: '5' }] } }), 201);
  assert.equal(d.status, 'draft');
  // isolation
  assert.deepEqual(ok(await c('GET', '/stock/reorder', { token: B.token })), []);
});

test('inventaire : écarts valorisés (estimation en brouillon, valeur réelle une fois validé)', async () => {
  const doc = ok(await c('POST', '/stock/counts', { token: A.token, body: { warehouseId: wh.id, date: today } }), 201);
  const lines = [{ productId: pa.id, countedQuantity: '8' }, { productId: pb.id, countedQuantity: '5' }];
  const d = ok(await c('PUT', `/stock/counts/${doc.id}/lines`, { token: A.token, body: { lines } }));
  assert.equal(d.valuation.estimated, true); assert.equal(Number(d.valuation.shortage), -100); assert.equal(Number(d.valuation.surplus), 20); assert.equal(Number(d.valuation.net), -80);
  const la = d.lines.find((l) => l.productId === pa.id); assert.equal(Number(la.differenceValue), -100); assert.equal(Number(la.difference), -2);
  const v = ok(await c('POST', `/stock/counts/${doc.id}/validate`, { token: A.token, body: { reason: 'Inventaire annuel' } }));
  assert.equal(v.valuation.estimated, false); assert.equal(Number(v.valuation.shortage), -100); assert.equal(Number(v.valuation.surplus), 20); assert.equal(Number(v.valuation.net), -80);
  const va = v.lines.find((l) => l.productId === pa.id); assert.equal(Number(va.appliedQuantity), -2); assert.equal(Number(va.differenceValue), -100);
  // la valeur du stock a baissé du net des écarts : 580 - 80
  assert.equal(Number(ok(await c('GET', '/stock/valuation', { token: A.token })).totalValue), 500);
});
