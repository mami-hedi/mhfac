# Phase 9AE — Journal d'activité et recherche globale

## A. Journal d'activité
- `GET /api/v1/audit-logs` (filtres : utilisateur, période, module, action, texte ; pagination), `/audit-logs/filters`, `/audit-logs/export.csv` (tracé lui-même).
- Page **Administration > Journal d'activité** (permission `audit.read` : propriétaire et administrateur).
- Contenu : utilisateur, action, module, enregistrement (libellé lisible si connu), IP, détails. **Anciennes/nouvelles valeurs** ajoutées pour la modification des clients, fournisseurs et articles (`details.changes`).
- Les clés sensibles (mot de passe, jeton, secret, hash, TOTP, code de récupération) sont masquées à l'affichage.
- **Non modifiable** : aucune route d'écriture n'existe sur le journal (tests : POST/PUT/PATCH/DELETE refusés). TiDB ne gère pas les triggers : pour une garantie au niveau base, l'utilisateur SQL de l'application peut se voir retirer UPDATE/DELETE sur `audit_logs` (recommandation).
- Isolation : `company_id` de la session uniquement.
- Déploiement : la permission `audit.read` est créée par `npm run migrate:cloud` (synchronisation des rôles) — à relancer comme pour les migrations.

## F. Recherche globale
- `GET /api/v1/search?q=` (2 caractères min.) : clients (nom, téléphone, matricule, code), fournisseurs (nom, téléphone, code), articles (nom, SKU, code-barres), factures (numéro, nom du client). 8 résultats par groupe.
- Chaque groupe n'est interrogé que si l'utilisateur a la permission de lecture correspondante ; filtre par entreprise ; caractères joker échappés.
- Barre de l'en-tête : résultats groupés + pages, raccourci `/` ou Ctrl+K. Un résultat client/fournisseur/article ouvre la liste filtrée ; une facture ouvre sa fiche.
- Limite connue : la barre est masquée sur très petit écran (comme avant) ; une icône de recherche mobile reste à ajouter.

## Tests
`audit_log` (3), `global_search` (2).
