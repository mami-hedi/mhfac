// Retenue à la source oubliée APRÈS un règlement complet : le règlement est ramené au montant net (explicitement), sans trop-perçu, avec trace.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember } from './helpers.js';
import { pool } from '../src/config/db.js';

let app, A, B, reader, client, tax19, bank;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
// TTC = 1700 : 1428.571… n'est pas rond ; on prend HT 1428.571 → on calcule plutôt par un article à TVA 0 : HT 1700, TVA 0 %
let tax0;
const issued = async (price = '1700.000') => {
  const d = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, lines: [{ description: 'Prestation', quantity: 1, unitPrice: price, taxRateId: tax0.id }] } }), 201);
  return ok(await c('POST', `/invoices/${d.id}/issue`, { token: A.token }));
};
const inv = async (id, token = A.token) => ok(await c('GET', `/invoices/${id}`, { token }));
const pay = (invoiceId, amount, extra = {}) => c('POST', '/payments', { token: A.token, body: { clientId: client.id, date: today, method: 'cash', allocations: [{ invoiceId, amount }], ...extra } });
const rs = (invoiceId, body = {}, token = A.token) => c('POST', '/payments/withholding', { token, body: { invoiceId, rate: '1.5', date: today, ...body } });
const bal = async () => ok(await c('GET', `/treasury/accounts/${bank.id}`, { token: A.token })).balance;

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'RS soldée A'); B = await registerCompany(app.call, 'RS soldée B'); reader = await addMember(app.call, A, 'read_only');
  client = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Soldé', taxId: '1234567A' } }), 201);
  const rates = ok(await c('GET', '/tax-rates', { token: A.token })); tax0 = rates.find((t) => Number(t.rate) === 0) ?? rates[0]; tax19 = rates.find((t) => t.rate === '19.00');
  bank = ok(await c('POST', '/treasury/accounts', { token: A.token, body: { code: 'biat', name: 'BIAT', type: 'bank', bankName: 'BIAT', openingBalance: '0' } }), 201);
});
after(() => app.close());

test('facture 1700 soldée par 1700 : sans correction → refus clair ; l\'aperçu propose le règlement à corriger', async () => {
  const i = await issued(); assert.equal((await inv(i.id)).totalTtc, '1700.000');
  const p = ok(await pay(i.id, '1700.000', { accountId: bank.id }), 201);
  assert.equal(await bal(), '1700.000');
  const pre = ok(await rs(i.id, { dryRun: true })).preview;
  assert.equal(pre.amount, '25.500'); assert.equal(pre.excess, '25.500'); assert.equal(pre.needsCorrection, true);
  assert.equal(pre.candidates.length, 1); assert.equal(pre.candidates[0].id, p.id); assert.equal(pre.candidates[0].newAmount, '1674.500');
  const r = await rs(i.id); assert.equal(r.status, 422); assert.equal(r.body.error.code, 'WITHHOLDING_EXCEEDS_BALANCE'); assert.equal(r.body.error.details.candidates.length, 1);
  assert.equal((await inv(i.id)).paidAmount, '1700.000', 'rien n\'a été écrit');
  assert.equal(await bal(), '1700.000');
});

test('correction choisie : règlement ramené à 1674.500, retenue 25.500, solde 0, aucun trop-perçu, trésorerie et trace cohérentes, facture intacte', async () => {
  const i = await issued(); const before = await inv(i.id);
  const p = ok(await pay(i.id, '1700.000', { accountId: bank.id }), 201); const bal0 = await bal();
  const pre = ok(await rs(i.id, { dryRun: true, correctPaymentId: p.id })).preview;
  assert.equal(pre.needsCorrection, false); assert.equal(pre.balanceAfter, '0.000'); assert.equal(pre.correction.oldAmount, '1700.000'); assert.equal(pre.correction.newAmount, '1674.500');
  const w = ok(await rs(i.id, { correctPaymentId: p.id, certificateNumber: 'ATT-1' }), 201);
  assert.equal(w.amount, '25.500');
  const after = await inv(i.id);
  assert.equal(after.paidAmount, '1700.000', 'règlement net 1674.500 + retenue 25.500 = TTC, jamais plus');
  assert.equal(after.balance, '0.000'); assert.equal(after.totalTtc, before.totalTtc); assert.equal(after.netPayable, before.netPayable); assert.equal(after.withholdingAmount, before.withholdingAmount, 'facture non modifiée');
  assert.equal(after.addedWithholding.amount, '25.500');
  const pm = after.payments.find((x) => x.id === p.id); assert.equal(pm.amount, '1674.500'); assert.equal(pm.status ?? 'recorded', 'recorded');
  assert.equal(await bal(), (Number(bal0) - 25.5).toFixed(3), 'l\'écriture de trésorerie suit le montant net (pas de faux encaissement)');
  const [[corr]] = await pool.query('SELECT old_amount, new_amount, reason, created_by FROM payment_corrections WHERE payment_id = (SELECT id FROM payments WHERE public_id = ?)', [p.id]);
  assert.equal(corr.old_amount, '1700.000'); assert.equal(corr.new_amount, '1674.500'); assert.match(corr.reason, /Retenue à la source 1\.50 % oubliée/); assert.ok(corr.created_by);
  const h = ok(await c('GET', `/payments/${p.id}/history`, { token: A.token })); assert.ok(h.some((e) => /correct/.test(e.action)), 'trace dans l\'historique du règlement');
  const again = await rs(i.id, { correctPaymentId: p.id }); assert.equal(again.status, 409, 'une seule retenue active');
  // total réglé ≤ TTC : rien de plus à payer
  const over = await pay(i.id, '1.000'); assert.equal(over.status, 422);
});

test('facture partiellement payée : si la retenue tient dans le reste à payer, aucune correction n\'est demandée', async () => {
  const i = await issued(); ok(await pay(i.id, '1000.000'), 201);
  const pre = ok(await rs(i.id, { dryRun: true })).preview; assert.equal(pre.needsCorrection, false); assert.equal(pre.balanceAfter, '674.500');
  ok(await rs(i.id), 201); assert.equal((await inv(i.id)).balance, '674.500');
});

test('partiellement payée mais retenue plus grande que le reste : correction ciblée de la part excédentaire', async () => {
  const i = await issued(); const p = ok(await pay(i.id, '1690.000'), 201); // reste 10 ; retenue 25.5 → excédent 15.5
  const pre = ok(await rs(i.id, { dryRun: true })).preview; assert.equal(pre.excess, '15.500'); assert.equal(pre.needsCorrection, true);
  ok(await rs(i.id, { correctPaymentId: p.id }), 201);
  const a = await inv(i.id); assert.equal(a.balance, '0.000'); assert.equal(a.payments.find((x) => x.id === p.id).amount, '1674.500');
});

test('garde-fous : règlement d\'une autre facture/entreprise, règlement annulé, règlement rapproché, droits, retenue annulée', async () => {
  const i = await issued(); const other = await issued('500.000');
  const p = ok(await pay(i.id, '1700.000', { accountId: bank.id }), 201); const po = ok(await pay(other.id, '500.000'), 201);
  assert.equal((await rs(i.id, { correctPaymentId: po.id })).status, 422, 'règlement d\'une autre facture');
  assert.equal((await rs(i.id, { correctPaymentId: '3f2b8c1e-1111-4222-8333-444455556666' })).status, 422, 'inconnu');
  assert.equal((await rs(i.id, { correctPaymentId: p.id }, B.token)).status, 404, 'autre entreprise');
  assert.equal((await rs(i.id, { correctPaymentId: p.id }, reader.token)).status, 403, 'lecture seule');
  // écriture rapprochée → refus, rien n'est modifié
  await pool.query("UPDATE treasury_transactions SET reconciled = 1 WHERE source_id = ?", [p.id]);
  const r = await rs(i.id, { correctPaymentId: p.id }); assert.equal(r.status, 409); assert.equal(r.body.error.code, 'RECONCILED');
  assert.equal((await inv(i.id)).paidAmount, '1700.000'); assert.equal((await inv(i.id)).addedWithholding, null);
  await pool.query("UPDATE treasury_transactions SET reconciled = 0 WHERE source_id = ?", [p.id]);
  // règlement annulé → la facture est de nouveau ouverte : la retenue passe normalement, sans toucher au règlement annulé
  ok(await c('POST', `/payments/${p.id}/cancel`, { token: A.token, body: { reason: 'Erreur de saisie' } }));
  ok(await rs(i.id, { correctPaymentId: p.id }), 201); assert.equal((await inv(i.id)).balance, '1674.500');
  assert.equal((await pool.query('SELECT COUNT(*) n FROM payment_corrections WHERE payment_id = (SELECT id FROM payments WHERE public_id = ?)', [p.id]))[0][0].n, 0);
  // annulation d'une retenue corrigée : le solde réapparaît (25.500), jamais de montant négatif
  const j = await issued(); const q = ok(await pay(j.id, '1700.000'), 201); const w = ok(await rs(j.id, { correctPaymentId: q.id }), 201);
  ok(await c('POST', `/payments/${w.id}/cancel`, { token: A.token, body: { reason: 'Retenue saisie par erreur' } }));
  assert.equal((await inv(j.id)).balance, '25.500');
});

test('achats : même règle côté facture fournisseur', async () => {
  const sup = ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'Fournisseur Soldé', taxId: '1234567A', type: 'company', country: 'TN' } }), 201);
  const d = ok(await c('POST', '/purchase-invoices', { token: A.token, body: { supplierId: sup.id, issueDate: today, supplierRef: 'F-1', lines: [{ description: 'Service', quantity: 1, unitPrice: '1700.000', taxRateId: tax0.id }] } }), 201);
  ok(await c('POST', `/purchase-invoices/${d.id}/record`, { token: A.token }));
  const sp = ok(await c('POST', '/supplier-payments', { token: A.token, body: { supplierId: sup.id, date: today, method: 'cash', allocations: [{ invoiceId: d.id, amount: '1700.000' }] } }), 201);
  const pre = ok(await c('POST', '/supplier-payments/withholding', { token: A.token, body: { invoiceId: d.id, rate: '1.5', date: today, dryRun: true } })).preview;
  assert.equal(pre.needsCorrection, true); assert.equal(pre.candidates[0].id, sp.id);
  ok(await c('POST', '/supplier-payments/withholding', { token: A.token, body: { invoiceId: d.id, rate: '1.5', date: today, correctPaymentId: sp.id } }), 201);
  assert.equal(ok(await c('GET', `/purchase-invoices/${d.id}`, { token: A.token })).balance, '0.000');
});
