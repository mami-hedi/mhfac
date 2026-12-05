import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, addMember, lastTokenFor, PASSWORD, sentMails } from './helpers.js';
import { pool } from '../src/config/db.js';

let app, A, B, admin, sales;
const c = (...a) => app.call(...a);
const ok = (r, s = 200) => { assert.equal(r.status, s, r.raw); return r.body.data; };
before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Sess A'); B = await registerCompany(app.call, 'Sess B'); admin = await addMember(app.call, A, 'admin'); sales = await addMember(app.call, A, 'sales'); });
after(() => app.close());

test('sessions : liste (sans jeton ni IP complète), révocation réelle, droits, isolation', async () => {
  const login = await c('POST', '/auth/login', { body: { email: sales.email, password: PASSWORD } }); assert.equal(login.status, 200, login.raw);
  const list = ok(await c('GET', '/users/sessions', { token: A.token }));
  const mine = list.find((s) => s.email === sales.email); assert.ok(mine); assert.ok(mine.device); assert.ok(!JSON.stringify(list).match(/token|hash/i));
  assert.ok(mine.ip === null || !/^\d+\.\d+\.\d+\.\d+$/.test(mine.ip), 'adresse IP masquée');
  assert.equal((await c('GET', '/users/sessions', { token: sales.token })).status, 403, 'un commercial ne voit pas les sessions');
  assert.ok(!ok(await c('GET', '/users/sessions', { token: B.token })).some((s) => s.email === sales.email), 'isolation entre entreprises');
  assert.equal((await c('DELETE', `/users/sessions/${mine.id}`, { token: B.token })).status, 404);
  const all = list.filter((x) => x.email === sales.email); assert.ok(all.length >= 2, 'inscription + connexion = 2 sessions');
  for (const x of all) assert.equal((await c('DELETE', `/users/sessions/${x.id}`, { token: A.token })).status, 204);
  assert.ok(!ok(await c('GET', '/users/sessions', { token: A.token })).some((x) => x.email === sales.email));
  assert.equal((await c('POST', '/auth/refresh', { cookie: login.cookie })).status, 401, 'la session révoquée ne se rafraîchit plus');
});

test('sessions : révoquer toutes les sessions d\'un utilisateur ; un administrateur ne touche pas au propriétaire', async () => {
  const l = await c('POST', '/auth/login', { body: { email: sales.email, password: PASSWORD } });
  const r = ok(await c('POST', `/users/${sales.userId}/revoke-sessions`, { token: A.token })); assert.ok(r.revoked >= 1);
  assert.equal((await c('POST', '/auth/refresh', { cookie: l.cookie })).status, 401);
  assert.equal((await c('POST', `/users/${A.userId}/revoke-sessions`, { token: admin.token })).status, 403);
});

test('historique de connexions : succès et échecs, droits', async () => {
  await c('POST', '/auth/login', { body: { email: sales.email, password: 'mauvais-mot-de-passe-1' } });
  const h = await c('GET', '/users/login-history', { token: A.token }); assert.equal(h.status, 200, h.raw);
  assert.ok(h.body.data.some((e) => e.event === 'auth.login' && e.email === sales.email)); assert.ok(h.body.data.some((e) => e.event === 'auth.login_failed'));
  assert.ok(!JSON.stringify(h.body).match(/password|hash/i));
  assert.equal((await c('GET', '/users/login-history', { token: sales.token })).status, 403);
  assert.ok(!(await c('GET', '/users/login-history', { token: B.token })).body.data.some((e) => e.email === sales.email));
});

test('réinitialisation par l\'administrateur : lien par e-mail à usage unique, rien d\'affiché, droits et limites', async () => {
  const before = sentMails.length;
  const r = ok(await c('POST', `/users/${sales.userId}/password-reset`, { token: A.token }), 202);
  assert.ok(!JSON.stringify(r).match(/token=|password/i)); assert.equal(sentMails.length, before + 1);
  const tok = lastTokenFor(sales.email, 'token'); assert.ok(tok);
  assert.equal((await c('POST', '/auth/login', { body: { email: sales.email, password: PASSWORD } })).status, 200, 'l\'ancien mot de passe reste valable tant que le lien n\'est pas utilisé');
  assert.equal((await c('POST', '/auth/reset-password', { body: { token: tok, password: 'Nouveau-Mot-De-Passe-2026' } })).status, 204);
  assert.equal((await c('POST', '/auth/reset-password', { body: { token: tok, password: 'Autre-Mot-De-Passe-2026' } })).status, 400, 'usage unique');
  assert.equal((await c('POST', '/auth/login', { body: { email: sales.email, password: 'Nouveau-Mot-De-Passe-2026' } })).status, 200);
  assert.equal((await c('POST', `/users/${sales.userId}/password-reset`, { token: sales.token })).status, 403);
  assert.equal((await c('POST', `/users/${A.userId}/password-reset`, { token: admin.token })).status, 403, 'un administrateur ne réinitialise pas le propriétaire');
  assert.equal((await c('POST', `/users/${A.userId}/password-reset`, { token: A.token })).status, 422, 'pas sur soi-même');
  assert.equal((await c('POST', `/users/${sales.userId}/password-reset`, { token: B.token })).status, 404, 'autre entreprise');
  await c('POST', `/users/${admin.userId}/password-reset`, { token: A.token }); await c('POST', `/users/${admin.userId}/password-reset`, { token: A.token });
  await c('POST', `/users/${admin.userId}/password-reset`, { token: A.token });
  assert.equal((await c('POST', `/users/${admin.userId}/password-reset`, { token: A.token })).status, 429, 'limite : 3 par heure');
});

test('inactivité : réglage, signal d\'activité, fermeture de session côté serveur', async () => {
  const me = ok(await c('GET', '/auth/me', { token: A.token })); assert.equal(me.idleTimeoutMinutes, 60);
  assert.equal((await c('PATCH', '/companies/current/settings', { token: A.token, body: { security: { idleTimeoutMinutes: 3 } } })).status, 400, 'minimum 5 minutes');
  assert.equal((await c('PATCH', '/companies/current/settings', { token: sales.token, body: { security: { idleTimeoutMinutes: 10 } } })).status, 403);
  ok(await c('PATCH', '/companies/current/settings', { token: A.token, body: { security: { idleTimeoutMinutes: 10 } } }));
  const l = await c('POST', '/auth/login', { body: { email: A.email, password: PASSWORD } }); assert.equal(l.status, 200, l.raw);
  assert.equal((await c('POST', '/auth/activity', { cookie: l.cookie })).status, 204);
  assert.equal((await c('POST', '/auth/activity')).status, 401);
  // inactif depuis 30 min : refus + session révoquée
  await pool.query("UPDATE refresh_tokens SET last_activity_at = ? WHERE user_id = (SELECT id FROM users WHERE email = ?) AND revoked_at IS NULL", [new Date(Date.now() - 30 * 60_000), A.email]);
  const idle = await c('POST', '/auth/refresh', { cookie: l.cookie }); assert.equal(idle.status, 401); assert.equal(idle.body.error.code, 'SESSION_IDLE');
  assert.equal((await c('POST', '/auth/activity', { cookie: l.cookie })).status, 401, 'la session est bien révoquée');
  // un utilisateur actif n'est pas déconnecté
  const l2 = await c('POST', '/auth/login', { body: { email: A.email, password: PASSWORD } });
  await pool.query("UPDATE refresh_tokens SET last_activity_at = ? WHERE user_id = (SELECT id FROM users WHERE email = ?) AND revoked_at IS NULL", [new Date(Date.now() - 8 * 60_000), A.email]);
  assert.equal((await c('POST', '/auth/refresh', { cookie: l2.cookie })).status, 200);
  ok(await c('PATCH', '/companies/current/settings', { token: A.token, body: { security: { idleTimeoutMinutes: 0 } } }));
  await pool.query("UPDATE refresh_tokens SET last_activity_at = ? WHERE user_id = (SELECT id FROM users WHERE email = ?) AND revoked_at IS NULL", [new Date(Date.now() - 600 * 60_000), A.email]);
  const l3 = await c('POST', '/auth/login', { body: { email: A.email, password: PASSWORD } });
  assert.equal((await c('POST', '/auth/refresh', { cookie: l3.cookie })).status, 200, 'désactivée : jamais de fermeture');
});
