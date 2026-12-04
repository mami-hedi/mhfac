# Phase 9AC — Surveillance, retenue après règlement complet, services sans BL

## 1. Surveillance
- **Journal des erreurs** : toute erreur 500 et toute erreur de processus (unhandledRejection / uncaughtException) est enregistrée dans `error_logs` (migration 029). Les messages sont nettoyés (valeurs entre guillemets, e-mails, jetons, UUID masqués) ; aucun corps de requête ni donnée métier. Regroupement par empreinte (type d'erreur + route). Purge automatique à 30 jours.
- **Alerte e-mail** : variable Render `ALERT_EMAIL` (optionnelle). Une alerte par type d'erreur et par heure au maximum (mémoire d'une seule instance).
- **Page** : Administration plateforme > « Erreurs » (lecture seule, bouton « Vider le journal » tracé dans l'audit).
- **Santé** : `GET /api/v1/health` (vérifie la base ; 503 si KO ou > 5 s) et `GET /api/v1/health/live` (processus seul).
- **Alerte si l'API tombe** : une API arrêtée ne peut pas s'alerter elle-même. Il faut un moniteur externe gratuit (UptimeRobot, BetterStack…) : type HTTP(s), URL `https://mhfac.onrender.com/api/v1/health`, intervalle 5 min, alerte e-mail. Avantage : ce ping empêche aussi la mise en veille de Render gratuit (attention au quota de 750 h/mois).

## 2. Retenue à la source après règlement complet
- Le bouton reste disponible sur une facture soldée ou partiellement payée.
- Total réglé (paiements + retenue) ≤ TTC. Si la retenue dépasse le solde, le serveur répond `WITHHOLDING_EXCEEDS_BALANCE` avec l'excédent et les règlements corrigeables ; l'utilisateur choisit le règlement à réduire (`correctPaymentId`) et l'interface l'explique clairement.
- La réduction est tracée (`payment_corrections`, migration 030), refusée si la ligne de trésorerie est rapprochée. La facture n'est pas modifiée.

## 3. Services sans bon de livraison
- C'est le **type de l'article** qui décide. Un service n'apparaît jamais sur un BL ni dans un mouvement de stock.
- Facture : service seul → bouton remplacé par « Les services ne nécessitent pas de bon de livraison » ; mixte → BL des seules lignes produit.
- Commande : lignes service exclues de l'avancement de livraison (statut « Sans livraison (services) » si tout est service) ; création/modification d'un BL avec une ligne service refusée (`SERVICE_NOT_DELIVERABLE`) ; la fenêtre BL n'affiche que les produits.
- Les produits non suivis en stock et les lignes libres restent livrables. Les BL existants ne sont pas modifiés.
- Pas d'alerte de stock pour un service.

## Tests
`error_journal`, `withholding_after_full_payment`, `services_no_delivery`.
