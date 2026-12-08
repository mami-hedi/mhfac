import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { sentMails } from './helpers.js';
import { reportHealth, _resetUptimeAlert } from '../src/core/uptime-alert.js';

test('base indisponible : alerte après 2 sondes ratées (une seule), rappel après 6 h, message de retour à la normale', async () => {
  const prev = env.ALERT_EMAIL; env.ALERT_EMAIL = 'proprio@exemple.test'; _resetUptimeAlert();
  try {
    const n = sentMails.length; const t = Date.now();
    await reportHealth(false, t); assert.equal(sentMails.length, n, 'une sonde ratée isolée ne déclenche rien');
    await reportHealth(false, t + 1000); assert.equal(sentMails.length, n + 1); assert.match(sentMails.at(-1).subject, /ALERTE/); assert.equal(sentMails.at(-1).to, 'proprio@exemple.test');
    await reportHealth(false, t + 60_000); await reportHealth(false, t + 120_000); assert.equal(sentMails.length, n + 1, 'pas de doublon pendant la panne');
    await reportHealth(false, t + 6 * 3600_000 + 5000); assert.equal(sentMails.length, n + 2); assert.match(sentMails.at(-1).subject, /RAPPEL/);
    await reportHealth(true, t + 7 * 3600_000); assert.equal(sentMails.length, n + 3); assert.match(sentMails.at(-1).subject, /Retour à la normale/);
    await reportHealth(true, t + 7 * 3600_000 + 1000); assert.equal(sentMails.length, n + 3, 'rien de plus quand tout va bien');
    // blip isolé : jamais d'alerte
    await reportHealth(false, t + 8 * 3600_000); await reportHealth(true, t + 8 * 3600_000 + 1000); await reportHealth(false, t + 8 * 3600_000 + 2000); assert.equal(sentMails.length, n + 3);
  } finally { env.ALERT_EMAIL = prev; _resetUptimeAlert(); }
});

test('sans ALERT_EMAIL : aucun e-mail, aucune erreur', async () => {
  const prev = env.ALERT_EMAIL; env.ALERT_EMAIL = undefined; _resetUptimeAlert();
  try { const n = sentMails.length; await reportHealth(false); await reportHealth(false); await reportHealth(true); assert.equal(sentMails.length, n); } finally { env.ALERT_EMAIL = prev; _resetUptimeAlert(); }
});
