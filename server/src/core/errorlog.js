// Journal des erreurs + alerte e-mail. Meilleur effort : une panne du journal ne doit JAMAIS aggraver l'erreur d'origine.
// Confidentialité : ni corps de requête, ni en-têtes, ni jetons ; chemins avec identifiants/jetons masqués ; valeurs entre apostrophes des messages SQL masquées.
import crypto from 'node:crypto';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { sendMail } from './mailer.js';

const RETENTION_DAYS = 30;
const ALERT_PER_FP_MS = 60 * 60_000; // une alerte par type d'erreur et par heure
const ALERT_MAX_PER_HOUR = 10;
const seen = new Map(); let alertsThisHour = []; // mémoire du processus (instance unique)

export const cleanPath = (u) => String(u ?? '').split('?')[0]
  .replace(/\/public\/documents\/[^/]+/i, '/public/documents/[jeton]')
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id').replace(/\/\d{3,}/g, '/:n').slice(0, 255);
const scrub = (m) => String(m ?? '').replace(/'[^']{0,300}'/g, "'?'").replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, '[e-mail]');
export const cleanMessage = (m) => scrub(m).slice(0, 500);
export const cleanStack = (s) => scrub(s).slice(0, 4000); // la 1re ligne d'une pile contient le message : même nettoyage
const firstFrame = (stack) => String(stack ?? '').split('\n').find((l) => /^\s+at /.test(l) && !l.includes('node_modules'))?.trim().replace(/:\d+:\d+\)?$/, '') ?? '';
export const fingerprintOf = (err, path, method) => crypto.createHash('sha1').update(`${err?.name}|${cleanMessage(err?.message)}|${firstFrame(err?.stack)}|${method}|${path}`).digest('hex');

async function maybeAlert(row) {
  if (!env.ALERT_EMAIL) return;
  const now = Date.now(); alertsThisHour = alertsThisHour.filter((t) => now - t < 3_600_000);
  if (alertsThisHour.length >= ALERT_MAX_PER_HOUR || now - (seen.get(row.fingerprint) ?? 0) < ALERT_PER_FP_MS) return;
  seen.set(row.fingerprint, now); alertsThisHour.push(now);
  if (seen.size > 500) for (const [k, t] of seen) if (now - t > ALERT_PER_FP_MS) seen.delete(k);
  const text = [`Erreur serveur MHFac (${env.NODE_ENV})`, '', `Quand : ${new Date().toISOString()}`, `Source : ${row.source}`, row.method ? `Route : ${row.method} ${row.path} → ${row.status}` : null,
    `Message : ${row.message}`, '', 'Pile (début) :', String(row.stack ?? '').split('\n').slice(0, 8).join('\n'), '', 'Détail et historique : espace plateforme → Erreurs. Cette alerte n\'est envoyée qu\'une fois par heure pour une même erreur.'].filter((l) => l !== null).join('\n');
  await sendMail({ to: env.ALERT_EMAIL, subject: `[MHFac] Erreur serveur : ${row.message}`.slice(0, 120), text });
}

export async function recordError(err, { req, status = 500, source = 'request', ms } = {}) {
  try {
    const path = req ? cleanPath(req.originalUrl) : null; const method = req?.method ?? null;
    const row = { source, fingerprint: fingerprintOf(err, path, method), method, path, status: req ? status : null, message: cleanMessage(err?.message ?? err), stack: cleanStack(err?.stack) || null,
      company_id: req?.auth?.companyId ?? null, user_id: req?.auth?.userId ?? null, ms: ms ?? null };
    await pool.query('INSERT INTO error_logs (source, fingerprint, method, path, status, message, stack, company_id, user_id, ms) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [row.source, row.fingerprint, row.method, row.path, row.status, row.message, row.stack, row.company_id, row.user_id, row.ms]);
    maybeAlert(row).catch((e) => console.error(JSON.stringify({ level: 'error', msg: `alerte e-mail non envoyée : ${e.message}` })));
  } catch (e) { console.error(JSON.stringify({ level: 'error', msg: `journal des erreurs indisponible : ${e.message}` })); }
}

export async function purgeErrorLogs(days = RETENTION_DAYS) {
  const [r] = await pool.query('DELETE FROM error_logs WHERE occurred_at < (UTC_TIMESTAMP() - INTERVAL ? DAY)', [days]); return r.affectedRows;
}
export function startErrorLogPurge() {
  const tick = () => purgeErrorLogs().catch((e) => console.error(JSON.stringify({ level: 'error', msg: `purge du journal : ${e.message}` })));
  const first = setTimeout(tick, 120_000); const timer = setInterval(tick, 24 * 3_600_000); first.unref(); timer.unref();
  return () => { clearTimeout(first); clearInterval(timer); };
}
export const _resetAlertState = () => { seen.clear(); alertsThisHour = []; };
