import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';

let app, A, B, client, supplier, tax19, prod, wh, account;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const L = (price, extra = {}) => ({ description: 'Prestation', quantity: '1', unitPrice: price, taxRateId: tax19.id, ...extra });
const sum = (rows, k) => (rows.reduce((s, r) => s + Math.round(Number(r[k]) * 1000), 0) / 1000).toFixed(3);
const issue = async (body) => { const d = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, ...body } }), 201); return ok(await c('POST', `/invoices/${d.id}/issue`, { token: A.token })); };

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Cohérence A'); B = await registerCompany(app.call, 'Cohérence B');
  client = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Cohérence' } }), 201);
  supplier = ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur Cohérence' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Article Cohérence', salePrice: '500', taxRateId: tax19.id, trackStock: true } }), 201);
  wh = ok(await c('GET', '/stock/warehouses', { token: A.token }))[0];
  account = ok(await c('POST', '/treasury/accounts', { token: A.token, body: { code: 'CAI', name: 'Caisse', type: 'cash', openingBalance: '250' } }), 201);
});
after(() => app.close());

// Photographie des chiffres affichés par chaque module (tableau de bord, rapports, soldes, trésorerie, stock)
async function snapshot() {
  const dash = ok(await c('GET', '/dashboard/summary', { token: A.token })).kpis;
  const rep = async (k) => ok(await c('GET', `/reports/${k}`, { token: A.token }));
  const [sales, revenue, unpaid, receivables, payables, collections] = await Promise.all(['sales', 'revenue', 'unpaid', 'receivables', 'payables', 'collections'].map(rep));
  const cb = ok(await c('GET', '/client-balances?limit=100', { token: A.token })); const sb = ok(await c('GET', '/supplier-balances?limit=100', { token: A.token }));
  const accs = ok(await c('GET', '/treasury/accounts', { token: A.token }));
  const lv = (await c('GET', '/stock/levels?limit=100', { token: A.token })).body;
  return { dash, sales, revenue, unpaid, receivables, payables, collections, cb, sb, accs, lv };
}

test('scénario 8 : tableau de bord, rapports, soldes, trésorerie et stock affichent les mêmes chiffres, y compris après une annulation', async () => {
  const entry = ok(await c('POST', '/stock/entries', { token: A.token, body: { warehouseId: wh.id, date: today, lines: [{ productId: prod.id, quantity: 10, unitCost: '40' }] } }), 201);
  ok(await c('POST', `/stock/entries/${entry.id}/validate`, { token: A.token }));
  const i1 = await issue({ stockExit: true, warehouseId: wh.id, lines: [{ productId: prod.id, description: 'Article', quantity: 2, unitPrice: '500', taxRateId: tax19.id }] }); // 1000 HT, sort 2 articles
  const i2 = await issue({ lines: [L('500')] }); // 500 HT
  await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, lines: [L('9999')] } }); // brouillon : nulle part
  ok(await c('POST', '/payments', { token: A.token, body: { clientId: client.id, date: today, method: 'cash', accountId: account.id, allocations: [{ invoiceId: i1.id, amount: '400' }] } }), 201);
  const full2 = ok(await c('GET', `/invoices/${i2.id}`, { token: A.token }));
  const cn = ok(await c('POST', '/credit-notes', { token: A.token, body: { invoiceId: i2.id, reason: 'Remise commerciale', lines: [{ invoiceLineId: full2.lines[0].id, quantity: '0.5' }] } }), 201); // -250 HT, -297.500 TTC
  ok(await c('POST', `/credit-notes/${cn.id}/issue`, { token: A.token }));
  const pi = ok(await c('POST', '/purchase-invoices', { token: A.token, body: { supplierId: supplier.id, issueDate: today, supplierRef: 'COH-1', lines: [L('300', { description: 'Achat' })] } }), 201);
  ok(await c('POST', `/purchase-invoices/${pi.id}/record`, { token: A.token }));
  ok(await c('POST', '/supplier-payments', { token: A.token, body: { supplierId: supplier.id, date: today, method: 'cash', accountId: account.id, allocations: [{ invoiceId: pi.id, amount: '100' }] } }), 201);

  const check = (s, { revenue, unpaid, supplierDue, collected, cash, stockValue }) => {
    assert.equal(s.dash.revenue.value, revenue, 'CA du tableau de bord');
    assert.equal(s.sales.totals.ht, revenue, 'rapport des ventes'); assert.equal(s.revenue.totals.ht, revenue, 'rapport CA par période');
    assert.equal(s.dash.unpaid.value, unpaid, 'impayés du tableau de bord');
    assert.equal(sum(s.unpaid.rows, 'balance'), unpaid, 'rapport des impayés'); assert.equal(s.receivables.totals.total, unpaid, 'rapport des créances');
    assert.equal(sum(s.cb, 'total'), unpaid, 'soldes clients');
    assert.equal(s.dash.supplier_balances.value, supplierDue, 'dettes du tableau de bord'); assert.equal(s.payables.totals.total, supplierDue, 'rapport des dettes');
    assert.equal(sum(s.sb, 'total'), supplierDue, 'soldes fournisseurs');
    assert.equal(s.dash.collected.value, collected, 'encaissé du tableau de bord'); assert.equal(s.collections.totals.amount, collected, 'rapport des encaissements');
    assert.equal(s.dash.treasury.value, cash, 'trésorerie du tableau de bord'); assert.equal(sum(s.accs, 'balance'), cash, 'comptes de trésorerie');
    assert.equal(Number(s.lv.meta.totalValue).toFixed(3), stockValue, 'valorisation du stock');
  };
  // Avant : 1000 + 500 − 250 = 1250 HT ; impayé = (1190 − 400) + (595 − 297,5) ; dette = 357 − 100 ; caisse = 250 + 400 − 100 ; stock = 8 × 40
  check(await snapshot(), { revenue: '1250.000', unpaid: '1087.500', supplierDue: '257.000', collected: '400.000', cash: '550.000', stockValue: '320.000' });

  // Une facture émise puis annulée disparaît PARTOUT en même temps
  const i4 = await issue({ lines: [L('200')] });
  const withI4 = await snapshot();
  assert.equal(withI4.dash.revenue.value, '1450.000'); assert.equal(withI4.sales.totals.ht, '1450.000'); assert.equal(sum(withI4.cb, 'total'), '1325.500');
  ok(await c('POST', `/invoices/${i4.id}/cancel`, { token: A.token, body: { reason: 'Erreur de saisie : doublon' } }));
  check(await snapshot(), { revenue: '1250.000', unpaid: '1087.500', supplierDue: '257.000', collected: '400.000', cash: '550.000', stockValue: '320.000' });
});

test('scénario 8 : isolation — les chiffres d\'une entreprise ne contiennent rien d\'une autre', async () => {
  const d = ok(await c('GET', '/dashboard/summary', { token: B.token })).kpis;
  assert.equal(d.revenue.value, '0.000'); assert.equal(d.unpaid.value, '0.000');
  assert.equal(ok(await c('GET', '/reports/sales', { token: B.token })).rows.length, 0);
  assert.equal(ok(await c('GET', '/client-balances', { token: B.token })).length, 0);
});

test('scénario 9 : traçabilité complète d\'une facture (création, modification, émission, paiement, avoir, annulation)', async () => {
  const d = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, notes: 'Première version', lines: [L('800')] } }), 201);
  ok(await c('PUT', `/invoices/${d.id}`, { token: A.token, body: { clientId: client.id, issueDate: today, notes: 'Version corrigée', lines: [L('900')] } }));
  const inv = ok(await c('POST', `/invoices/${d.id}/issue`, { token: A.token }));
  ok(await c('POST', '/payments', { token: A.token, body: { clientId: client.id, date: today, method: 'cash', allocations: [{ invoiceId: inv.id, amount: '100' }] } }), 201);
  // facture émise : aucune modification silencieuse possible
  assert.equal((await c('PUT', `/invoices/${d.id}`, { token: A.token, body: { clientId: client.id, issueDate: today, notes: 'Modif interdite', lines: [L('1')] } })).status, 409);
  assert.equal(ok(await c('GET', `/invoices/${d.id}`, { token: A.token })).totalHt, '900.000');
  const h = ok(await c('GET', `/invoices/${d.id}/history`, { token: A.token }));
  const actions = h.map((e) => e.action).reverse(); // l'historique est renvoyé du plus récent au plus ancien
  for (const a of ['invoice.create', 'invoice.update', 'invoice.issue', 'invoice.payment']) assert.ok(actions.includes(a), `${a} tracée`);
  assert.ok(actions.indexOf('invoice.create') < actions.indexOf('invoice.update') && actions.indexOf('invoice.update') < actions.indexOf('invoice.issue'), 'ordre chronologique');
  assert.ok(h.every((e) => e.by && e.at), 'chaque entrée porte son auteur et sa date');
  const n = h.length;
  // annulation d'une autre facture : motif conservé
  const x = await issue({ lines: [L('50')] });
  ok(await c('POST', `/invoices/${x.id}/cancel`, { token: A.token, body: { reason: 'Facture émise par erreur' } }));
  const hx = ok(await c('GET', `/invoices/${x.id}/history`, { token: A.token }));
  const cancel = hx.find((e) => e.action === 'invoice.cancel'); assert.ok(cancel, 'annulation tracée'); assert.match(JSON.stringify(cancel), /Facture émise par erreur/);
  assert.equal(ok(await c('GET', `/invoices/${d.id}/history`, { token: A.token })).length, n, 'la tentative refusée n\'a rien écrit');
  // le journal central voit les mêmes actions, sans écriture possible
  const log = ok(await c('GET', '/audit-logs?module=invoices&limit=100', { token: A.token })).map((e) => e.action);
  for (const a of ['invoice.create', 'invoice.update', 'invoice.issue', 'invoice.cancel']) assert.ok(log.includes(a), `${a} dans le journal`);
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.ok([404, 405].includes((await c(m, '/audit-logs', { token: A.token, body: {} })).status), `${m} /audit-logs refusé`);
  // isolation
  assert.equal((await c('GET', `/invoices/${d.id}/history`, { token: B.token })).status, 404);
});

test('scénario 9 : bon de livraison, retour et commande — validations et annulations tracées', async () => {
  const o = ok(await c('POST', '/orders', { token: A.token, body: { clientId: client.id, issueDate: today, lines: [{ productId: prod.id, description: 'Article', quantity: 1, unitPrice: '500', taxRateId: tax19.id }] } }), 201);
  const co = ok(await c('POST', `/orders/${o.id}/confirm`, { token: A.token }));
  const bl = ok(await c('POST', '/delivery-notes', { token: A.token, body: { orderId: co.id, warehouseId: wh.id, deliveryDate: today, lines: [{ orderLineId: co.lines[0].id, quantity: 1 }] } }), 201);
  ok(await c('POST', `/delivery-notes/${bl.id}/validate`, { token: A.token }));
  ok(await c('POST', `/delivery-notes/${bl.id}/cancel`, { token: A.token, body: { reason: 'Client absent, retour en dépôt' } }));
  const hb = ok(await c('GET', `/delivery-notes/${bl.id}/history`, { token: A.token })).map((e) => e.action);
  for (const a of ['delivery.create', 'delivery.validate', 'delivery.cancel']) assert.ok(hb.includes(a), `${a} tracée`);
  const ho = ok(await c('GET', `/orders/${o.id}/history`, { token: A.token })).map((e) => e.action);
  assert.ok(ho.includes('sales_order.create') && ho.includes('sales_order.confirm'), 'commande : création et confirmation tracées');
  // l'annulation du bon a remis le stock : 8 après la facture, 7 après validation, 8 après annulation
  const lv = (await c('GET', '/stock/levels?limit=100', { token: A.token })).body.data.find((p) => p.productId === prod.id);
  assert.equal(Number(lv.quantity), 8);
});
