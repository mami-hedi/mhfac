// Relances AUTOMATIQUES des factures impayées. Désactivées par défaut ; chaque société choisit : 1re relance après N jours de retard,
// intervalle entre deux relances, nombre maximum par « épisode » de retard. Le destinataire est l'e-mail du client (jamais saisi ailleurs).
// Garde-fous : plafond 50 mails/h/société, une seule exécution à la fois, un échec n'est pas réessayé avant 24 h, envoi seulement de 8 h à 18 h (heure de Tunis),
// sociétés actives (essai ou abonnement en cours) dont un utilisateur a confirmé son e-mail. Chaque envoi est journalisé (source « auto »).
import { pool } from '../../config/db.js';
import { audit } from '../../core/audit.js';
import { sendMail } from '../../core/mailer.js';
import { addMoney } from '../../core/calc.js';
import { getSettings } from '../companies/settings.js';
import { overdueRows } from './reminders.routes.js';

const fmt = (v, cur) => `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(Number(v)).replace(/[  ]/g, ' ')} ${cur}`;
const frDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let running = false;

export function autoReminderText({ company, rows }) {
  const cur = [...new Set(rows.map((r) => r.currency))];
  const totals = cur.map((c) => fmt(rows.filter((r) => r.currency === c).reduce((s, r) => addMoney(s, r.balance), '0.000'), c)).join(' + ');
  return ['Bonjour,', '', 'Sauf erreur ou omission de notre part, les factures suivantes restent impayées à ce jour :', '',
    ...rows.map((r) => `- Facture ${r.number} — échue le ${frDate(r.due)} (${r.days_late} j de retard) — solde ${fmt(r.balance, r.currency)}`),
    '', `Total dû : ${totals}`, '', 'Si vous avez déjà effectué ce règlement, merci de ne pas tenir compte de ce message (rappel automatique).', '', 'Cordialement,', company].join('\n');
}

async function runCompany(companyId, s, out) {
  const [[co]] = await pool.query('SELECT name FROM companies WHERE id = ?', [companyId]);
  const rows = await overdueRows(companyId);
  const byClient = new Map();
  for (const r of rows) byClient.set(r.client_id, [...(byClient.get(r.client_id) ?? []), r]);
  for (const [clientId, list] of byClient) {
    const email = String(list[0].client_email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) { out.skipped++; continue; }
    if (Math.max(...list.map((r) => Number(r.days_late))) < s.firstAfterDays) continue;
    const oldestDue = list.map((r) => r.due).sort()[0];
    const [[h]] = await pool.query(`SELECT COUNT(*) AS n, MAX(created_at) AS last,
        SUM(status = 'sent' AND created_at <= (UTC_TIMESTAMP() - INTERVAL ? DAY)) AS ok_old,
        SUM(status = 'failed' AND created_at > (UTC_TIMESTAMP() - INTERVAL 24 HOUR)) AS recent_fail
      FROM payment_reminders WHERE company_id = ? AND client_id = ? AND status IN ('sent','failed') AND created_at >= ?`, [s.repeatEveryDays, companyId, clientId, oldestDue]);
    const [[st]] = await pool.query(`SELECT COUNT(*) AS sent, MAX(created_at) AS last FROM payment_reminders WHERE company_id = ? AND client_id = ? AND status = 'sent' AND created_at >= ?`, [companyId, clientId, oldestDue]);
    if (Number(st.sent) >= s.maxCount) continue;
    if (Number(h.recent_fail) > 0) continue;
    if (st.last) { const [[w]] = await pool.query('SELECT (? > (UTC_TIMESTAMP() - INTERVAL ? DAY)) AS too_soon', [st.last, s.repeatEveryDays]); if (Number(w.too_soon)) continue; }
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM payment_reminders WHERE company_id = ? AND created_at > (UTC_TIMESTAMP() - INTERVAL 1 HOUR)', [companyId]);
    if (n >= 50) { out.skipped++; continue; }
    const settings = await getSettings(companyId);
    const subject = `Rappel de paiement — ${co.name}`; let status = 'sent'; let error = null;
    try { await sendMail({ to: email, subject, text: autoReminderText({ company: co.name, rows: list }), replyTo: settings.identity.email || undefined }); } catch (e) { status = 'failed'; error = String(e.message ?? e).slice(0, 250); }
    const cur = list[0].currency; const total = list.filter((r) => r.currency === cur).reduce((x, r) => addMoney(x, r.balance), '0.000');
    await pool.query('INSERT INTO payment_reminders (company_id, client_id, recipients, subject, invoice_numbers, total_due, currency, status, error, sent_by, source) VALUES (?,?,?,?,?,?,?,?,?,NULL,?)',
      [companyId, clientId, email, subject, list.map((r) => r.number).join(', ').slice(0, 1000), total, cur, status, error, 'auto']);
    await audit(null, { companyId, userId: null, action: 'payment_reminder.auto', entityType: 'clients', entityId: list[0].client_pid, meta: { status, invoices: list.length } });
    if (status === 'sent') out.sent++; else out.failed++;
  }
}

export async function runAutoReminders({ now = new Date(), ignoreHours = false } = {}) {
  const out = { companies: 0, sent: 0, failed: 0, skipped: 0, skippedReason: null };
  if (running) { out.skippedReason = 'already_running'; return out; }
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', hour12: false }).format(now));
  if (!ignoreHours && (hour < 8 || hour >= 18)) { out.skippedReason = 'outside_hours'; return out; }
  running = true;
  try {
    const [cos] = await pool.query(`SELECT cs.company_id FROM company_settings cs JOIN companies c ON c.id = cs.company_id JOIN company_subscriptions sub ON sub.company_id = c.id
      WHERE JSON_UNQUOTE(JSON_EXTRACT(cs.settings, '$.reminders.auto')) = 'true' AND c.status = 'active' AND sub.status IN ('trial','active')
        AND EXISTS (SELECT 1 FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = c.id AND cm.status = 'active' AND u.email_verified_at IS NOT NULL)`);
    for (const { company_id: id } of cos) {
      const s = (await getSettings(id)).reminders; if (!s.auto) continue;
      out.companies++;
      try { await runCompany(id, s, out); } catch (e) { out.failed++; console.error('[auto-reminders]', id, e.message); }
    }
  } finally { running = false; }
  return out;
}

export function startAutoReminderScheduler(intervalMs = 3_600_000) {
  const tick = () => runAutoReminders().then((r) => { if (r.sent || r.failed) console.log(`[auto-reminders] ${r.sent} envoyée(s), ${r.failed} échec(s)`); }).catch((e) => console.error('[auto-reminders]', e.message));
  const first = setTimeout(tick, 60_000); const timer = setInterval(tick, intervalMs);
  first.unref(); timer.unref();
  return () => { clearTimeout(first); clearInterval(timer); };
}
