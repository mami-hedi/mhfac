import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, uniqueEmail, PASSWORD } from './helpers.js';
import { pool } from '../src/config/db.js';
import { TERMS_VERSION } from '../src/config/legal.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app.close(); });

const reg = (extra = {}) => app.call('POST', '/auth/register-company', { body: { companyName: 'Société Conditions', fullName: 'Test Conditions', email: uniqueEmail('cgu'), password: PASSWORD, ...extra } });

test('inscription : refusée sans acceptation des conditions (absente, fausse ou texte)', async () => {
  for (const v of [undefined, false, 'true', 1]) {
    const r = await reg(v === undefined ? {} : { acceptTerms: v });
    assert.equal(r.status, 400, `acceptTerms=${String(v)} : ${r.raw}`);
  }
});

test('inscription : acceptation enregistrée (version du texte et date)', async () => {
  const email = uniqueEmail('cgu');
  const r = await reg({ acceptTerms: true, email });
  assert.equal(r.status, 201, r.raw);
  const [[u]] = await pool.query('SELECT terms_version, terms_accepted_at FROM users WHERE email = ?', [email]);
  assert.equal(u.terms_version, TERMS_VERSION);
  assert.ok(u.terms_accepted_at, 'date d\'acceptation enregistrée');
});
