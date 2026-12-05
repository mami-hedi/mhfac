import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, PASSWORD } from './helpers.js';
import { pool } from '../src/config/db.js';
import { codeAt, verifyTotp, stepOf, encryptSecret, decryptSecret, newSecret } from '../src/core/totp.js';

let app, A;
const c = (...a) => app.call(...a);
before(async () => { app = await startApp(); A = await registerCompany(app.call, 'Deux FA SARL'); });
after(() => app.close());
const login = (body) => c('POST', '/auth/login', { body: { email: A.email, password: PASSWORD, ...body } });

test('TOTP : vecteur RFC 6238, tolérance ±1 pas, rejeu refusé, chiffrement aller-retour', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890" (RFC 6238)
  assert.equal(codeAt(secret, 59_000), '287082'); assert.equal(codeAt(secret, 1111111109_000), '081804');
  const now = 1111111109_000; assert.equal(verifyTotp(secret, '081804', { now }), stepOf(now));
  assert.equal(verifyTotp(secret, '081804', { now: now + 30_000 }) !== null, true, '±1 pas');
  assert.equal(verifyTotp(secret, '081804', { now: now + 90_000 }), null, 'trop ancien');
  assert.equal(verifyTotp(secret, '081804', { now, lastStep: stepOf(now) }), null, 'rejeu');
  assert.equal(verifyTotp(secret, 'abcdef'), null); assert.equal(verifyTotp(secret, '12345'), null);
  const s = newSecret(); const blob = encryptSecret(s); assert.notEqual(blob, s); assert.equal(decryptSecret(blob), s);
  assert.throws(() => decryptSecret(blob.slice(0, -2) + 'AA'));
});

test('activation → connexion exige le code → code de secours à usage unique → désactivation', async () => {
  assert.equal((await c('GET', '/auth/2fa', { token: A.token })).body.data.enabled, false);
  assert.equal((await c('POST', '/auth/2fa/enable', { token: A.token, body: { code: '123456' } })).status, 409, 'pas de setup');
  const setup = (await c('POST', '/auth/2fa/setup', { token: A.token })).body.data;
  assert.match(setup.otpauthUrl, /^otpauth:\/\/totp\/MHFac:/); assert.match(setup.secret, /^[A-Z2-7]{32}$/);
  const [[raw]] = await pool.query('SELECT totp_secret FROM users WHERE email = ?', [A.email]); assert.ok(!raw.totp_secret.includes(setup.secret), 'secret chiffré en base');
  assert.equal((await login({})).status, 200, 'pas encore actif : connexion normale');
  assert.equal((await c('POST', '/auth/2fa/enable', { token: A.token, body: { code: '000000' } })).status, 400);
  const en = await c('POST', '/auth/2fa/enable', { token: A.token, body: { code: codeAt(setup.secret) } });
  assert.equal(en.status, 200); const codes = en.body.data.recoveryCodes; assert.equal(codes.length, 8); assert.match(codes[0], /^[a-z2-7]{5}-[a-z2-7]{5}$/);
  const [h] = await pool.query('SELECT code_hash FROM user_recovery_codes WHERE user_id = (SELECT id FROM users WHERE email = ?)', [A.email]);
  assert.equal(h.length, 8); assert.ok(h.every((r) => !codes.includes(r.code_hash)), 'codes de secours hachés');
  // connexion
  const noCode = await login({}); assert.equal(noCode.status, 401); assert.equal(noCode.body.error.code, 'TOTP_REQUIRED'); assert.ok(!noCode.raw.includes('accessToken'));
  const bad = await login({ totpCode: '000000' }); assert.equal(bad.status, 401); assert.equal(bad.body.error.code, 'INVALID_TOTP');
  // le code utilisé à l'activation ne peut pas être rejoué ; on attend le pas suivant en reculant le dernier pas utilisé
  await pool.query('UPDATE users SET totp_last_step = totp_last_step - 5 WHERE email = ?', [A.email]);
  const good = await login({ totpCode: codeAt(setup.secret) }); assert.equal(good.status, 200); assert.ok(good.body.data.accessToken);
  assert.equal((await login({ totpCode: codeAt(setup.secret) })).status, 401, 'rejeu du même code refusé');
  // code de secours : une seule fois
  assert.equal((await login({ totpCode: codes[0] })).status, 200);
  assert.equal((await login({ totpCode: codes[0] })).status, 401);
  assert.equal((await c('GET', '/auth/2fa', { token: A.token })).body.data.recoveryCodesLeft, 7);
  // mauvais code répétés → verrouillage du compte (même mécanisme que le mot de passe)
  let last; for (let i = 0; i < 12; i++) last = await login({ totpCode: '111111' });
  assert.ok([401, 429].includes(last.status)); assert.equal(last.status, 429, 'compte verrouillé après échecs répétés');
  await pool.query('UPDATE users SET locked_until = NULL, failed_login_count = 0, totp_last_step = totp_last_step - 5 WHERE email = ?', [A.email]);
  // désactivation : mot de passe ET code requis
  assert.equal((await c('POST', '/auth/2fa/disable', { token: A.token, body: { password: 'faux-mot-de-passe', code: codes[1] } })).status, 400);
  assert.equal((await c('POST', '/auth/2fa/disable', { token: A.token, body: { password: PASSWORD, code: '000000' } })).status, 400);
  assert.equal((await c('POST', '/auth/2fa/disable', { token: A.token, body: { password: PASSWORD, code: codes[1] } })).status, 204);
  assert.equal((await login({})).status, 200);
  const [[u]] = await pool.query('SELECT totp_secret, totp_enabled_at FROM users WHERE email = ?', [A.email]); assert.equal(u.totp_secret, null); assert.equal(u.totp_enabled_at, null);
  assert.equal((await c('GET', '/auth/2fa')).status, 401);
});

test('espace plateforme : avec PLATFORM_ADMIN_REQUIRE_2FA, un super admin sans 2FA est refusé (403), avec 2FA il passe', async () => {
  const { env } = await import('../src/config/env.js');
  const P = await registerCompany(app.call, 'Plateforme 2FA');
  await pool.query('UPDATE users SET is_platform_admin = 1 WHERE email = ?', [P.email]);
  const get = () => c('GET', '/platform/companies', { token: P.token });
  assert.equal((await get()).status, 200);
  env.PLATFORM_ADMIN_REQUIRE_2FA = true;
  try {
    const r = await get(); assert.equal(r.status, 403); assert.equal(r.body.error.code, 'TWO_FACTOR_REQUIRED');
    const s = (await c('POST', '/auth/2fa/setup', { token: P.token })).body.data;
    assert.equal((await c('POST', '/auth/2fa/enable', { token: P.token, body: { code: codeAt(s.secret) } })).status, 200);
    assert.equal((await get()).status, 200);
  } finally { env.PLATFORM_ADMIN_REQUIRE_2FA = false; }
});
