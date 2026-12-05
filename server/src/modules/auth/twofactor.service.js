// Double authentification TOTP : activation (secret + code de confirmation), codes de secours, désactivation, vérification à la connexion.
import { pool, withTransaction } from '../../config/db.js';
import { audit } from '../../core/audit.js';
import { sha256 } from '../../core/tokens.js';
import { verifyPassword } from '../../core/password.js';
import { HttpError } from '../../utils/httpError.js';
import { decryptSecret, encryptSecret, isRecoveryShape, newRecoveryCodes, newSecret, normRecovery, verifyTotp } from '../../core/totp.js';

const ISSUER = 'MHFac';
const getUser = async (id) => (await pool.query('SELECT * FROM users WHERE id = ?', [id]))[0][0];

export async function status(auth) {
  const u = await getUser(auth.userId);
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM user_recovery_codes WHERE user_id = ? AND used_at IS NULL', [u.id]);
  return { enabled: !!u.totp_enabled_at, enabledAt: u.totp_enabled_at, recoveryCodesLeft: Number(n) };
}

// Étape 1 : génère un secret (non actif tant que le code n'a pas été confirmé).
export async function setup(auth) {
  const u = await getUser(auth.userId);
  if (u.totp_enabled_at) throw new HttpError(409, 'TWO_FACTOR_ALREADY_ENABLED', 'La double authentification est déjà activée');
  const secret = newSecret();
  await pool.query('UPDATE users SET totp_secret = ?, totp_last_step = NULL WHERE id = ?', [encryptSecret(secret), u.id]);
  const label = `${ISSUER}:${encodeURIComponent(u.email)}`;
  return { secret, otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=${ISSUER}&algorithm=SHA1&digits=6&period=30` };
}

// Étape 2 : confirme avec un code valide ; renvoie les codes de secours UNE SEULE FOIS.
export async function enable(auth, { code }, ctx) {
  const u = await getUser(auth.userId);
  if (u.totp_enabled_at) throw new HttpError(409, 'TWO_FACTOR_ALREADY_ENABLED', 'La double authentification est déjà activée');
  if (!u.totp_secret) throw new HttpError(409, 'TWO_FACTOR_NOT_STARTED', "Commencez par générer la clé (étape 1)");
  const step = verifyTotp(decryptSecret(u.totp_secret), code);
  if (step === null) throw new HttpError(400, 'INVALID_TOTP', 'Code incorrect ou expiré');
  const codes = newRecoveryCodes();
  await withTransaction(async (conn) => {
    await conn.query('UPDATE users SET totp_enabled_at = UTC_TIMESTAMP(), totp_last_step = ? WHERE id = ?', [step, u.id]);
    await conn.query('DELETE FROM user_recovery_codes WHERE user_id = ?', [u.id]);
    for (const c of codes) await conn.query('INSERT INTO user_recovery_codes (user_id, code_hash) VALUES (?,?)', [u.id, sha256(c)]);
    await audit(conn, { companyId: auth.companyId, userId: u.id, action: 'auth.2fa_enabled', ip: ctx.ip });
  });
  return { recoveryCodes: codes };
}

export async function disable(auth, { password, code }, ctx) {
  const u = await getUser(auth.userId);
  if (!u.totp_enabled_at) throw new HttpError(409, 'TWO_FACTOR_NOT_ENABLED', "La double authentification n'est pas activée");
  if (!(await verifyPassword(password, u.password_hash))) throw new HttpError(400, 'WRONG_PASSWORD', 'Mot de passe incorrect');
  if (!(await checkSecondFactor(u, code))) throw new HttpError(400, 'INVALID_TOTP', 'Code incorrect ou expiré');
  await withTransaction(async (conn) => {
    await conn.query('UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?', [u.id]);
    await conn.query('DELETE FROM user_recovery_codes WHERE user_id = ?', [u.id]);
    await audit(conn, { companyId: auth.companyId, userId: u.id, action: 'auth.2fa_disabled', ip: ctx.ip });
  });
}

// Vérifie un code TOTP (avec protection contre le rejeu) OU un code de secours (usage unique). Retourne true/false.
export async function checkSecondFactor(user, code) {
  if (isRecoveryShape(code)) {
    const [r] = await pool.query('UPDATE user_recovery_codes SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND code_hash = ? AND used_at IS NULL', [user.id, sha256(normRecovery(code))]);
    return r.affectedRows === 1;
  }
  const step = verifyTotp(decryptSecret(user.totp_secret), String(code ?? '').replace(/\s/g, ''), { lastStep: user.totp_last_step });
  if (step === null) return false;
  // Mise à jour conditionnelle : deux connexions simultanées avec le même code → une seule réussit.
  const [r] = await pool.query('UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)', [step, user.id, step]);
  return r.affectedRows === 1;
}
