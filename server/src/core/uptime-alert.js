import { env } from '../config/env.js';
import { sendMail } from './mailer.js';

// Alerte e-mail quand la base de données ne répond plus (sonde /health), et message de retour à la normale.
// Anti-bruit : il faut 2 sondes ratées de suite pour alerter, un seul e-mail à la bascule, puis un rappel toutes les 6 h tant que ça dure.
// Limite connue : si l'API entière est arrêtée, elle ne peut pas s'envoyer d'e-mail elle-même : c'est le rôle de la surveillance EXTERNE
// (docs/phase-9AM-sauvegarde-surveillance.md).
const state = { fails: 0, down: false, since: 0, lastAlert: 0 };
const REMINDER_MS = 6 * 3600_000;
export const _resetUptimeAlert = () => Object.assign(state, { fails: 0, down: false, since: 0, lastAlert: 0 });

async function mail(subject, text) {
  if (!env.ALERT_EMAIL) return;
  try { await sendMail({ to: env.ALERT_EMAIL, subject, text }); } catch (e) { console.error(JSON.stringify({ level: 'error', msg: `alerte disponibilité non envoyée : ${e.message}` })); }
}

export async function reportHealth(dbUp, now = Date.now()) {
  if (dbUp) {
    state.fails = 0;
    if (state.down) {
      const mins = Math.max(1, Math.round((now - state.since) / 60000)); state.down = false;
      await mail('[MHFac] Retour à la normale : la base de données répond', `La base de données de MHFac répond de nouveau.\nIndisponibilité d'environ ${mins} min (depuis ${new Date(state.since).toISOString()}).\nVérifiez l'espace plateforme → Erreurs pour d'éventuelles erreurs liées.`);
    }
    return;
  }
  state.fails += 1;
  if (state.fails < 2) return;
  if (!state.down) { state.down = true; state.since = now; state.lastAlert = now; await mail('[MHFac] ALERTE : la base de données ne répond pas', `La sonde de santé de MHFac (${env.NODE_ENV}) n'arrive plus à joindre la base de données.\nDepuis : ${new Date(now).toISOString()}\nÀ vérifier : console TiDB Cloud (état du cluster), variables DB_* sur Render, logs Render.\nUn message de retour à la normale sera envoyé automatiquement.`); return; }
  if (now - state.lastAlert >= REMINDER_MS) { state.lastAlert = now; await mail('[MHFac] RAPPEL : la base de données ne répond toujours pas', `Toujours indisponible depuis ${new Date(state.since).toISOString()}.`); }
}
