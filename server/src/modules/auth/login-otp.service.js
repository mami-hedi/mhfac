// Code de connexion par e-mail (OTP) + appareils de confiance.
// Activé par la variable LOGIN_EMAIL_OTP=true. Un compte avec 2FA par application (TOTP) n'est pas concerné : sa 2FA suffit.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { pool, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { sendMail } from '../../core/mailer.js';
import { randomToken, sha256 } from '../../core/tokens.js';
import { HttpError } from '../../utils/httpError.js';

export const CODE_TTL_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60_000;
export const MAX_CODES_PER_HOUR = 5;
export const TRUST_DAYS = 30;
const MAX_DEVICES = 10;

export const otpApplies = (user) => env.LOGIN_EMAIL_OTP && !user.totp_enabled_at;

const hashCode = (userId, code) => createHmac('sha256', env.JWT_REFRESH_SECRET).update(`login-otp:${userId}:${code}`).digest('hex');
const sameHash = (a, b) => { const x = Buffer.from(a, 'hex'); const y = Buffer.from(b, 'hex'); return x.length === y.length && timingSafeEqual(x, y); };
export const maskEmail = (email) => { const [l, d] = String(email).split('@'); return `${l.slice(0, 1)}***@${d}`; };

// Appareil de confiance : cookie valide, non expiré, appartenant bien à cet utilisateur.
export async function isTrustedDevice(userId, rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length > 200) return false;
  const [[d]] = await pool.query('SELECT id FROM trusted_devices WHERE token_hash = ? AND user_id = ? AND expires_at > ?', [sha256(rawToken), userId, new Date()]);
  if (!d) return false;
  await pool.query('UPDATE trusted_devices SET last_used_at = ? WHERE id = ?', [new Date(), d.id]);
  return true;
}

export async function trustDevice(userId, ctx) {
  const raw = randomToken();
  await pool.query('DELETE FROM trusted_devices WHERE user_id = ? AND expires_at <= ?', [userId, new Date()]);
  await pool.query('INSERT INTO trusted_devices (user_id, token_hash, label, ip, expires_at) VALUES (?,?,?,?,?)',
    [userId, sha256(raw), String(ctx.userAgent ?? '').slice(0, 190) || null, ctx.ip ?? null, new Date(Date.now() + TRUST_DAYS * 86_400_000)]);
  // au plus MAX_DEVICES appareils de confiance par compte : les plus anciens sont retirés
  await pool.query(`DELETE FROM trusted_devices WHERE user_id = ? AND id NOT IN (SELECT id FROM (SELECT id FROM trusted_devices WHERE user_id = ? ORDER BY id DESC LIMIT ${MAX_DEVICES}) t)`, [userId, userId]);
  return raw;
}

export const revokeTrustedDevices = (conn, userId) => conn.query('DELETE FROM trusted_devices WHERE user_id = ?', [userId]);

// Envoie un nouveau code (invalide les précédents). Dans le délai de 60 s après un envoi, renvoie { sent:false, retryAfter } sans renvoyer d'e-mail.
export async function issueCode(user, ctx) {
  const now = Date.now();
  const [[last]] = await pool.query('SELECT created_at FROM login_otp_codes WHERE user_id = ? AND consumed_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1', [user.id, new Date(now)]);
  if (last) {
    const wait = RESEND_COOLDOWN_MS - (now - new Date(last.created_at).getTime());
    if (wait > 0) return { sent: false, retryAfter: Math.ceil(wait / 1000) };
  }
  const [[cnt]] = await pool.query('SELECT COUNT(*) AS n FROM login_otp_codes WHERE user_id = ? AND created_at > ?', [user.id, new Date(now - 3_600_000)]);
  if (cnt.n >= MAX_CODES_PER_HOUR) throw new HttpError(429, 'OTP_RATE_LIMIT', 'Trop de codes demandés. Réessayez dans une heure.');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await pool.query('UPDATE login_otp_codes SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL', [new Date(now), user.id]);
  const [ins] = await pool.query('INSERT INTO login_otp_codes (user_id, code_hash, expires_at, ip, created_at) VALUES (?,?,?,?,?)', [user.id, hashCode(user.id, code), new Date(now + CODE_TTL_MS), ctx.ip ?? null, new Date(now)]);
  try {
    await sendMail({
      to: user.email,
      subject: 'MHFac : votre code de connexion',
      text: `Bonjour ${user.full_name},\n\nVotre code de connexion MHFac : ${code}\n\nIl est valable 10 minutes et ne peut être utilisé qu'une seule fois.\n\nDemande faite le ${new Date(now).toLocaleString('fr-FR', { timeZone: 'Africa/Tunis' })} (heure de Tunis), adresse IP ${ctx.ip ?? 'inconnue'}.\nSi vous n'êtes pas à l'origine de cette demande, ne communiquez ce code à personne et changez votre mot de passe.\n\nL'équipe MHFac`,
    });
  } catch (e) {
    await pool.query('UPDATE login_otp_codes SET consumed_at = ? WHERE id = ?', [new Date(), ins.insertId]);
    console.error(JSON.stringify({ level: 'error', msg: `code de connexion non envoyé : ${e.message}` }));
    throw new HttpError(503, 'MAIL_FAILED', "Le code n'a pas pu être envoyé pour le moment, réessayez dans quelques minutes");
  }
  return { sent: true, retryAfter: Math.ceil(RESEND_COOLDOWN_MS / 1000) };
}

// Vérifie le code le plus récent : 5 essais maximum, usage unique, 10 minutes.
export async function verifyCode(userId, code) {
  const clean = String(code ?? '').replace(/\s+/g, '');
  return withTransaction(async (conn) => {
    const [[row]] = await conn.query('SELECT * FROM login_otp_codes WHERE user_id = ? AND consumed_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1 FOR UPDATE', [userId, new Date()]);
    if (!row || row.attempts >= MAX_ATTEMPTS) return false;
    await conn.query('UPDATE login_otp_codes SET attempts = attempts + 1 WHERE id = ?', [row.id]);
    if (!/^\d{6}$/.test(clean) || !sameHash(row.code_hash, hashCode(userId, clean))) return false;
    await conn.query('UPDATE login_otp_codes SET consumed_at = ? WHERE id = ?', [new Date(), row.id]);
    return true;
  });
}
