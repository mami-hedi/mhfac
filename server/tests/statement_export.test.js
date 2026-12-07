import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { startApp, registerCompany, addMember } from './helpers.js';

let app, A, B, readOnly, tax19, supp, cli;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const shift = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
const raw = async (path, token) => { const r = await fetch(`${app.base}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }); return { status: r.status, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), buf: Buffer.from(await r.arrayBuffer()) }; };

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Relevés A'); B = await registerCompany(app.call, 'Relevés B');
  readOnly = await addMember(app.call, A, 'read_only');
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  supp = ok(await c('POST', '/suppliers', { token: A.token, body: { name: 'مورد الاختبار Fournisseur' } }), 201);
  cli = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Relevé' } }), 201);
});
after(() => app.close());

test('relevé fournisseur : PDF et Excel cohérents avec le JSON, formules neutralisées', async () => {
  const d = ok(await c('POST', '/purchase-invoices', { token: A.token, body: { supplierId: supp.id, issueDate: shift(-20), dueDate: shift(10), supplierRef: '=1+1', lines: [{ description: 'Achat', quantity: '1', unitPrice: '1000', taxRateId: tax19.id }] } }), 201);
  ok(await c('POST', `/purchase-invoices/${d.id}/record`, { token: A.token }));
  ok(await c('POST', '/supplier-payments', { token: A.token, body: { supplierId: supp.id, date: today, method: 'bank_transfer', allocations: [{ invoiceId: d.id, amount: '300' }] } }), 201);
  const json = ok(await c('GET', `/supplier-balances/${supp.id}/statement`, { token: A.token }));
  assert.equal(json.closing, '890.000');
  const pdf = await raw(`/supplier-balances/${supp.id}/statement/export?format=pdf`, A.token);
  assert.equal(pdf.status, 200); assert.match(pdf.type, /application\/pdf/); assert.equal(pdf.buf.subarray(0, 5).toString(), '%PDF-'); assert.match(pdf.disp, /\.pdf"/);
  const xl = await raw(`/supplier-balances/${supp.id}/statement/export?format=xlsx`, A.token);
  assert.equal(xl.status, 200); assert.match(xl.disp, /\.xlsx"/);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(xl.buf); const ws = wb.worksheets[0];
  const rows = []; ws.eachRow((r) => rows.push(r.values.slice(1)));
  const last = rows.at(-1); assert.equal(last[1], 'Solde final'); assert.equal(last[6], 890);
  assert.ok(rows.some((r) => r[3] === "'=1+1"), 'réf. externe commençant par = neutralisée');
  assert.ok(rows.some((r) => r[1] === 'Règlement') || rows.some((r) => r[0] === 'Règlement' || r[1] === 'Règlement'));
  const csv = await raw(`/supplier-balances/${supp.id}/statement/export`, A.token); assert.equal(csv.status, 200); assert.ok(csv.buf.toString().includes('Solde initial'));
});

test('relevé client sans opération et période vide : PDF et Excel valides', async () => {
  for (const f of ['pdf', 'xlsx']) { const r = await raw(`/client-balances/${cli.id}/statement/export?format=${f}&from=${shift(-5)}&to=${shift(-1)}`, A.token); assert.equal(r.status, 200); assert.ok(r.buf.length > 500); }
});

test('relevés : droits, isolation, format invalide, plage invalide', async () => {
  assert.equal((await raw(`/supplier-balances/${supp.id}/statement/export?format=pdf`, readOnly.token)).status, 200);
  assert.equal((await raw(`/supplier-balances/${supp.id}/statement/export?format=pdf`, B.token)).status, 404);
  assert.equal((await raw(`/client-balances/${cli.id}/statement/export?format=xlsx`, B.token)).status, 404);
  assert.equal((await raw(`/supplier-balances/${supp.id}/statement/export?format=pdf`)).status, 401);
  assert.equal((await raw(`/supplier-balances/${supp.id}/statement/export?format=doc`, A.token)).status, 400);
  assert.equal((await raw(`/supplier-balances/${supp.id}/statement/export?format=pdf&from=${shift(1)}&to=${shift(-1)}`, A.token)).status, 422);
});
