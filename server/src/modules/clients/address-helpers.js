// Adresses de livraison d'un client : résolution et copie figée pour les documents.
// L'adresse principale est celle de la fiche client (aucune ligne ici) ; deliveryAddressId absent ou null = adresse principale.
import { HttpError } from '../../utils/httpError.js';

export const addressSnapshot = (a) => ({
  id: a.public_id, label: a.label, recipientName: a.recipient_name ?? null, phone: a.phone ?? null, address: a.address,
  governorate: a.governorate ?? null, postalCode: a.postal_code ?? null, instructions: a.instructions ?? null,
});

/** Texte d'adresse sur une ligne, pour l'affichage et l'ancien champ delivery_address des bons de livraison. */
export const addressText = (s) => [s.address, [s.postalCode, s.governorate].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/**
 * Retrouve une adresse DE CE CLIENT dans l'entreprise de la session. null si aucune adresse choisie (= adresse principale).
 * @returns {Promise<{id:number, snapshot:object}|null>}
 */
export async function resolveDelivery(conn, companyId, clientId, publicAddressId) {
  if (!publicAddressId) return null;
  const [[a]] = await conn.query('SELECT * FROM client_addresses WHERE company_id = ? AND client_id = ? AND public_id = ?', [companyId, clientId, publicAddressId]);
  if (!a) throw new HttpError(422, 'UNKNOWN_REFERENCE', 'Adresse de livraison introuvable pour ce client');
  if (a.status !== 'active') throw new HttpError(422, 'ADDRESS_ARCHIVED', 'Cette adresse de livraison est archivée');
  return { id: a.id, snapshot: addressSnapshot(a) };
}

/** Copie l'adresse d'un document source (devis → commande, etc.) sur un document tout juste créé. */
export async function copyDelivery(conn, table, id, src) {
  if (!src?.delivery_address_id && !src?.delivery_snapshot) return;
  const snap = typeof src.delivery_snapshot === 'string' ? src.delivery_snapshot : JSON.stringify(src.delivery_snapshot);
  await conn.query(`UPDATE ${table} SET delivery_address_id = ?, delivery_snapshot = ? WHERE id = ?`, [src.delivery_address_id ?? null, snap ?? null, id]);
}
