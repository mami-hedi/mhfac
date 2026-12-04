# Diagnostic — mission globale MHFac (4 déc. 2026)
Méthode : lecture du code + vérification. Statuts : ✅ existe et conservé · 🟡 partiel · ❌ absent. Aucun bug n'est déclaré sans reproduction ; les points « à tester » seront couverts par des tests avant toute modification.

## Fonctionnalités demandées
| Réf | Sujet | État constaté (preuve) | Action | Prio |
|---|---|---|---|---|
| A | Journal d'activité | 🟡 `audit_logs` alimentée partout (utilisateur, action, entité, IP, meta). Aucune page ni API de consultation (seul l'historique par document existe). Pas d'anciennes/nouvelles valeurs systématiques. Non modifiable via l'API (aucune route d'écriture). | API lecture seule + filtres (utilisateur, période, module, action) + page ; trigger SQL anti-UPDATE/DELETE | Haute |
| B | Marges / rentabilité | ❌ aucun rapport de marge. Données disponibles : CMUP par article (`product_stock.avg_cost`), `unit_cost` des mouvements de stock. Services et articles sans coût = marge non calculable (jamais inventée). | Rapport marge par article / ligne / facture / période / évolution, avoirs déduits, libellé « marge brute » | Haute |
| C | Solde dû par client | ✅ `/sales/balances` : total, échu, tranches 1-30/31-60/61-90/90+, avances, avoirs pris en compte | Conserver ; vérifier par test la cohérence (scénario 1) | — |
| D | Relevé client | 🟡 relevé détaillé avec solde cumulé et filtre période, export CSV. PDF et Excel absents | Ajouter PDF + Excel au relevé client et fournisseur | Moyenne |
| E | Dettes fournisseurs | ✅ `/purchases/balances` + relevé (même moteur) | Conserver ; test scénario 2 | — |
| F | Recherche globale | 🟡 barre dans l'en-tête, mais recherche de **pages** seulement | Recherche données : clients (nom, tél., MF), fournisseurs, articles (nom, SKU, code-barres), factures (n°, client) ; permissions + company_id | Haute |
| G | Guide d'utilisation | ❌ | Page Aide responsive, 8 guides | Moyenne |
| H | Suivi des connexions | 🟡 `last_login_at` visible dans Utilisateurs ; `refresh_tokens` stocke IP/user-agent/dates mais aucune vue ; pas d'historique des connexions ni de révocation de session | Vue sessions actives par utilisateur + révocation + historique de connexions (via audit) | Moyenne |
| I | Réinitialisation par l'admin | 🟡 « mot de passe oublié » par e-mail existe pour l'utilisateur lui-même ; l'admin ne peut pas la déclencher | Route admin `POST /users/:id/password-reset` (lien unique, révoque les sessions, audit) | Moyenne |
| J | Plusieurs adresses de livraison | ❌ une seule adresse (`clients.address`) | Table `client_addresses` + sélection sur BL/commande/facture | Moyenne |

## Sécurité / fiabilité
| Réf | Sujet | État | Action |
|---|---|---|---|
| 6A/B | Isolation, permissions | ✅ tests `isolation`, `authz`, `permissions`, `security*` (route non protégée = test rouge) | Étendre aux nouvelles routes |
| 6C | Sessions | 🟡 jeton d'accès 15 min + refresh rotatif avec détection de réutilisation (serveur). **Pas de déconnexion automatique après inactivité** ni d'avertissement | Inactivité configurable + avertissement + invalidation serveur |
| 6D | Sauvegardes | Non vérifiables depuis ce poste (TiDB Cloud) | Contrôle manuel recommandé, jamais sur la production |
| 6E | Dépendances | À exécuter : `npm audit` | Lancer et rapporter |
| 7 | Notification de paiement | ✅ `payment_received` (encaissement manuel) créée par le scan de notifications, réglable par utilisateur ; sans intégration bancaire | Conserver ; ajouter un test dédié si absent |

## Scénarios de cohérence (5)
1 factures/clients, 2 achats/fournisseurs, 4 ventes/stock, 5 paiements/trésorerie, 6 avoirs, 7 annulations, 10 concurrence : couverts par des suites existantes (`balances`, `purchases`, `direct_logistics`, `treasury`, `returns`, `concurrency`). Scénarios **8 (rapports ↔ opérations)** et **9 (traçabilité)** : tests croisés à écrire — aucun bug confirmé à ce stade.

## Exclus (inchangés)
API publique, facturation électronique, refonte de l'import (livrée séparément), tarifs personnalisés.

## Ordre de réalisation
A (journal) → F (recherche) → B (marges) → H+I (sessions, reset admin) → 6C (inactivité) → D (PDF/Excel) → J (adresses) → G (guide) → tests 8/9 + npm audit → rapport final.
