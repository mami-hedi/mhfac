# Phase 9AA — Backlog fonctionnel (réception, transfert, stock, WhatsApp, relances)

## 1. PDF du bon de réception
`GET /purchase-receipts/:id/pdf` (droit `purchase_receipt.read`). Fournisseur, entrepôt de réception, n° BL fournisseur, commande, véhicule, quantités reçues, observations, zones de signature. **Aucun prix.** Brouillon : « Brouillon (sans numéro) ». Bouton PDF dans l'écran des réceptions.

## 2. Transfert : adresses obligatoires
Validation d'un bon de transfert refusée (422 `WAREHOUSE_ADDRESS_REQUIRED`) si l'entrepôt d'origine **ou** de destination n'a pas d'adresse (espaces seuls = vide). Le brouillon reste libre. Aucun mouvement de stock tant que refusé. Entrées/prélèvements : pas d'exigence.

## 3. Stock insuffisant (BL, sorties)
Décision : on **garde le réglage de la société** (Paramètres → facturation → « Autoriser le stock négatif », autorisé par défaut). Les factures forcent l'autorisation (inchangé). Réglage désactivé → refus 409 `STOCK_INSUFFICIENT` avec un message qui indique où le modifier. Case à cocher ajoutée dans l'interface.

## 4. Lien PDF temporaire pour WhatsApp
- `POST /{invoices|credit-notes|quotes|orders|delivery-notes}/:id/share-link` `{days 1–30, défaut 7}` → `{url, expiresAt}` (droit d'écriture du document ; document numéroté/envoyable seulement ; 100 liens/h/société ; journal d'audit).
- `GET /…/:id/share-links` (historique : accès, expiration), `DELETE /…/:id/share-links` (révoque tous les liens actifs).
- Public : `GET /public/documents/:token` → PDF `inline`, sans connexion, 30 req/min/IP, `no-store`, `noindex`.
- Jeton 256 bits aléatoire, **stocké uniquement en SHA-256** ; le PDF est régénéré à chaque ouverture (jamais de copie figée) ; l'entreprise/document viennent de la base.
- Limite connue : toute personne qui possède le lien voit le PDF jusqu'à expiration/révocation (c'est le principe). Ne pas partager de lien longue durée pour des documents sensibles.
- Migration `026_document_share_links.sql`. Interface : case « Ajouter un lien de téléchargement du PDF » (durée au choix) dans la fenêtre WhatsApp.

## 5. Relances automatiques des factures impayées
- Réglage par société `reminders` : `auto` (**désactivé par défaut**), `firstAfterDays` (3), `repeatEveryDays` (7), `maxCount` (3 par épisode de retard). Interface : carte en haut de « Relances clients ».
- Destinataire : e-mail du client ; clients sans e-mail ignorés. Envoi 8 h–18 h (Tunis). Plafond 50 mails/h/société ; un échec n'est pas réessayé avant 24 h ; sociétés en essai/actif dont un utilisateur a confirmé son e-mail. Historique : mention « auto » (migration `027_reminders_auto.sql`).
- Déclenchement : planificateur interne toutes les heures (tant que le service est éveillé) **et** route externe `POST /api/v1/internal/run-reminders` avec `Authorization: Bearer <CRON_SECRET>`.
- **Variable Render optionnelle `CRON_SECRET`** (24 caractères minimum, à saisir uniquement dans Render, jamais dans Git). Sans elle la route n'existe pas (404). Un cron externe (cron-job.org, GitHub Actions, Better Stack) qui l'appelle chaque heure ouvrable réveille aussi le service gratuit.
- Limite : une seule instance API (verrou en mémoire) — vrai sur Render gratuit.

## Tests
`receipt_pdf_transfer_address.test.js`, `share_links.test.js`, `reminders_auto.test.js` ; `security.test.js` mis à jour. Suite : 263/263 sur MariaDB.
