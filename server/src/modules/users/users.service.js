import { pool, withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { audit } from '../../core/audit.js';
import { assertLimit } from '../../core/plan.js';
import { newPublicId } from '../../core/ids.js';
import { clientUrl, sendMail } from '../../core/mailer.js';
import { randomToken, sha256 } from '../../core/tokens.js';
import { HttpError } from '../../utils/httpError.js';

// Regles de delegation : seul le proprietaire gere les administrateurs ; le role proprietaire n'est jamais attribuable.
function assertCanAssign(actorRole, targetRoleCode) {
  if (targetRoleCode === 'owner') throw new HttpError(422, 'ROLE_NOT_ASSIGNABLE', 'Le rôle propriétaire ne peut pas être attribué');
  if (targetRoleCode === 'admin' && actorRole !== 'owner') {
    throw new HttpError(403, 'FORBIDDEN', 'Seul le propriétaire peut attribuer le rôle administrateur');
  }
}
function assertCanManageTarget(actorRole, targetRole) {
  if (targetRole === 'owner') throw new HttpError(403, 'FORBIDDEN', 'Le propriétaire ne peut pas être modifié');
  if (targetRole === 'admin' && actorRole !== 'owner') throw new HttpError(403, 'FORBIDDEN', 'Seul le propriétaire peut gérer un administrateur');
}

async function roleByCode(conn, code) {
  const [[r]] = await conn.query('SELECT id, code FROM roles WHERE code = ?', [code]);
  if (!r) throw new HttpError(422, 'UNKNOWN_ROLE', 'Rôle inconnu');
  return r;
}

export async function listMembers(companyId) {
  const [rows] = await pool.query(
    `SELECT u.public_id, u.email, u.full_name, u.last_login_at, cm.status, cm.created_at, r.code AS role
       FROM company_members cm JOIN users u ON u.id = cm.user_id JOIN roles r ON r.id = cm.role_id
      WHERE cm.company_id = ? ORDER BY cm.created_at`,
    [companyId],
  );
  return rows.map((r) => ({ id: r.public_id, email: r.email, fullName: r.full_name, role: r.role, status: r.status, lastLoginAt: r.last_login_at, joinedAt: r.created_at }));
}

// Recherche d'un membre PAR entreprise : un id d'une autre entreprise donne 404 (pas 403, pas de fuite d'existence).
async function findMember(conn, companyId, userPublicId) {
  const [[m]] = await conn.query(
    `SELECT cm.id, cm.user_id, cm.status, r.code AS role FROM company_members cm
       JOIN users u ON u.id = cm.user_id JOIN roles r ON r.id = cm.role_id
      WHERE cm.company_id = ? AND u.public_id = ?`,
    [companyId, userPublicId],
  );
  if (!m) throw new HttpError(404, 'NOT_FOUND', 'Utilisateur introuvable');
  return m;
}

export async function changeRole(auth, userPublicId, roleCode, ip) {
  assertCanAssign(auth.role, roleCode);
  return withTransaction(async (conn) => {
    const m = await findMember(conn, auth.companyId, userPublicId);
    if (m.user_id === auth.userId) throw new HttpError(422, 'SELF_CHANGE', 'Vous ne pouvez pas modifier votre propre rôle');
    assertCanManageTarget(auth.role, m.role);
    const role = await roleByCode(conn, roleCode);
    await conn.query('UPDATE company_members SET role_id = ? WHERE id = ?', [role.id, m.id]);
    await audit(conn, { companyId: auth.companyId, userId: auth.userId, action: 'user.role_changed', entityType: 'user', entityId: m.user_id, ip, meta: { from: m.role, to: roleCode } });
  });
}

export async function setStatus(auth, userPublicId, status, ip) {
  return withTransaction(async (conn) => {
    const m = await findMember(conn, auth.companyId, userPublicId);
    if (m.user_id === auth.userId) throw new HttpError(422, 'SELF_CHANGE', 'Vous ne pouvez pas vous désactiver vous-même');
    assertCanManageTarget(auth.role, m.role);
    if (status === 'active' && m.status !== 'active') await assertLimit(conn, auth.companyId, 'users');
    await conn.query('UPDATE company_members SET status = ? WHERE id = ?', [status, m.id]);
    if (status === 'disabled') {
      await conn.query('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND company_id = ? AND revoked_at IS NULL', [new Date(), m.user_id, auth.companyId]);
    }
    await audit(conn, { companyId: auth.companyId, userId: auth.userId, action: `user.${status === 'disabled' ? 'disabled' : 'enabled'}`, entityType: 'user', entityId: m.user_id, ip });
  });
}

export async function createInvitation(auth, { email, roleCode }, ip) {
  assertCanAssign(auth.role, roleCode);
  return withTransaction(async (conn) => {
    const role = await roleByCode(conn, roleCode);
    const [[member]] = await conn.query(
      `SELECT cm.status FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = ? AND u.email = ?`,
      [auth.companyId, email],
    );
    if (member?.status === 'active') throw new HttpError(409, 'ALREADY_MEMBER', 'Cette personne est déjà membre');

    await conn.query('UPDATE invitations SET revoked_at = ? WHERE company_id = ? AND email = ? AND accepted_at IS NULL AND revoked_at IS NULL', [new Date(), auth.companyId, email]);
    await assertLimit(conn, auth.companyId, 'users');
    const raw = randomToken();
    const publicId = newPublicId();
    const expires = new Date(Date.now() + 7 * 86_400_000);
    await conn.query(
      'INSERT INTO invitations (public_id, company_id, email, role_id, token_hash, invited_by, expires_at) VALUES (?,?,?,?,?,?,?)',
      [publicId, auth.companyId, email, role.id, sha256(raw), auth.userId, expires],
    );
    const [[company]] = await conn.query('SELECT name FROM companies WHERE id = ?', [auth.companyId]);
    await sendMail({
      to: email,
      subject: `Invitation à rejoindre ${company.name} sur MHFac`,
      text: `Vous êtes invité(e) à rejoindre ${company.name} sur MHFac.\nAcceptez l'invitation : ${clientUrl(`/accept-invitation?token=${raw}`)}\n(valable 7 jours)`,
    });
    await audit(conn, { companyId: auth.companyId, userId: auth.userId, action: 'user.invited', entityType: 'invitation', entityId: publicId, ip, meta: { role: roleCode } });
    // Sans SMTP (mode console, hors production), on renvoie le lien pour pouvoir l'utiliser en developpement.
    const acceptUrl = env.MAIL_PROVIDER === 'console' && !env.isProd ? clientUrl(`/accept-invitation?token=${raw}`) : undefined;
    return { id: publicId, email, role: roleCode, expiresAt: expires, acceptUrl };
  });
}

export async function listInvitations(companyId) {
  const [rows] = await pool.query(
    `SELECT i.public_id, i.email, i.expires_at, i.created_at, r.code AS role FROM invitations i JOIN roles r ON r.id = i.role_id
      WHERE i.company_id = ? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ? ORDER BY i.created_at DESC`,
    [companyId, new Date()],
  );
  return rows.map((r) => ({ id: r.public_id, email: r.email, role: r.role, expiresAt: r.expires_at, createdAt: r.created_at }));
}

export async function revokeInvitation(auth, publicId, ip) {
  const [res] = await pool.query(
    'UPDATE invitations SET revoked_at = ? WHERE company_id = ? AND public_id = ? AND accepted_at IS NULL AND revoked_at IS NULL',
    [new Date(), auth.companyId, publicId],
  );
  if (!res.affectedRows) throw new HttpError(404, 'NOT_FOUND', 'Invitation introuvable');
  await audit(null, { companyId: auth.companyId, userId: auth.userId, action: 'user.invitation_revoked', entityType: 'invitation', entityId: publicId, ip });
}

export async function listRoles() {
  const [rows] = await pool.query('SELECT code, name FROM roles ORDER BY id');
  return rows;
}

// ---------------------------------------------------------------------------------------------
// Sessions, historique des connexions, réinitialisation du mot de passe par un administrateur.
// Aucun jeton, mot de passe ni donnée sensible n'est exposé : navigateur résumé, adresse IP partiellement masquée.
// ---------------------------------------------------------------------------------------------
const device = (ua = '') => {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Système inconnu';
  return `${browser} · ${os}`;
};
const maskIp = (ip) => { if (!ip) return null; if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}:…`; const p = ip.split('.'); return p.length === 4 ? `${p[0]}.${p[1]}.${p[2]}.•••` : ip; };

// Une session = une famille de jetons ; sa ligne « courante » est le jeton non révoqué et non expiré.
export async function listSessions(auth) {
  const [rows] = await pool.query(
    `SELECT t.family_id, t.user_agent, t.ip, t.created_at, t.last_activity_at, u.public_id AS user_pid, u.full_name, u.email,
            (SELECT MIN(f.created_at) FROM refresh_tokens f WHERE f.family_id = t.family_id) AS started_at
       FROM refresh_tokens t JOIN users u ON u.id = t.user_id
      WHERE t.company_id = ? AND t.revoked_at IS NULL AND t.expires_at > ? ORDER BY t.last_activity_at DESC`,
    [auth.companyId, new Date()],
  );
  return rows.map((r) => ({ id: r.family_id, userId: r.user_pid, userName: r.full_name, email: r.email, device: device(r.user_agent ?? ''), ip: maskIp(r.ip),
    startedAt: r.started_at, lastActivityAt: r.last_activity_at ?? r.created_at }));
}

async function revokeFamilies(conn, auth, where, args, action, meta, ip, targetUserId) {
  const [res] = await conn.query(`UPDATE refresh_tokens SET revoked_at = ? WHERE company_id = ? AND revoked_at IS NULL AND ${where}`, [new Date(), auth.companyId, ...args]);
  await audit(conn, { companyId: auth.companyId, userId: auth.userId, action, entityType: 'user', entityId: targetUserId ?? null, ip, meta: { ...meta, sessions: res.affectedRows } });
  return res.affectedRows;
}

export async function revokeSession(auth, familyId, ip) {
  return withTransaction(async (conn) => {
    const [[t]] = await conn.query('SELECT user_id FROM refresh_tokens WHERE family_id = ? AND company_id = ? LIMIT 1', [familyId, auth.companyId]);
    if (!t) throw new HttpError(404, 'NOT_FOUND', 'Session introuvable');
    const [[m]] = await conn.query('SELECT r.code AS role FROM company_members cm JOIN roles r ON r.id = cm.role_id WHERE cm.user_id = ? AND cm.company_id = ?', [t.user_id, auth.companyId]);
    if (m && t.user_id !== auth.userId) assertCanManageTarget(auth.role, m.role);
    await revokeFamilies(conn, auth, 'family_id = ?', [familyId], 'session.revoked', {}, ip, t.user_id);
  });
}

export async function revokeUserSessions(auth, userPublicId, ip) {
  return withTransaction(async (conn) => {
    const m = await findMember(conn, auth.companyId, userPublicId);
    if (m.user_id !== auth.userId) assertCanManageTarget(auth.role, m.role);
    return revokeFamilies(conn, auth, 'user_id = ?', [m.user_id], 'session.revoked_all', {}, ip, m.user_id);
  });
}

// Historique : connexions réussies de l'entreprise + tentatives échouées / comptes verrouillés de ses membres.
export async function loginHistory(auth, { page, limit, userId }) {
  const where = "a.action IN ('auth.login','auth.login_failed','auth.account_locked','auth.login_blocked','auth.session_idle_expired') AND (a.company_id = ? OR a.user_id IN (SELECT user_id FROM company_members WHERE company_id = ?))";
  const args = [auth.companyId, auth.companyId];
  let extra = ''; if (userId) { extra = ' AND u.public_id = ?'; args.push(userId); }
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ${where}${extra}`, args);
  const [rows] = await pool.query(`SELECT a.created_at, a.action, a.ip, u.public_id AS user_pid, u.full_name, u.email FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ${where}${extra} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]);
  const label = { 'auth.login': 'Connexion réussie', 'auth.login_failed': 'Échec de connexion', 'auth.account_locked': 'Compte verrouillé (trop d\'essais)', 'auth.login_blocked': 'Connexion refusée (compte verrouillé)', 'auth.session_idle_expired': 'Session fermée (inactivité)' };
  return { data: rows.map((r) => ({ at: r.created_at, userId: r.user_pid, userName: r.full_name, email: r.email, event: r.action, label: label[r.action], success: r.action === 'auth.login', ip: maskIp(r.ip) })),
    meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

// Réinitialisation déclenchée par un administrateur : un lien temporaire à usage unique est envoyé PAR E-MAIL à l'utilisateur.
// L'administrateur ne voit jamais le lien ni aucun mot de passe ; l'ancien mot de passe reste valable jusqu'à ce que l'utilisateur en choisisse un nouveau.
export async function requestPasswordReset(auth, userPublicId, ip) {
  const m = await withTransaction(async (conn) => {
    const m = await findMember(conn, auth.companyId, userPublicId);
    if (m.user_id === auth.userId) throw new HttpError(422, 'SELF_CHANGE', 'Pour votre propre compte, utilisez « Mot de passe oublié » ou « Changer le mot de passe »');
    assertCanManageTarget(auth.role, m.role);
    if (m.status !== 'active') throw new HttpError(422, 'USER_DISABLED', 'Cet utilisateur est désactivé');
    const [[recent]] = await conn.query("SELECT COUNT(*) AS n FROM email_tokens WHERE user_id = ? AND type = 'password_reset' AND created_at > ?", [m.user_id, new Date(Date.now() - 3_600_000)]);
    if (recent.n >= 3) throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Trop de demandes pour cet utilisateur : réessayez dans une heure');
    return m;
  });
  const [[user]] = await pool.query('SELECT id, email, full_name FROM users WHERE id = ?', [m.user_id]);
  const raw = randomToken();
  await withTransaction(async (conn) => {
    await conn.query("UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND type = 'password_reset' AND used_at IS NULL", [new Date(), user.id]); // un seul lien valable à la fois
    await conn.query("INSERT INTO email_tokens (user_id, type, token_hash, expires_at) VALUES (?, 'password_reset', ?, ?)", [user.id, sha256(raw), new Date(Date.now() + 2 * 3_600_000)]);
    await audit(conn, { companyId: auth.companyId, userId: auth.userId, action: 'user.password_reset_requested', entityType: 'user', entityId: user.id, ip });
  });
  try {
    await sendMail({ to: user.email, subject: 'MHFac : réinitialisation de votre mot de passe',
      text: `Un administrateur de votre entreprise a demandé la réinitialisation de votre mot de passe.\nChoisissez-en un nouveau : ${clientUrl(`/reset-password?token=${raw}`)}\n(lien à usage unique, valable 2 h ; ignorez ce message si vous ne l'attendiez pas)` });
  } catch (e) {
    await pool.query("UPDATE email_tokens SET used_at = ? WHERE token_hash = ?", [new Date(), sha256(raw)]);
    throw new HttpError(502, 'MAIL_FAILED', 'L\'e-mail n\'a pas pu être envoyé : vérifiez la configuration d\'envoi puis réessayez');
  }
  return { email: user.email.replace(/^(.).*(@.*)$/, '$1•••$2') };
}
