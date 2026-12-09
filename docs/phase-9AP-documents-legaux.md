# Phase 9AP — Documents légaux et acceptation à l'inscription

## Livré
- Pages publiques : `/legal/cgu` (conditions générales d'utilisation et de vente), `/legal/confidentialite`, `/legal/mentions-legales`. Liens dans le pied de page de la page d'accueil et dans le formulaire d'inscription.
- Inscription : case obligatoire « J'ai lu et j'accepte… » (y compris l'hébergement par des prestataires hors de Tunisie). Le serveur refuse l'inscription sans `acceptTerms: true` et enregistre `users.terms_version` + `users.terms_accepted_at` (migration 033, colonnes facultatives, aucune donnée modifiée).
- Les comptes créés avant cette phase ont ces colonnes à NULL (non redemandé automatiquement).
- Textes : brouillons rédigés d'après le fonctionnement réel de MHFac (essai, lecture seule à l'expiration, paiement par virement, aucun remboursement, sauvegardes 14 jours, cookies/stockage techniques seulement). **À faire relire par un juriste tunisien avant l'ouverture commerciale.**

## À renseigner par l'éditeur (fichier unique : `client/src/pages/legal/legalInfo.js`)
- `taxId` (matricule fiscal) — non affiché tant qu'il est vide.
- `email` (adresse de contact pour les demandes liées aux données personnelles) — non affiché tant qu'il est vide.
- `address` : préciser l'adresse complète si souhaité.
- `courts` : tribunaux compétents (par défaut Nabeul).
Quand le texte change sur le fond : modifier `LEGAL_VERSION` / `LEGAL_DATE` (legalInfo.js) ET `TERMS_VERSION` (server/src/config/legal.js).

## Formalités à accomplir hors du code (loi n° 2004-63)
1. **Déclaration préalable auprès de l'INPDP** du traitement de données personnelles (article 7).
2. **Autorisation de l'INPDP pour le transfert de données à l'étranger** (articles 47 à 52 ; sanction de l'article 90 en cas de transfert sans autorisation) : les données sont hébergées chez TiDB Cloud, Render, Vercel, Resend et GitHub, hors de Tunisie.
3. Un projet de nouvelle loi est en discussion au Parlement (février 2026) : revoir les textes quand il sera voté.
Ces points sont à confirmer avec un juriste ou directement auprès de l'INPDP (inpdp.nat.tn).

## Tests
`tests/terms_acceptance.test.js` (refus sans acceptation, enregistrement de la version et de la date) ; les tests d'inscription existants envoient `acceptTerms: true`.

## Sources consultées
Loi organique n° 2004-63 du 27 juillet 2004 (synthèse DLA Piper « Data protection in Tunisia » ; Business News, 27/02/2026 pour l'état du projet de nouvelle loi).
