import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { startApp, sentMails } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(() => app.close());

test('nouveau compte client : le propriétaire de la plateforme reçoit un e-mail (sans mot de passe)', async () => {
  const prev = env.PLATFORM_ALERT_EMAIL; env.PLATFORM_ALERT_EMAIL = 'proprio@exemple.test';
  try {
    const n = sentMails.length;
    const r = await app.call('POST', '/auth/register-company', { body: { companyName: 'Société Alerte SARL', acceptTerms: true, fullName: 'Aziz Test', email: `alerte-${Date.now()}@exemple.test`, password: 'Motdepasse#2026Fort', taxId: '1234567A' } });
    assert.equal(r.status, 201, r.raw);
    const mails = sentMails.slice(n).filter((m) => m.to === 'proprio@exemple.test');
    assert.equal(mails.length, 1);
    assert.match(mails[0].subject, /Nouveau compte MHFac : Société Alerte SARL/);
    assert.match(mails[0].text, /Aziz Test/); assert.match(mails[0].text, /1234567A/);
    assert.doesNotMatch(mails[0].text, /Motdepasse/);
  } finally { env.PLATFORM_ALERT_EMAIL = prev; }
});

test('sans adresse configurée : l\'inscription réussit sans alerte', async () => {
  const prev = env.PLATFORM_ALERT_EMAIL, prevA = env.ALERT_EMAIL; env.PLATFORM_ALERT_EMAIL = undefined; env.ALERT_EMAIL = undefined;
  try {
    const r = await app.call('POST', '/auth/register-company', { body: { companyName: 'Sans Alerte SARL', acceptTerms: true, fullName: 'Aziz Test', email: `sans-${Date.now()}@exemple.test`, password: 'Motdepasse#2026Fort' } });
    assert.equal(r.status, 201, r.raw);
  } finally { env.PLATFORM_ALERT_EMAIL = prev; env.ALERT_EMAIL = prevA; }
});
