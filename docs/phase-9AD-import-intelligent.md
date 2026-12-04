# Phase 9AD — Import CSV intelligent (articles, clients, fournisseurs)

## Problème
L'aperçu ne comparait pas avec la base ; la confirmation était « tout ou rien » (« Import annulé : lignes en doublon »).

## Comportement
Chaque ligne est classée : **nouvelle** (importée) · **doublon** (ignorée) · **incorrecte** (rejetée avec le motif). Plus aucune annulation globale.
- Aperçu (`dryRun`) : compare avec la base de l'entreprise (requêtes groupées) → totaux nouvelles / doublons / incorrectes.
- Résultat : `created`, `updated`, `ignored`, `rejected` + listes `duplicates` et `errors` (rapport CSV téléchargeable côté interface).
- Formats CSV, noms de colonnes et limites (1000 lignes, 900 Ko) inchangés. `skipInvalid` reste accepté mais n'a plus d'effet.

## Règles de doublon (par entreprise uniquement)
- **Articles** : SKU (si renseigné) ou code-barres (si renseigné). Le nom n'est jamais un critère. SKU et code-barres pointant vers deux articles différents → ligne incorrecte (conflit).
- **Clients / fournisseurs** : matricule fiscal ; à défaut, même nom ET même téléphone. Le code est généré automatiquement (non importé).
- Doublons internes au fichier : la première ligne gagne, les suivantes sont signalées.

## Mise à jour (option)
`updateExisting: true`, proposée uniquement après double confirmation. Seules les colonnes renseignées sont appliquées. Jamais modifiés : SKU, matricule fiscal, code, statut, type d'article, suivi de stock (aucun effet sur le stock). Audit `product.import_update`.

## Concurrence
Verrou de l'entreprise (`companies ... FOR UPDATE`) pendant l'écriture + contrôle de doublon refait à l'insertion : deux imports simultanés ne dupliquent rien (testé).

## Fichiers
server/src/core/import-helpers.js (nouveau), modules/parties/parties.js, modules/products/products.routes.js, client masterdata/shared.jsx, tests/import_smart.test.js (nouveau), tests/masterdata.test.js (adapté : « tout ou rien » supprimé).
Aucune migration.
