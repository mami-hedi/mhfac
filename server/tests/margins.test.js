import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember } from './helpers.js';

let app, A, B, acc, sales, tax19, prod, svc, cli, wh;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const Q = `from=${today.slice(0, 4)}-01-01&to=${today}`;
const issue = async (body) => { const d = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: cli.id, issueDate: today, dueDate: today, ...body } }), 201); return ok(await c('POST', `/invoices/${d.id}/issue`, { token: A.token })); };
const L = (p, q, price, extra = {}) => ({ productId: p.id, description: p.name, quantity: q, unitPrice: price, taxRateId: tax19.id, ...extra });
const summary = async (who = A) => ok(await c('GET', `/margins/summary?${Q}`, { token: who.token }));

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Marges A'); B = await registerCompany(app.call, 'Marges B');
  acc = await addMember(app.call, A, 'accountant'); sales = await addMember(app.call, A, 'sales');
  cli = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Marge' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Écran', salePrice: '100', taxRateId: tax19.id, trackStock: true } }), 201);
  svc = ok(await c('POST', '/products', { token: A.token, body: { name: 'Installation', salePrice: '50', type: 'service', taxRateId: tax19.id } }), 201);
  wh = ok(await c('GET', '/stock/warehouses', { token: A.token }))[0];
  const e = ok(await c('POST', '/stock/entries', { token: A.token, body: { warehouseId: wh.id, date: today, lines: [{ productId: prod.id, quantity: 10, unitCost: '60.000' }] } }), 201);
  ok(await c('POST', `/stock/entries/${e.id}/validate`, { token: A.token }));
});
after(() => app.close());

test('marge : coût réel du stock, remise de ligne, service sans coût (jamais inventé), taux de marge', async () => {
  // 2 × 100 avec 10 % de remise = 180 HT ; coût 2 × 60 = 120 → marge 60 (33,33 %)
  const inv = await issue({ stockExit: true, lines: [L(prod, 2, '100', { discountPct: 10 }), L(svc, 1, '50')] });
  const s = await summary();
  assert.equal(s.revenue, '230.000'); assert.equal(s.revenueWithCost, '180.000'); assert.equal(s.revenueWithoutCost, '50.000', 'le service n\'a pas de coût connu');
  assert.equal(s.cost, '120.000'); assert.equal(s.grossMargin, '60.000'); assert.equal(s.marginPct, '33.33'); assert.equal(s.estimatedCost, '0.000');
  assert.match(s.coveragePct, /^78\.26$/);
  const d = ok(await c('GET', `/margins/invoices/${inv.id}`, { token: A.token }));
  assert.equal(d.lines[0].costBasis, 'stock'); assert.equal(d.lines[0].grossMargin, '60.000'); assert.equal(d.lines[1].costBasis, 'none'); assert.equal(d.lines[1].grossMargin, null);
});

test('marge : remise globale répartie, avoir déduit du chiffre d\'affaires, estimation signalée', async () => {
  const inv = await issue({ globalDiscountPct: 10, lines: [L(prod, 1, '100')] }); // aucune sortie de stock → estimé au CMUP actuel (60)
  const d = ok(await c('GET', `/margins/invoices/${inv.id}`, { token: A.token }));
  assert.equal(d.lines[0].revenue, '90.000'); assert.equal(d.lines[0].costBasis, 'estimated'); assert.equal(d.lines[0].cost, '60.000'); assert.equal(d.lines[0].grossMargin, '30.000');
  const before = await summary();
  ok(await c('POST', '/credit-notes', { token: A.token, body: { invoiceId: inv.id, reason: 'Geste commercial', lines: [{ invoiceLineId: inv.lines[0].id, quantity: 1 }] } }), 201)
    && null;
  const cn = ok(await c('GET', '/credit-notes?limit=1', { token: A.token }))[0];
  ok(await c('POST', `/credit-notes/${cn.id}/issue`, { token: A.token }));
  const after = await summary();
  assert.equal(Number(before.revenue) - Number(after.revenue), 90, 'l\'avoir diminue les ventes nettes');
  assert.ok(Number(after.estimatedCost) > 0, 'part estimée visible');
});

test('marge : par article, classement, période comparée, export, brouillons exclus', async () => {
  await c('POST', '/invoices', { token: A.token, body: { clientId: cli.id, issueDate: today, dueDate: today, lines: [L(prod, 5, '100')] } }); // brouillon
  const p = ok(await c('GET', `/margins/products?${Q}`, { token: A.token }));
  assert.equal(p[0].name, 'Écran'); assert.equal(p.find((x) => x.name === 'Installation').grossMargin, '0.000');
  assert.equal(p.find((x) => x.name === 'Écran').grossMargin, '0.000', '60 + 30 − avoir 90 (marchandise non restituée, coût conservé)');
  const s = ok(await c('GET', `/margins/summary?from=${today}&to=${today}&compareFrom=2000-01-01&compareTo=2000-01-31`, { token: A.token }));
  assert.equal(s.comparison.revenue, '0.000'); assert.equal(s.comparison.change.revenue, s.revenue); assert.ok(s.monthly.length >= 1);
  const lst = ok(await c('GET', `/margins/invoices?${Q}`, { token: A.token })); assert.ok(lst.length >= 3);
  assert.ok((await c('GET', `/margins/export.csv?${Q}&view=products`, { token: A.token })).raw.includes('Écran'));
  assert.equal((await c('GET', `/margins/summary?from=${today}&to=2000-01-01`, { token: A.token })).status, 422);
});

test('marge : droits (comptable oui, commercial non), isolation entre entreprises', async () => {
  assert.equal((await c('GET', `/margins/summary?${Q}`, { token: acc.token })).status, 200);
  assert.equal((await c('GET', `/margins/summary?${Q}`, { token: sales.token })).status, 403);
  assert.equal((await c('GET', `/margins/summary?${Q}`)).status, 401);
  const b = await summary(B); assert.equal(b.revenue, '0.000'); assert.equal(b.grossMargin, '0.000');
  const lst = ok(await c('GET', `/margins/invoices?${Q}`, { token: A.token }));
  assert.equal((await c('GET', `/margins/invoices/${lst[0].id}`, { token: B.token })).status, 404);
});
