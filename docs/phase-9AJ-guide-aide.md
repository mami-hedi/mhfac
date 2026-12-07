# Phase 9AJ — Guide d'utilisation intégré + recherche mobile

## Contenu
Page « Aide et guides » (/help, /help/:slug), entrée de menu « Aide et guides » visible par tous les rôles. 8 guides : prise en main, clients et fournisseurs, devis et factures, achats, gestion des stocks, paiements et trésorerie, rapports et statistiques, fiscalité.

## Décisions
- Contenu statique dans `client/src/features/help/guides.js` (aucune donnée d'entreprise, aucun appel serveur, pas de stockage local) : modifiable sans toucher au code de la page.
- Chaque affirmation décrit une fonction existante de l'application ; les libellés de boutons ont été vérifiés dans le code. Rien n'est promis sur la conformité fiscale : le guide Fiscalité invite à valider avec le comptable et précise que la facturation électronique n'est pas active et qu'aucune facture n'est transmise à l'administration.
- Les raccourcis « Aller à » ne s'affichent que pour les pages auxquelles le rôle de l'utilisateur donne accès (mêmes permissions que le menu).
- Recherche plein texte (sans accents ni casse) dans tous les guides ; liens directs vers une section (#ancre).
- Responsive : liste des guides à gauche sur grand écran, liste déroulante sur téléphone ; lecture en une colonne.
- Recherche globale sur mobile : icône loupe dans l'en-tête qui ouvre le champ de recherche sous l'en-tête (se ferme à la navigation).

## Base de données / API : aucun changement.
