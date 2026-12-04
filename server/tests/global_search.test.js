import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember } from './helpers.js';

let app, A, B, stock, ro;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const S = (q, who = A) => c('GET', `/search?q=${encodeURIComponent(q)}`, { token: who.token });

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Recherche A'); B = await registerCompany(app.call, 'Recherche B');
  stock = await addMember(app.call, A, 'stock_manager'); ro = await addMember(app.call, A, 'read_only');
  const cl = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Zébulon Ameublement', phone: '98 123 456', taxId: '1234567/Z/A/M/000' } }), 201);
  ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'Zébulon Fournitures', phone: '71 555 666' } }), 201);
  const tax = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  ok(await c('POST', '/products', { token: A.token, body: { name: 'Chaise Zébulon', sku: 'ZEB-001', barcode: '6191234567890', salePrice: '10', taxRateId: tax.id } }), 201);
  const inv = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: cl.id, issueDate: today, dueDate: today, lines: [{ description: 'x', quantity: 1, unitPrice: '10', taxRateId: tax.id }] } }), 201);
  ok(await c('POST', `/invoices/${inv.id}/issue`, { token: A.token }));
  ok(await c('POST', '/clients', { token: B.token, body: { name: 'Zébulon Autre Société' } }), 201);
});
after(() => app.close());

test('recherche : clients (nom, téléphone, matricule), fournisseurs, articles (nom, SKU, code-barres), factures (n°, client)', async () => {
  assert.equal(ok(await S('Zébulon')).clients.length, 1);
  assert.equal(ok(await S('98123')).clients[0].name, 'Zébulon Ameublement', 'téléphone sans espaces');
  assert.equal(ok(await S('1234567/Z')).clients.length, 1, 'matricule fiscal');
  assert.equal(ok(await S('555 666')).suppliers[0].name, 'Zébulon Fournitures');
  assert.equal(ok(await S('ZEB-001')).products.length, 1);
  assert.equal(ok(await S('6191234')).products[0].sku, 'ZEB-001', 'code-barres');
  const byClient = ok(await S('Ameublement')); assert.equal(byClient.invoices.length, 1, 'facture par nom du client');
  const num = byClient.invoices[0].number; assert.equal(ok(await S(num)).invoices.length, 1, 'facture par numéro');
});

test('recherche : permissions, isolation, validation', async () => {
  const st = ok(await S('Zébulon', stock)); assert.equal(st.invoices.length, 0, 'stock_manager sans droit facture'); assert.equal(st.products.length, 1);
  const r = ok(await S('Zébulon', ro)); assert.equal(r.clients.length, 1);
  assert.equal(ok(await S('Zébulon', B)).clients[0].name, 'Zébulon Autre Société'); assert.equal(ok(await S('Zébulon', B)).clients.length, 1);
  assert.equal(ok(await S('ZEB-001', B)).products.length, 0);
  assert.equal((await S('a')).status, 400);
  assert.equal((await c('GET', '/search?q=zz')).status, 401);
  assert.equal(ok(await S('%%')).clients.length, 0, 'joker échappé');
});
