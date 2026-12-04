import { pool } from '../config/db.js';

// Ne jamais passer de mot de passe ou de jeton dans meta.
export async function audit(conn, { companyId = null, userId = null, action, entityType = null, entityId = null, ip = null, meta = null }) {
  await (conn ?? pool).query(
    'INSERT INTO audit_logs (company_id, user_id, action, entity_type, entity_id, ip, meta) VALUES (?,?,?,?,?,?,?)',
    [companyId, userId, action, entityType, entityId === null ? null : String(entityId), ip, meta ? JSON.stringify(meta) : null],
  );
}

// Anciennes/nouvelles valeurs : ne garde que les champs réellement modifiés (jamais de secret : n'appeler qu'avec des champs métier).
export function diffChanges(before, after, keys) {
  const out = {};
  for (const k of keys) {
    const b = before?.[k] ?? null; const a = after?.[k] ?? null;
    if (String(b ?? '') !== String(a ?? '')) out[k] = { from: b, to: a };
  }
  return out;
}
