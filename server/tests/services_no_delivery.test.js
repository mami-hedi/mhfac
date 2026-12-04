import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';

let app, A, client, tax19, prod, svc;
const c = (...a) => app.call(...a);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const code = (r) => r.body?.error?.code;
const L = (p, q, price = '100') => ({ productId: p.id, description: p.name, quantity: q, unitPrice: price, taxRateId: tax19.id });
const MSG = 'Les services ne nécessitent pas de bon de livraison';
const mkOrder = async (lines) => { const o = ok(await c('POST', '/orders', { token: A.token, body: { clientId: client.id, issueDate: today, lines } }), 201); return ok(await c('POST', `/orders/${o.id}/confirm`, { token: A.token })); };
const mkInv = async (lines) => { const d = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, dueDate: today, lines } }), 201); return ok(await c('POST', `/invoices/${d.id}/issue`, { token: A.token })); };
const blBody = (o, lines) => ({ orderId: o.id, deliveryDate: today, lines });

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Services A');
  client = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Services' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Clavier services', salePrice: '100', taxRateId: tax19.id, trackStock: true } }), 201);
  svc = ok(await c('POST', '/products', { token: A.token, body: { name: 'Installation', salePrice: '50', type: 'service', taxRateId: tax19.id } }), 201);
});
after(() => app.close());

test('facture avec uniquement un service : pas de BL possible, message explicite', async () => {
  const i = await mkInv([L(svc, 1)]);
  assert.equal(i.logistics.canGenerateDeliveryNote, false); assert.equal(i.logistics.reason, MSG);
  const r = await c('POST', `/invoices/${i.id}/delivery-note`, { token: A.token, body: {} });
  assert.equal(r.status, 409); assert.equal(code(r), 'DELIVERY_NOT_ALLOWED');
});

test('facture mixte : le BL ne reprend que le produit', async () => {
  const i = await mkInv([L(prod, 2), L(svc, 1)]);
  assert.equal(i.logistics.canGenerateDeliveryNote, true);
  const r = ok(await c('POST', `/invoices/${i.id}/delivery-note`, { token: A.token, body: {} }), 201);
  const bl = ok(await c('GET', `/delivery-notes/${r.deliveryNoteId}`, { token: A.token }));
  assert.equal(bl.lines.length, 1); assert.match(bl.lines[0].description, /Clavier/);
});

test('commande avec uniquement un service : pas de BL, avancement « sans livraison », création refusée', async () => {
  const o = await mkOrder([L(svc, 2)]);
  assert.equal(o.deliveryStatus, 'notApplicable'); assert.equal(o.deliveryNoteInfo, MSG);
  assert.equal(o.lines[0].isService, true); assert.equal(o.lines[0].deliverableQuantity, '0');
  const r = await c('POST', '/delivery-notes', { token: A.token, body: blBody(o, [{ orderLineId: o.lines[0].id, quantity: 1 }]) });
  assert.equal(r.status, 422); assert.equal(code(r), 'SERVICE_NOT_DELIVERABLE'); assert.match(r.body.error.message, /services ne nécessitent pas/);
  const list = ok(await c('GET', '/orders', { token: A.token })).find((x) => x.id === o.id);
  assert.equal(list.deliveryStatus, 'notApplicable');
});

test('commande mixte : BL produit seul, service refusé (création et modification), commande « livrée » sans le service', async () => {
  const o = await mkOrder([L(prod, 3), L(svc, 1)]);
  assert.equal(o.deliveryNoteInfo, null);
  const [lp, ls] = [o.lines.find((l) => !l.isService), o.lines.find((l) => l.isService)];
  const bad = await c('POST', '/delivery-notes', { token: A.token, body: blBody(o, [{ orderLineId: lp.id, quantity: 3 }, { orderLineId: ls.id, quantity: 1 }]) });
  assert.equal(code(bad), 'SERVICE_NOT_DELIVERABLE');
  const bl = ok(await c('POST', '/delivery-notes', { token: A.token, body: blBody(o, [{ orderLineId: lp.id, quantity: 1 }]) }), 201);
  const put = await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, lines: [{ orderLineId: lp.id, quantity: 3 }, { orderLineId: ls.id, quantity: 1 }] } });
  assert.equal(code(put), 'SERVICE_NOT_DELIVERABLE');
  ok(await c('PUT', `/delivery-notes/${bl.id}`, { token: A.token, body: { deliveryDate: today, lines: [{ orderLineId: lp.id, quantity: 3 }] } }));
  ok(await c('POST', `/delivery-notes/${bl.id}/validate`, { token: A.token }));
  const after = ok(await c('GET', `/orders/${o.id}`, { token: A.token }));
  assert.equal(after.deliveryStatus, 'complete', 'les services ne comptent pas dans l\'avancement');
});

test('aucune alerte de stock pour un service, même sans stock', async () => {
  const sc = ok(await c('POST', '/invoices/stock-check', { token: A.token, body: { lines: [{ productId: svc.id, quantity: 999 }] } }));
  assert.equal(sc.hasShortage, false);
  const lv = ok(await c('GET', `/stock/levels?q=Installation`, { token: A.token }));
  assert.equal(lv.filter((x) => x.productId === svc.id).length, 0);
});
