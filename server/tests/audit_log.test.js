import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember } from './helpers.js';

let app, A, B, admin, sales;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body; };
before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Audit A'); B = await registerCompany(app.call, 'Audit B'); admin = await addMember(app.call, A, 'admin'); sales = await addMember(app.call, A, 'sales'); });
after(() => app.close());

test('journal : actions tracées avec utilisateur, module, enregistrement et anciennes/nouvelles valeurs', async () => {
  const cl = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Client Audit', phone: '71111111' } }), 201).data;
  ok(await c('PATCH', `/clients/${cl.id}`, { token: A.token, body: { phone: '72222222' } }));
  const r = ok(await c('GET', '/audit-logs?module=clients', { token: A.token }));
  const upd = r.data.find((x) => x.action === 'client.update');
  assert.ok(upd); assert.equal(upd.entityLabel, 'Client Audit'); assert.ok(upd.userName);
  assert.deepEqual(upd.details.changes.phone, { from: '71111111', to: '72222222' });
  assert.ok(r.data.some((x) => x.action === 'client.create'));
  const p = ok(await c('POST', '/products', { token: A.token, body: { name: 'Art audit', salePrice: '10', taxRateId: (ok(await c('GET', '/tax-rates', { token: A.token })).data.find((t) => t.rate === '19.00')).id } }), 201).data;
  ok(await c('PATCH', `/products/${p.id}`, { token: A.token, body: { salePrice: '12' } }));
  const pu = ok(await c('GET', '/audit-logs?action=product.update', { token: A.token })).data[0];
  assert.equal(Number(pu.details.changes.salePrice.to), 12);
});

test('journal : filtres utilisateur / période / module / action et export', async () => {
  const f = ok(await c('GET', '/audit-logs/filters', { token: A.token })).data;
  assert.ok(f.users.length >= 3); assert.ok(f.modules.includes('clients')); assert.ok(f.actions.includes('client.create'));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
  assert.ok(ok(await c('GET', `/audit-logs?from=${today}&to=${today}`, { token: A.token })).meta.total > 0);
  assert.equal(ok(await c('GET', '/audit-logs?from=2000-01-01&to=2000-01-02', { token: A.token })).meta.total, 0);
  assert.equal((await c('GET', '/audit-logs?from=2026-12-05&to=2026-12-01', { token: A.token })).status, 422);
  const me = f.users[0].id;
  const byUser = ok(await c('GET', `/audit-logs?userId=${me}`, { token: A.token }));
  assert.ok(byUser.data.every((x) => x.userId === me));
  const csv = await c('GET', '/audit-logs/export.csv', { token: A.token }); assert.equal(csv.status, 200); assert.ok(csv.raw.includes('client.create'));
});

test('journal : permissions, isolation, lecture seule, aucun secret', async () => {
  assert.equal((await c('GET', '/audit-logs', { token: sales.token })).status, 403);
  assert.equal((await c('GET', '/audit-logs', { token: admin.token })).status, 200);
  const b = ok(await c('GET', '/audit-logs?limit=100', { token: B.token }));
  assert.ok(b.data.every((x) => x.action !== 'client.create'), 'aucune trace de l\'entreprise A');
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.ok([404, 405].includes((await c(m, '/audit-logs/1', { token: A.token, body: {} })).status), `${m} impossible`);
  const all = JSON.stringify(ok(await c('GET', '/audit-logs?limit=100', { token: A.token })).data);
  assert.ok(!/password|totp_secret|token_hash/i.test(all));
  assert.equal((await c('GET', '/audit-logs')).status, 401);
});
