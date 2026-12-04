import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, sentMails } from './helpers.js';
import { pool } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { recordError, cleanPath, cleanMessage, purgeErrorLogs, _resetAlertState } from '../src/core/errorlog.js';

let app, A, P;
const c = (...a) => app.call(...a);
before(async () => {
  app = await startApp(); A = await registerCompany(app.call, 'Journal SARL'); P = await registerCompany(app.call, 'Plateforme Journal');
  await pool.query('UPDATE users SET is_platform_admin = 1 WHERE email = ?', [P.email]); await pool.query('DELETE FROM error_logs');
});
after(async () => { delete env.ALERT_EMAIL; await app.close(); });

test('nettoyage : chemins, jetons, e-mails et valeurs SQL ne fuient pas dans le journal', () => {
  assert.equal(cleanPath('/api/v1/public/documents/AbC_123-secret?x=1'), '/api/v1/public/documents/[jeton]');
  assert.equal(cleanPath('/api/v1/invoices/3f2b8c1e-1111-4222-8333-444455556666/pdf?token=zzz'), '/api/v1/invoices/:id/pdf');
  assert.equal(cleanPath('/api/v1/clients/12345'), '/api/v1/clients/:n');
  assert.equal(cleanMessage("Duplicate entry 'jean@client.tn' for key 'uq_x'"), "Duplicate entry '?' for key '?'");
  assert.equal(cleanMessage('échec pour sami@societe.tn'), 'échec pour [e-mail]');
});

test('une erreur 5xx est journalisée (sans corps ni jeton), alerte e-mail une seule fois par heure et par type', async () => {
  env.ALERT_EMAIL = 'proprio@mh-digital-solution.test'; _resetAlertState();
  const before = sentMails.length;
  const req = { method: 'POST', originalUrl: '/api/v1/invoices/3f2b8c1e-1111-4222-8333-444455556666/issue?token=SECRET', auth: { companyId: 1, userId: 1 }, body: { password: 'ne-doit-pas-apparaitre' } };
  const err = new Error("Boom pour 'valeur-secrète' client@x.tn");
  await recordError(err, { req }); await recordError(err, { req }); await recordError(err, { req });
  await new Promise((r) => setTimeout(r, 200));
  const [rows] = await pool.query('SELECT * FROM error_logs ORDER BY id'); assert.equal(rows.length, 3);
  const r0 = rows[0]; assert.equal(r0.path, '/api/v1/invoices/:id/issue'); assert.equal(r0.status, 500); assert.ok(!JSON.stringify(r0).match(/SECRET|valeur-secrète|client@x\.tn|ne-doit-pas/));
  const alerts = sentMails.slice(before).filter((m) => String(m.to).includes('proprio@')); assert.equal(alerts.length, 1, 'une seule alerte pour 3 occurrences');
  assert.match(alerts[0].subject, /\[MHFac\] Erreur serveur/); assert.ok(!/SECRET|valeur-secrète/.test(alerts[0].text));
  await recordError(new Error('Autre problème'), { req }); await new Promise((r) => setTimeout(r, 200));
  assert.equal(sentMails.slice(before).filter((m) => String(m.to).includes('proprio@')).length, 2, 'un autre type d\'erreur alerte à nouveau');
  delete env.ALERT_EMAIL;
});

test('une panne du journal ne casse rien ; erreurs de processus enregistrées ; purge à 30 jours', async () => {
  await assert.doesNotReject(recordError(null, { req: undefined }));
  await recordError(new Error('rejet non géré'), { source: 'process' });
  const [[p]] = await pool.query("SELECT source, path FROM error_logs WHERE message = 'rejet non géré'"); assert.equal(p.source, 'process'); assert.equal(p.path, null);
  await pool.query("UPDATE error_logs SET occurred_at = UTC_TIMESTAMP() - INTERVAL 31 DAY WHERE message = 'Autre problème'");
  assert.ok((await purgeErrorLogs()) >= 1);
  assert.equal((await pool.query("SELECT COUNT(*) n FROM error_logs WHERE message = 'Autre problème'"))[0][0].n, 0);
});

test('espace plateforme : lecture groupée réservée au super admin, purge journalisée', async () => {
  assert.equal((await c('GET', '/platform/errors', { token: A.token })).status, 403, 'simple propriétaire refusé');
  assert.equal((await c('GET', '/platform/errors')).status, 401);
  const d = (await c('GET', '/platform/errors', { token: P.token })).body.data;
  assert.ok(d.last24h >= 1); assert.ok(d.groups.length >= 1); assert.ok(d.groups[0].count >= 1); assert.ok(d.recent.length >= 1);
  assert.ok(!JSON.stringify(d).includes('SECRET'));
  assert.ok((await c('DELETE', '/platform/errors', { token: P.token })).body.data.deleted >= 1);
  assert.equal((await c('GET', '/platform/errors', { token: P.token })).body.data.groups.length, 0);
  assert.equal((await c('DELETE', '/platform/errors', { token: A.token })).status, 403);
});

test('sondes : /health (base) et /health/live (sans base) ; accessibles sans connexion', async () => {
  const h = await fetch(`${app.base}/health`); assert.equal(h.status, 200); const j = (await h.json()).data; assert.equal(j.status, 'ok'); assert.equal(j.db, 'up'); assert.equal(typeof j.dbMs, 'number');
  const l = await fetch(`${app.base}/health/live`); assert.equal(l.status, 200); assert.equal((await l.json()).data.status, 'ok');
});
