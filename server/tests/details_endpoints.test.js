// Les appels utilisés par la fenêtre de détails (client / fournisseur / article) : paramètres acceptés, résultats attendus, isolation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';

let app, A, B;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Détails A'); B = await registerCompany(app.call, 'Détails B'); });
after(async () => { await app.close(); });

test('fiche client / fournisseur / article : soldes, derniers documents, stock et mouvements', async () => {
  const cl = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Détail' } }), 201);
  const su = ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur Détail' } }), 201);
  const p = ok(await c('POST', '/products', { token: A.token, body: { name: 'Article suivi détail', sku: 'DET-001', type: 'product', trackStock: true, stockAlertThreshold: '5', salePrice: '10.000' } }), 201);
  const bc = ok(await c('GET', `/client-balances/${cl.id}`, { token: A.token })); assert.deepEqual(bc.summary, []);
  const bs = ok(await c('GET', `/supplier-balances/${su.id}`, { token: A.token })); assert.deepEqual(bs.summary, []);
  assert.deepEqual(ok(await c('GET', `/invoices?clientId=${cl.id}&limit=5`, { token: A.token })), []);
  assert.deepEqual(ok(await c('GET', `/purchase-invoices?supplierId=${su.id}&limit=5`, { token: A.token })), []);
  const lv = ok(await c('GET', '/stock/levels?q=DET-001&limit=100', { token: A.token })).find((x) => x.productId === p.id);
  assert.ok(lv, 'article suivi présent dans les niveaux'); assert.equal(Number(lv.totalQuantity), 0); assert.ok(Array.isArray(lv.warehouses));
  assert.deepEqual(ok(await c('GET', `/stock/movements?productId=${p.id}&limit=5`, { token: A.token })), []);
  // isolation : une autre société ne lit ni le solde ni le stock de ces fiches
  assert.equal((await c('GET', `/client-balances/${cl.id}`, { token: B.token })).status, 404);
  assert.equal((await c('GET', `/supplier-balances/${su.id}`, { token: B.token })).status, 404);
  assert.equal(ok(await c('GET', '/stock/levels?q=DET-001&limit=100', { token: B.token })).length, 0);
});
