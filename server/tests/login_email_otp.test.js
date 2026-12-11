import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, registerCompany, PASSWORD } from './helpers.js';
import { env } from '../src/config/env.js';
import { pool } from '../src/config/db.js';
import { sentMails } from '../src/core/mailer.js';

let app, U;
const login = async (email, extra = {}, cookie = '') => {
  const res = await fetch(`${app.base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ email, password: PASSWORD, ...extra }) });
  const body = await res.json();
  const device = res.headers.getSetCookie().find((c) => c.startsWith('mhfac_td=')) ?? null;
  return { status: res.status, body, device, deviceCookie: device ? device.split(';')[0] : null };
};
const codeFor = (email) => [...sentMails].reverse().find((m) => m.to === email && /code de connexion/.test(m.subject))?.text.match(/connexion MHFac : (\d{6})/)?.[1];
const mailsTo = (email) => sentMails.filter((m) => m.to === email && /code de connexion/.test(m.subject)).length;
const uid = async (email) => (await pool.query('SELECT id FROM users WHERE email = ?', [email]))[0][0].id;
const resetCooldown = async (email) => pool.query('UPDATE login_otp_codes SET created_at = created_at - INTERVAL 2 MINUTE WHERE user_id = ?', [await uid(email)]);

before(async () => { app = await startApp(); U = await registerCompany(app.call, 'OTP'); });
after(() => { env.LOGIN_EMAIL_OTP = false; return app.close(); });

test('option désactivée : la connexion ne change pas (aucun code demandé)', async () => {
  env.LOGIN_EMAIL_OTP = false;
  const r = await login(U.email); assert.equal(r.status, 200); assert.equal(mailsTo(U.email), 0);
});

test('option activée : code envoyé, jamais dans la réponse ; délai de 60 s avant renvoi', async () => {
  env.LOGIN_EMAIL_OTP = true;
  const r = await login(U.email);
  assert.equal(r.status, 401); assert.equal(r.body.error.code, 'EMAIL_OTP_REQUIRED');
  assert.match(r.body.error.details.email, /^o\*+@/); assert.ok(!JSON.stringify(r.body).includes(U.email));
  const code = codeFor(U.email); assert.match(code, /^\d{6}$/); assert.ok(!JSON.stringify(r.body).includes(code));
  assert.equal(mailsTo(U.email), 1);
  const again = await login(U.email); assert.equal(again.body.error.code, 'EMAIL_OTP_REQUIRED'); assert.ok(again.body.error.details.retryAfter > 0);
  assert.equal(mailsTo(U.email), 1, 'pas de second e-mail pendant le délai');
  // mauvais mot de passe : jamais de code envoyé
  const bad = await fetch(`${app.base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: U.email, password: 'Mauvais-Mot-2026' }) });
  assert.equal((await bad.json()).error.code, 'INVALID_CREDENTIALS'); assert.equal(mailsTo(U.email), 1);
});

test('code faux refusé ; bon code accepté une seule fois', async () => {
  const code = codeFor(U.email); const wrong = code === '000000' ? '111111' : '000000';
  const f = await login(U.email, { emailCode: wrong }); assert.equal(f.status, 401); assert.equal(f.body.error.code, 'INVALID_EMAIL_OTP');
  const ok = await login(U.email, { emailCode: code }); assert.equal(ok.status, 200); assert.ok(ok.body.data.accessToken);
  assert.equal(ok.deviceCookie, null, 'pas de cookie appareil sans demande');
  const reuse = await login(U.email, { emailCode: code }); assert.notEqual(reuse.status, 200, 'un code déjà utilisé ne sert plus');
});

test('code expiré, et 5 essais maximum par code', async () => {
  await resetCooldown(U.email); await pool.query('UPDATE login_otp_codes SET consumed_at = UTC_TIMESTAMP() WHERE user_id = ?', [await uid(U.email)]);
  await login(U.email); const c1 = codeFor(U.email);
  await pool.query('UPDATE login_otp_codes SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE user_id = ? AND consumed_at IS NULL', [await uid(U.email)]);
  assert.equal((await login(U.email, { emailCode: c1 })).body.error.code, 'INVALID_EMAIL_OTP');
  const saved = env.LOGIN_MAX_FAILURES; env.LOGIN_MAX_FAILURES = 100;
  try {
    await login(U.email); const c2 = codeFor(U.email); assert.notEqual(c2, undefined);
    const wrong = c2 === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i += 1) assert.equal((await login(U.email, { emailCode: wrong })).status, 401);
    assert.equal((await login(U.email, { emailCode: c2 })).body.error.code, 'INVALID_EMAIL_OTP', 'code bloqué après 5 essais');
  } finally { env.LOGIN_MAX_FAILURES = saved; await pool.query('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE email = ?', [U.email]); }
});

test('appareil de confiance : plus de code, lié à l\'utilisateur, révoqué au changement de mot de passe', async () => {
  const V = await registerCompany(app.call, 'OTP2'); await resetCooldown(U.email);
  await pool.query('UPDATE login_otp_codes SET consumed_at = UTC_TIMESTAMP() WHERE user_id = ?', [await uid(U.email)]);
  await login(U.email); const code = codeFor(U.email);
  const first = await login(U.email, { emailCode: code, trustDevice: true }); assert.equal(first.status, 200);
  assert.ok(first.device && /HttpOnly/i.test(first.device) && /SameSite=Strict/i.test(first.device), first.device);
  const before = mailsTo(U.email);
  const next = await login(U.email, {}, first.deviceCookie); assert.equal(next.status, 200); assert.equal(mailsTo(U.email), before, 'aucun nouveau code');
  const other = await login(V.email, {}, first.deviceCookie); assert.equal(other.body.error.code, 'EMAIL_OTP_REQUIRED', 'cookie d\'un autre utilisateur refusé');
  const cp = await app.call('POST', '/auth/change-password', { token: next.body.data.accessToken, body: { currentPassword: PASSWORD, newPassword: 'Nouveau-Mot-2026-Ok' } });
  assert.equal(cp.status, 204);
  const after2 = await fetch(`${app.base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: first.deviceCookie }, body: JSON.stringify({ email: U.email, password: 'Nouveau-Mot-2026-Ok' }) });
  assert.equal((await after2.json()).error.code, 'EMAIL_OTP_REQUIRED', 'appareils de confiance révoqués');
});

test('compte avec 2FA application : pas de code e-mail ; panne d\'e-mail : 503 sans code valide ; plafond horaire', async () => {
  const W = await registerCompany(app.call, 'OTP3'); const id = await uid(W.email);
  await pool.query('UPDATE users SET totp_enabled_at = UTC_TIMESTAMP() WHERE id = ?', [id]);
  const t = await login(W.email); assert.equal(t.body.error.code, 'TOTP_REQUIRED'); assert.equal(mailsTo(W.email), 0);
  await pool.query('UPDATE users SET totp_enabled_at = NULL WHERE id = ?', [id]);
  const prov = env.MAIL_PROVIDER; const key = env.RESEND_API_KEY; env.MAIL_PROVIDER = 'resend'; env.RESEND_API_KEY = '';
  try { const f = await login(W.email); assert.equal(f.status, 503); assert.equal(f.body.error.code, 'MAIL_FAILED'); } finally { env.MAIL_PROVIDER = prov; env.RESEND_API_KEY = key; }
  const [[n]] = await pool.query('SELECT COUNT(*) AS n FROM login_otp_codes WHERE user_id = ? AND consumed_at IS NULL', [id]); assert.equal(n.n, 0);
  for (let i = 0; i < 4; i += 1) await pool.query('INSERT INTO login_otp_codes (user_id, code_hash, expires_at, consumed_at) VALUES (?,?,UTC_TIMESTAMP() + INTERVAL 5 MINUTE, UTC_TIMESTAMP())', [id, 'a'.repeat(64)]);
  assert.equal((await login(W.email)).body.error.code, 'OTP_RATE_LIMIT');
});
