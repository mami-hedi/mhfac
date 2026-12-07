# Phase 9AH — Relevés client et fournisseur en PDF et Excel

## Décisions
- Même route d'export que le CSV : `GET /client-balances/:id/statement/export` et `/supplier-balances/:id/statement/export`, avec `?format=pdf|xlsx|csv` (défaut csv, donc rien ne change pour l'existant). Mêmes filtres : devise, du, au.
- Les montants viennent de `statement()` (calcul serveur, DECIMAL) ; les rendus ne font que les mettre en forme.
- PDF : en-tête/pied de page de l'entreprise (mêmes modèles que les documents commerciaux), tiers, devise, période, solde initial, mouvements avec solde cumulé, totaux de la période, solde final (« Le client nous doit » / « Nous devons au fournisseur » / « Compte soldé »), pagination automatique.
- Excel : colonnes numériques et dates réelles (pas du texte), formats #,##0.000, ligne d'en-tête figée, cellules texte neutralisées contre l'injection de formules (=, +, -, @).
- Mention : « Relevé de gestion … ne constitue pas une pièce comptable certifiée » (aucune allégation de conformité).
- Droits : permission de lecture du module (invoice.read / purchase.read) ; isolation par company_id ; export tracé dans le journal (`*_statement.export`, avec le format).

## Base de données : aucune modification.

## Tests : tests/statement_export.test.js (3 scénarios : cohérence JSON/PDF/Excel + formules neutralisées, période vide, droits/isolation/format et plage invalides).
