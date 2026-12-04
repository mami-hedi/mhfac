// Outils communs aux imports CSV (clients, fournisseurs, articles).
export const chunk = (arr, n = 400) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

// Sérialise les imports d'une même entreprise : deux imports simultanés ne peuvent pas créer le même enregistrement.
export async function lockCompanyForImport(conn, companyId) {
  await conn.query('SELECT id FROM companies WHERE id = ? FOR UPDATE', [companyId]);
}

// Réponse commune. `valid` = nombre de nouvelles lignes importables (compatibilité avec l'ancien format).
export function importResult({ total, news, duplicates, errors, dryRun, created = 0, updated = 0 }) {
  return {
    total, valid: news, newCount: news, duplicateCount: duplicates.length, errorCount: errors.length,
    duplicates, errors, created, updated, ignored: dryRun ? duplicates.length : duplicates.length - updated, rejected: errors.length, dryRun,
  };
}
