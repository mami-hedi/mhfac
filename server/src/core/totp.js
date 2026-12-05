// TOTP (RFC 6238) sans dépendance : HMAC-SHA1, 6 chiffres, pas de 30 s, tolérance ±1 pas. Secret chiffré au repos (AES-256-GCM).
import crypto from 'node:crypto';
import { env } from '../config/env.js';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const base32 = (buf) => { let bits = 0, v = 0, out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; };
export const unbase32 = (s) => { let bits = 0, v = 0; const out = []; for (const ch of String(s).replace(/[\s=]/g, '').toUpperCase()) { const i = B32.indexOf(ch); if (i < 0) throw new Error('base32'); v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); };

export const newSecret = () => base32(crypto.randomBytes(20));
const hotp = (key, counter) => {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(b).digest(); const o = h[19] & 15;
  return String(((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1_000_000).padStart(6, '0');
};
export const stepOf = (t = Date.now()) => Math.floor(t / 30_000);
// Retourne le pas valide (à mémoriser pour interdire le rejeu) ou null.
export function verifyTotp(secretB32, code, { lastStep = null, now = Date.now() } = {}) {
  if (!/^\d{6}$/.test(String(code ?? ''))) return null;
  const key = unbase32(secretB32); const cur = stepOf(now); const given = Buffer.from(String(code));
  for (const s of [cur - 1, cur, cur + 1]) {
    if (lastStep !== null && s <= Number(lastStep)) continue; // un code déjà utilisé (ou plus ancien) est refusé
    if (crypto.timingSafeEqual(Buffer.from(hotp(key, s)), given)) return s;
  }
  return null;
}
export const codeAt = (secretB32, t = Date.now()) => hotp(unbase32(secretB32), stepOf(t)); // tests uniquement

const encKey = () => crypto.createHash('sha256').update(`mhfac-totp:${env.TOTP_ENC_KEY ?? env.JWT_REFRESH_SECRET}`).digest();
export function encryptSecret(plain) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv); const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]); return [iv, c.getAuthTag(), ct].map((x) => x.toString('base64url')).join('.'); }
export function decryptSecret(blob) { const [iv, tag, ct] = String(blob).split('.').map((x) => Buffer.from(x, 'base64url')); const d = crypto.createDecipheriv('aes-256-gcm', encKey(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); }

export const newRecoveryCodes = (n = 8) => Array.from({ length: n }, () => { const r = base32(crypto.randomBytes(7)).slice(0, 10).toLowerCase(); return `${r.slice(0, 5)}-${r.slice(5)}`; });
export const normRecovery = (c) => String(c ?? '').trim().toLowerCase();
export const isRecoveryShape = (c) => /^[a-z2-7]{5}-[a-z2-7]{5}$/.test(normRecovery(c));
