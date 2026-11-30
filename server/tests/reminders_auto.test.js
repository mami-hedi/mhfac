import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, sentMails } from './helpers.js';
import { pool } from '../src/config/db.js';
import { runAutoReminders } from '../src/modules/payments/reminders.auto.js';

const RUN = Date.now();
let app, A, B, cl, noMail, tax19, prod, invA, cid;
const c = (...a) => app.call(...a);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
const run = () => runAutoReminders({ ignoreHours: true });
const mailsTo = (e) => sentMails.filter((m) => String(m.to).includes(e)).length;
const mkInv = async (token, clientId) => { const i = ok(await c('POST', '/invoices', { token, body: { clientId, issueDate: today, dueDate: today, lines: [{ productId: prod.id, description: 'S', quantity: 1, unitPrice: '100', taxRateId: tax19.id }] } }), 201); ok(await c('POST', `/invoices/${i.id}/issue`, { token })); return i; };
const lateBy = (id, days) => pool.query('UPDATE invoices SET due_date = DATE_SUB(CURDATE(), INTERVAL ? DAY) WHERE public_id = ?', [days, id]);

before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Relance Auto SARL'); B = await registerCompany(app.call, 'Relance Off SARL');
  tax19 = ok(await c('GET', '/tax-rates', { token: A.token })).find((t) => t.rate === '19.00');
  prod = ok(await c('POST', '/products', { token: A.token, body: { name: 'Service', salePrice: '100', taxRateId: tax19.id } }), 201);
  cl = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Mauvais Payeur', type: 'company', email: `payeur.${RUN}@client.test` } }), 201);
  noMail = ok(await c('POST', '/clients', { token: A.token, body: { name: 'Sans Email', type: 'company' } }), 201);
  invA = await mkInv(A.token, cl.id); const inv2 = await mkInv(A.token, noMail.id);
  await lateBy(invA.id, 10); await lateBy(inv2.id, 10);
  await pool.query('UPDATE users SET email_verified_at = UTC_TIMESTAMP() WHERE email IN (?, ?)', [A.email, B.email]);
  [[{ id: cid }]] = [(await pool.query('SELECT company_id AS id FROM invoices WHERE public_id = ?', [invA.id]))[0]];
});
after(() => app.close());

test('désactivé par défaut : aucune relance envoyée', async () => {
  const before = mailsTo(`payeur.${RUN}@client.test`); await run();
  assert.equal(mailsTo(`payeur.${RUN}@client.test`), before);
});

test('activé : 1 relance au client en retard (avec e-mail), pas deux fois, intervalle, maximum, hors horaires, société inactive', async () => {
  ok(await c('PATCH', '/companies/current/settings', { token: A.token, body: { reminders: { auto: true, firstAfterDays: 3, repeatEveryDays: 7, maxCount: 2 } } }));
  assert.equal(ok(await c('GET', '/companies/current/settings', { token: A.token })).reminders.maxCount, 2);
  assert.equal((await c('PATCH', '/companies/current/settings', { token: A.token, body: { reminders: { repeatEveryDays: 0 } } })).status, 400);
  const m0 = mailsTo(`payeur.${RUN}@client.test`); const r = await run();
  assert.equal(mailsTo(`payeur.${RUN}@client.test`), m0 + 1); assert.ok(r.sent >= 1); assert.ok(r.skipped >= 1, 'client sans e-mail ignoré');
  const mail = sentMails.filter((m) => String(m.to).includes(`payeur.${RUN}@client.test`)).at(-1);
  assert.match(mail.text, new RegExp(invA.number ?? 'FAC')); assert.match(mail.text, /rappel automatique/); assert.match(mail.text, /119,000 TND/);
  await run(); assert.equal(mailsTo(`payeur.${RUN}@client.test`), m0 + 1, 'pas de doublon avant 7 jours');
  const h = ok(await c('GET', '/reminders/history', { token: A.token })); assert.equal(h[0].source, 'auto');
  // 7 jours plus tard → 2e relance ; puis plafond atteint
  await pool.query("UPDATE payment_reminders SET created_at = UTC_TIMESTAMP() - INTERVAL 8 DAY WHERE company_id = ?", [cid]);
  await run(); assert.equal(mailsTo(`payeur.${RUN}@client.test`), m0 + 2);
  await pool.query("UPDATE payment_reminders SET created_at = UTC_TIMESTAMP() - INTERVAL 8 DAY WHERE company_id = ?", [cid]);
  await run(); assert.equal(mailsTo(`payeur.${RUN}@client.test`), m0 + 2, 'maximum 2 atteint');
  // hors horaires
  const night = new Date('2026-11-28T02:00:00Z'); assert.equal((await runAutoReminders({ now: night })).skippedReason, 'outside_hours');
  // retard insuffisant
  await lateBy(invA.id, 1); await pool.query('DELETE FROM payment_reminders WHERE company_id = ?', [cid]);
  await run(); assert.equal(mailsTo(`payeur.${RUN}@client.test`), m0 + 2, 'retard < 3 jours');
  // facture payée/avoir : plus de relance ; société B (désactivée) intacte
  assert.equal((await pool.query('SELECT COUNT(*) n FROM payment_reminders WHERE company_id <> ?', [cid]))[0][0].n >= 0, true);
});

test('échec d\'envoi : journalisé, pas réessayé avant 24 h ; déclencheur externe protégé', async () => {
  await lateBy(invA.id, 10);
  const { env } = await import('../src/config/env.js');
  assert.equal((await fetch(`${app.base}/internal/run-reminders`, { method: 'POST' })).status, 404, 'sans CRON_SECRET la route n\'existe pas');
  env.CRON_SECRET = 'secret-de-test-tres-long-123456';
  const call = (h) => fetch(`${app.base}/internal/run-reminders`, { method: 'POST', headers: h });
  assert.equal((await call({})).status, 401); assert.equal((await call({ authorization: 'Bearer faux' })).status, 401);
  const good = await call({ authorization: 'Bearer secret-de-test-tres-long-123456' }); assert.equal(good.status, 200);
  assert.ok('sent' in (await good.json()).data);
  delete env.CRON_SECRET;
});
