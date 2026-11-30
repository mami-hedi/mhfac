import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany } from './helpers.js';
import { pool } from '../src/config/db.js';

let app, A, B, client, prod, tax19, inv;
const c = (...a) => app.call(...a);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const pub = (url) => fetch(url);

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Partage SARL'); B = await registerCompany(app.call, 'Voisin SARL');
  client = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Lien', type: 'company' } }), 201);
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Service', salePrice: '100', taxRateId: tax19.id } }), 201);
  inv = ok(await c('POST', '/invoices', { token: A.token, body: { clientId: client.id, issueDate: today, dueDate: today, lines: [{ productId: prod.id, description: 'Service', quantity: 1, unitPrice: '100', taxRateId: tax19.id }] } }), 201);
});
after(() => app.close());

test('lien public : brouillon refusé, facture émise → PDF sans connexion, expiration, révocation, isolation', async () => {
  assert.equal((await c('POST', `/invoices/${inv.id}/share-link`, { token: A.token, body: {} })).status, 409, 'brouillon non partageable');
  ok(await c('POST', `/invoices/${inv.id}/issue`, { token: A.token }));
  assert.equal((await c('POST', `/invoices/${inv.id}/share-link`, { token: B.token, body: {} })).status, 404, 'autre entreprise');
  assert.equal((await c('POST', `/invoices/${inv.id}/share-link`, { body: {} })).status, 401);
  const l = ok(await c('POST', `/invoices/${inv.id}/share-link`, { token: A.token, body: { days: 3 } }), 201);
  assert.match(l.url, /\/api\/v1\/public\/documents\/[A-Za-z0-9_-]{43}$/);
  const r = await pub(l.url);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.match(r.headers.get('content-disposition'), /inline; filename="FAC-/);
  assert.equal(r.headers.get('cache-control'), 'private, no-store');
  assert.equal((await r.arrayBuffer()).byteLength > 1000, true);
  // jeton jamais stocké en clair
  const tok = l.url.split('/').pop();
  const [rows] = await pool.query('SELECT token_hash, access_count FROM document_share_links WHERE doc_public_id = ?', [inv.id]);
  assert.equal(rows.length, 1); assert.notEqual(rows[0].token_hash, tok); assert.equal(rows[0].token_hash.length, 64); assert.equal(rows[0].access_count, 1);
  // jetons invalides
  assert.equal((await pub(l.url.replace(/.$/, (ch) => (ch === 'A' ? 'B' : 'A')))).status, 404);
  assert.equal((await pub(l.url.replace(tok, 'court'))).status, 404);
  assert.equal((await pub(l.url.replace(tok, 'x'.repeat(43)))).status, 404);
  // historique visible par l'entreprise seulement
  const h = ok(await c('GET', `/invoices/${inv.id}/share-links`, { token: A.token }));
  assert.equal(h.length, 1); assert.equal(h[0].accessCount, 1); assert.equal(h[0].revokedAt, null);
  assert.equal((await c('GET', `/invoices/${inv.id}/share-links`, { token: B.token })).status, 404);
  // expiration
  await pool.query("UPDATE document_share_links SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE");
  assert.equal((await pub(l.url)).status, 404, 'expiré');
  // nouveau lien puis révocation
  const l2 = ok(await c('POST', `/invoices/${inv.id}/share-link`, { token: A.token, body: {} }), 201);
  assert.equal((await pub(l2.url)).status, 200);
  assert.equal((await c('DELETE', `/invoices/${inv.id}/share-links`, { token: B.token })).status, 404);
  assert.equal(ok(await c('DELETE', `/invoices/${inv.id}/share-links`, { token: A.token })).revoked, 1);
  assert.equal((await pub(l2.url)).status, 404, 'révoqué');
  // durée hors limites
  assert.equal((await c('POST', `/invoices/${inv.id}/share-link`, { token: A.token, body: { days: 31 } })).status, 400);
  // journal d'audit
  const [[au]] = await pool.query("SELECT COUNT(*) n FROM audit_logs WHERE action = 'invoice.share_link'");
  assert.ok(au.n >= 2);
});

