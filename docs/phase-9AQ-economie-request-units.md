# Phase 9AQ — Économie de Request Units TiDB

Constat (TiDB Metrics, 7 jours) : consommation de fond continue d'environ 20–45 RU/s depuis le 3 décembre (13,75 M RU au 9ᵉ jour), pas seulement lors des tests.

Cause probable dans le code : chaque onglet ouvert interroge la cloche toutes les minutes, et chaque appel déclenchait (toutes les 5 min) une analyse de l'entreprise (~10 requêtes).

Changements :
- Cloche : rafraîchissement toutes les 5 min, uniquement si l'onglet est visible (et à chaque retour sur l'onglet).
- Analyse à la demande : 1 passage / 15 min / entreprise (le planificateur horaire reste en place).
- Aucun impact sur l'inactivité de session (signal d'activité séparé) ni sur les droits.

Vérification : tests notifications 8/8, build client OK. À mesurer : graphique Request Units sur 48 h après déploiement.
