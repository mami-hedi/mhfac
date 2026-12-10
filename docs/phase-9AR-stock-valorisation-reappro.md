# Phase 9AR — Stock : valorisation, réapprovisionnement, écarts d'inventaire valorisés

## Constat avant travaux
L'écran Inventaire affichait déjà la valeur totale du stock et la valeur par article (coût moyen pondéré). Il manquait la vue d'ensemble (par entrepôt, par catégorie, plus grosses valeurs), aucune aide au réapprovisionnement (le seuil d'alerte ne servait qu'à notifier) et les fiches d'inventaire n'indiquaient pas la valeur des écarts.

## 1. Valorisation du stock — `GET /stock/valuation` (droit `stock.read`), écran « Valorisation du stock »
- Valeur totale, nombre d'articles, par entrepôt, par catégorie, 10 plus grosses valeurs.
- Alertes de qualité : articles en stock sans coût (valeur sous-estimée) et articles en stock négatif.
- Même périmètre que l'Inventaire (articles actifs, de type produit, suivis en stock) : le total est identique (vérifié par test).
- Le coût moyen est global par article : la valeur d'un entrepôt = quantité de l'entrepôt × coût moyen de l'article. Pas de valorisation à une date passée.

## 2. À réapprovisionner — `GET /stock/reorder` (droit `stock.read`), écran « À réapprovisionner »
- Articles dont le stock est ≤ seuil d'alerte.
- Quantité suggérée = 2 × seuil − stock − déjà commandé, arrondie à l'unité supérieure (modifiable à l'écran).
- « Déjà commandé » = lignes de commandes fournisseur **confirmées** moins les réceptions validées (les brouillons et les commandes annulées ne comptent pas).
- Fournisseur proposé = fournisseur actif du document d'achat (commande ou facture non annulée) le plus récent contenant l'article ; sinon l'utilisateur choisit.
- Le bouton crée un **brouillon** de commande fournisseur via la route existante `POST /purchase-orders` (droit `purchase.write`, prix = prix d'achat de l'article). Rien n'est confirmé ni envoyé.
- Aucune migration : le seuil et le fournisseur habituel (déduit de l'historique) suffisent. Un seuil unique par article reste la règle ; pas de stock maximum.

## 3. Écarts d'inventaire valorisés
- Les fiches (`GET /stock/counts/:id`) ajoutent par ligne : `unitCost`, `differenceValue`, `appliedQuantity`, et `valuation` { manquants, surplus, net, estimé }.
- Brouillon : estimation au coût moyen du jour (recalculée à chaque enregistrement du comptage).
- Validée : valeur réellement enregistrée, lue dans les mouvements d'inventaire (coût appliqué à la validation).
- Champs existants inchangés ; les articles non comptés ne sont pas inclus.

## Aide
Le guide Stock affirmait que numéros de série, lots, dates de péremption et kits étaient gérés : c'était inexact. Texte corrigé (« ne sont pas gérés pour le moment ») et liens ajoutés vers les nouveaux écrans.

## Tests
`tests/stock_valuation_reorder.test.js` (3 tests : valorisation + isolation, réapprovisionnement avec « déjà commandé », écarts valorisés brouillon puis validé). Suites stock, purchase_stock_entry, fuzz, isolation, permissions, security : vertes. Build client OK ; écrans vérifiés dans un navigateur sur données d'essai, y compris la création d'un brouillon de commande.
