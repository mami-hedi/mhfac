# Phase 9AF — Marges et rentabilité (marge BRUTE)

**Marge brute = ventes nettes HT − coût d'achat des marchandises vendues. Ce n'est pas un bénéfice net** : loyers, salaires, charges et autres frais ne sont pas déduits (l'application ne les enregistre pas ; aucun bénéfice net n'est affiché).

## Méthode de valorisation du coût (unique et documentée)
1. **Coût réel** (`stock`) : le CMUP appliqué par le stock au moment de la sortie — mouvement lié à la ligne de facture (sortie de stock à la facturation) ou aux bons de livraison validés de la facture/commande.
2. **Estimation** (`estimated`) : vente sans mouvement de stock → CMUP actuel de l'article, à défaut prix d'achat indicatif de la fiche. Toujours signalée « coût estimé ».
3. **Pas de coût** : services, lignes libres, article sans aucun coût → **marge non calculée** (jamais de coût inventé). Ces ventes sont affichées à part (« sans coût ») et le taux de marge n'est calculé que sur les ventes dont le coût est connu (taux de couverture affiché).

## Ventes nettes
Prix × quantité − remise de ligne − remise globale (répartie au prorata des lignes), HT, convertie dans la devise de l'entreprise (taux figé à l'émission). Seuls les documents **émis** comptent (brouillons et annulés exclus).

## Avoirs et retours
- Un **avoir** diminue les ventes nettes (au montant de l'avoir) ; la ligne d'avoir apparaît comme pièce négative.
- Un **retour client validé** remet la marchandise en stock au coût de sortie d'origine : ce coût est restitué (ligne « coût des retours restitué »). Un avoir sans retour physique ne restitue aucun coût.

## Écrans (menu Marges et rentabilité, droit `margin.read` : propriétaire, administrateur, comptable)
- Résumé : ventes, coût, marge brute, taux, couverture, évolution mensuelle et **comparaison avec la période précédente** (ou une période choisie).
- Par article (classement par marge, taux ou ventes → articles les plus rentables), par facture, détail **par ligne de vente** avec l'origine du coût. Export CSV (tracé dans le journal).
- API : `/margins/summary`, `/margins/products`, `/margins/invoices`, `/margins/invoices/:id`, `/margins/export.csv`. Isolation par `company_id` de la session.

## Déploiement
Aucune migration. Le droit `margin.read` est créé par `npm run migrate:cloud` (synchronisation des rôles).

## Limites
- Les marges historiques d'articles vendus avant l'activation du suivi de stock reposent sur l'estimation.
- Période limitée à 3 ans par requête.
