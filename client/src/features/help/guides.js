// Contenu du guide d'utilisation intégré. Texte statique (aucune donnée de l'entreprise). Blocs : { p } paragraphe, { steps } étapes numérotées,
// { tip } astuce, { warn } point d'attention. `links` : pages de l'application (affichées seulement si l'utilisateur y a accès).
export const GUIDES = [
  {
    slug: 'prise-en-main', title: 'Prise en main', icon: 'Rocket',
    summary: 'Configurer votre entreprise et émettre votre première facture en quelques minutes.',
    sections: [
      { title: 'Les 5 premières étapes', blocks: [
        { steps: [
          'Ouvrez Paramètres et renseignez l\'identité de l\'entreprise : raison sociale, matricule fiscal, adresse, coordonnées bancaires, logo.',
          'Vérifiez les taux de TVA (menu Taux de TVA) : 7 %, 13 % et 19 % sont à activer selon votre activité.',
          'Créez vos clients, vos fournisseurs et vos articles, un par un ou par import CSV.',
          'Créez un devis, ou directement une facture, puis émettez-la.',
          'Enregistrez le paiement reçu : la facture passe à « Partiellement payée » puis « Payée » automatiquement.',
        ] },
        { tip: 'Le bouton « Nouveau » en haut de l\'écran crée un devis, une facture, un client, un article ou un paiement en un clic.' },
      ], links: [{ label: 'Paramètres', path: '/settings' }, { label: 'Taux de TVA', path: '/settings/taxes' }, { label: 'Clients', path: '/clients' }, { label: 'Articles', path: '/products' }] },
      { title: 'Se repérer dans l\'application', blocks: [
        { p: 'Le menu de gauche regroupe : Général (tableau de bord, rapports, marges), Commerce (ventes, achats, paiements, trésorerie, retenue à la source), Données (clients, fournisseurs, articles, stock, projets) et Administration (utilisateurs, sécurité, journal, taxes, paramètres, abonnement). Vous ne voyez que les entrées auxquelles votre rôle donne accès.' },
        { p: 'La recherche en haut de l\'écran (touche « / » ou Ctrl+K) retrouve un client, un article ou une facture par nom, référence, code-barres ou numéro.' },
        { p: 'Sur téléphone, le menu s\'ouvre avec le bouton en haut à gauche ; les tableaux se font défiler horizontalement.' },
      ] },
      { title: 'Utilisateurs, rôles et sécurité', blocks: [
        { p: 'Dans Utilisateurs et rôles, invitez vos collaborateurs par e-mail et attribuez-leur un rôle (propriétaire, administrateur, comptable, etc.). Chaque rôle a des droits précis : lecture seule, création, validation, suppression.' },
        { p: 'Dans Sécurité et sessions, vous voyez les sessions actives, l\'historique des connexions, et vous réglez la déconnexion automatique après inactivité (60 minutes par défaut).' },
        { p: 'Pour qu\'un collaborateur change de mot de passe, utilisez « Réinitialiser le mot de passe » : il reçoit un lien à usage unique par e-mail. Vous ne voyez jamais son mot de passe.' },
        { warn: 'Une personne qui quitte l\'entreprise : désactivez son compte puis fermez ses sessions.' },
      ], links: [{ label: 'Utilisateurs et rôles', path: '/users' }, { label: 'Sécurité et sessions', path: '/security' }, { label: 'Journal d\'activité', path: '/audit' }] },
    ],
  },
  {
    slug: 'clients-fournisseurs', title: 'Clients et fournisseurs', icon: 'Users',
    summary: 'Fiches, import CSV, plusieurs adresses de livraison, soldes et relevés de compte.',
    sections: [
      { title: 'Créer et retrouver une fiche', blocks: [
        { p: 'Clients et Fournisseurs : bouton « Nouveau ». Le nom suffit pour commencer ; ajoutez le matricule fiscal, l\'adresse, le délai de paiement et la devise pour que les documents soient pré-remplis. Un client peut aussi être créé à la volée depuis un devis ou une facture (« + Nouveau client »).' },
        { p: 'Archiver une fiche la masque des listes sans toucher à son historique. La suppression n\'est possible que si aucun document n\'y est lié.' },
      ], links: [{ label: 'Clients', path: '/clients' }, { label: 'Fournisseurs', path: '/suppliers' }] },
      { title: 'Importer depuis un fichier CSV', blocks: [
        { steps: ['Cliquez « Importer » et choisissez votre fichier CSV.', 'MHFac l\'analyse sans rien enregistrer : il classe les lignes en nouvelles, doublons et erreurs.', 'Vérifiez le résumé, cochez si besoin « mettre à jour les doublons », puis confirmez.', 'Téléchargez le rapport pour corriger les lignes en erreur et les réimporter.'] },
        { tip: 'Un doublon est détecté par matricule fiscal ; à défaut, par nom + téléphone. Les lignes correctes sont importées même si d\'autres sont en erreur.' },
      ] },
      { title: 'Plusieurs adresses de livraison (clients)', blocks: [
        { p: 'L\'adresse de la fiche reste l\'adresse principale. Cliquez l\'icône repère sur la ligne du client pour ajouter des adresses supplémentaires : libellé, destinataire, téléphone, consignes, adresse par défaut.' },
        { p: 'Sur un devis, une commande, une facture ou un bon de livraison, choisissez l\'adresse dans la liste « Adresse de livraison ». Elle est recopiée sur le document : la modifier plus tard ne change pas les documents déjà établis.' },
      ] },
      { title: 'Soldes et relevés de compte', blocks: [
        { p: 'Créances clients et Soldes fournisseurs montrent ce qui est dû. Ouvrez un tiers pour voir son relevé : solde initial, factures, avoirs, règlements et solde cumulé, avec filtre par devise et par période.' },
        { p: 'Le relevé s\'exporte en PDF, en Excel ou en CSV. C\'est un document de gestion, pas une pièce comptable certifiée.' },
      ], links: [{ label: 'Créances clients', path: '/sales/balances' }, { label: 'Soldes fournisseurs', path: '/purchases/balances' }, { label: 'Relances clients', path: '/sales/reminders' }] },
    ],
  },
  {
    slug: 'devis-factures', title: 'Devis et factures', icon: 'FileText',
    summary: 'Du devis à la facture payée : commandes, bons de livraison, avoirs, factures récurrentes.',
    sections: [
      { title: 'Le circuit de vente', blocks: [
        { p: 'Vous pouvez aller vite (devis → facture, ou facture directe) ou suivre le circuit complet : Devis → Commande client → Bon de livraison → Facture.' },
        { steps: ['Créez un devis : client, lignes (articles ou lignes libres), remises, délai de validité. Envoyez-le par e-mail ou téléchargez le PDF.', 'Quand le client accepte, convertissez le devis en facture (ou en commande).', 'La facture reste en brouillon, modifiable, jusqu\'à son émission.', 'Émettez la facture : elle reçoit son numéro séquentiel et n\'est plus modifiable.'] },
        { warn: 'Une facture émise n\'est jamais modifiée en silence. Pour la corriger, créez un avoir.' },
      ], links: [{ label: 'Devis', path: '/sales/quotes' }, { label: 'Commandes client', path: '/sales/orders' }, { label: 'Factures', path: '/sales/invoices' }] },
      { title: 'Lignes, remises, devises', blocks: [
        { p: 'Chaque ligne a sa quantité, son prix, sa remise et son taux de TVA. Une remise globale peut s\'ajouter. Tous les totaux sont calculés par le serveur : ce que vous voyez à l\'écran est ce qui sera sur le PDF.' },
        { p: 'Pour une facture en devise étrangère, le taux de change est fixé à l\'émission et ne change plus ensuite.' },
        { tip: 'Les services (prestations) ne génèrent pas de bon de livraison et ne bougent pas le stock.' },
      ] },
      { title: 'Bons de livraison, avoirs, récurrence', blocks: [
        { p: 'Un bon de livraison se crée depuis une commande ; sa validation sort les articles du stock. Pour une vente sans bon de livraison, cochez « sortie de stock » sur la facture : le stock ne sort jamais deux fois.' },
        { p: 'Un avoir annule ou corrige tout ou partie d\'une facture émise. Un bon de retour remet les articles en stock si la marchandise revient.' },
        { p: 'Une facture récurrente (abonnement, loyer…) est générée automatiquement selon la fréquence choisie.' },
        { p: 'Les modèles de PDF (logo, couleur d\'accent, conditions générales, signature et cachet) se règlent dans Paramètres.' },
      ], links: [{ label: 'Bons de livraison', path: '/sales/delivery-notes' }, { label: 'Avoirs', path: '/sales/credit-notes' }, { label: 'Factures récurrentes', path: '/sales/recurring' }] },
    ],
  },
  {
    slug: 'achats', title: 'Achats', icon: 'ShoppingBag',
    summary: 'Commandes fournisseur, réceptions, factures d\'achat, retours et règlements.',
    sections: [
      { title: 'Le circuit d\'achat', blocks: [
        { steps: ['Créez un bon de commande fournisseur.', 'À l\'arrivée de la marchandise, créez un bon de réception : le stock augmente.', 'Enregistrez la facture d\'achat du fournisseur (vous pouvez aussi la scanner).', 'Réglez-la, en une ou plusieurs fois : le solde fournisseur se met à jour.'] },
        { tip: 'Les prix d\'achat saisis alimentent le coût moyen pondéré (CMUP) utilisé pour la valorisation du stock et le calcul des marges.' },
      ], links: [{ label: 'Bons de commande', path: '/purchases/orders' }, { label: 'Bons de réception', path: '/purchases/receipts' }, { label: 'Factures d\'achat', path: '/purchases/invoices' }, { label: 'Scanner une facture', path: '/purchases/scan' }] },
      { title: 'Retours, avoirs et règlements', blocks: [
        { p: 'Un retour fournisseur fait sortir les articles du stock ; l\'avoir fournisseur corrige la facture d\'achat. Les règlements fournisseur s\'enregistrent par facture, avec plusieurs moyens de paiement possibles.' },
        { p: 'Soldes fournisseurs donne, pour chacun, ce que vous devez et l\'historique de vos achats.' },
      ], links: [{ label: 'Retours fournisseur', path: '/purchases/returns' }, { label: 'Avoirs fournisseur', path: '/purchases/credit-notes' }, { label: 'Règlements fournisseur', path: '/purchases/payments' }] },
    ],
  },
  {
    slug: 'stocks', title: 'Gestion des stocks', icon: 'Boxes',
    summary: 'Entrepôts, mouvements, transferts, inventaires, alertes et valorisation.',
    sections: [
      { title: 'Comment le stock bouge', blocks: [
        { p: 'Le stock augmente par les bons de réception, les bons d\'entrée et les retours clients ; il diminue par les bons de livraison validés, les factures avec « sortie de stock », les bons de sortie, les prélèvements et les retours fournisseurs.' },
        { p: 'Mouvements de stock garde l\'historique complet : date, quantité, document d\'origine. Rien n\'est modifié en silence.' },
        { warn: 'Les services et les lignes libres ne touchent jamais au stock.' },
      ], links: [{ label: 'Inventaire', path: '/stock/inventory' }, { label: 'Mouvements de stock', path: '/stock/movements' }] },
      { title: 'Plusieurs entrepôts et transferts', blocks: [
        { p: 'Créez vos dépôts dans Entrepôts. Un bon de transfert déplace des articles d\'un dépôt à l\'autre sans changer le stock total.' },
      ], links: [{ label: 'Entrepôts', path: '/stock/warehouses' }, { label: 'Bons de transfert', path: '/stock/transfers' }] },
      { title: 'Inventaire physique, alertes, valorisation', blocks: [
        { steps: ['Créez une fiche d\'inventaire pour un dépôt.', 'Saisissez les quantités comptées.', 'Validez : les écarts génèrent des mouvements de régularisation tracés.'] },
        { p: 'Définissez un stock minimum (seuil d\'alerte) par article pour être alerté. Le menu « À réapprovisionner » liste les articles sous leur seuil et prépare un brouillon de commande fournisseur (rien n\'est envoyé tant que vous ne confirmez pas). « Valorisation du stock » donne la valeur de votre stock au coût moyen pondéré, par entrepôt et par catégorie. Sur une fiche d\'inventaire, la valeur des écarts (manquants et surplus) est affichée.' },
        { warn: 'Numéros de série, lots, dates de péremption et produits composés (kits) ne sont pas gérés pour le moment.' },
      ], links: [{ label: 'Fiches d\'inventaire', path: '/stock/sheets' }, { label: 'Valorisation du stock', path: '/stock/valuation' }, { label: 'À réapprovisionner', path: '/stock/reorder' }, { label: 'Articles', path: '/products' }] },
    ],
  },
  {
    slug: 'paiements-tresorerie', title: 'Paiements et trésorerie', icon: 'Landmark',
    summary: 'Encaisser, rapprocher, suivre vos comptes, chèques et traites.',
    sections: [
      { title: 'Encaisser une facture', blocks: [
        { steps: ['Ouvrez la facture et cliquez « Enregistrer un règlement » (ou allez dans Paiements).', 'Choisissez le mode (espèces, virement, chèque, carte, traite…), le compte et la date.', 'Indiquez le montant : un paiement partiel est possible, et plusieurs moyens peuvent se cumuler sur une même facture.', 'Le statut de la facture se met à jour tout seul.'] },
        { p: 'Une retenue à la source peut être enregistrée avec le paiement : elle est comptée comme réglée sans entrée d\'argent.' },
      ], links: [{ label: 'Paiements', path: '/payments' }, { label: 'Relances clients', path: '/sales/reminders' }] },
      { title: 'Comptes, transactions, chèques et traites', blocks: [
        { p: 'Comptes liste vos caisses et banques avec leur solde ; chaque encaissement ou règlement y crée une transaction. Chèques & traites suit les effets à encaisser ou à payer, avec leurs échéances.' },
        { tip: 'Les soldes sont recalculés à partir des transactions : vérifiez-les régulièrement avec vos relevés bancaires.' },
      ], links: [{ label: 'Comptes', path: '/treasury/accounts' }, { label: 'Transactions', path: '/treasury/transactions' }, { label: 'Chèques & traites', path: '/treasury/cheques' }] },
    ],
  },
  {
    slug: 'rapports', title: 'Rapports et statistiques', icon: 'BarChart3',
    summary: 'Chiffre d\'affaires, créances, marges, exports et journal d\'activité.',
    sections: [
      { title: 'Rapports', blocks: [
        { p: 'Rapports et statistiques propose des rapports prêts à l\'emploi : choisissez un rapport, réglez la période et les filtres (client, fournisseur, article), puis consultez le tableau, ses totaux et, quand il y en a, le graphique. Les rapports s\'exportent.' },
        { p: 'Le tableau de bord donne l\'essentiel d\'un coup d\'œil sur la période de votre choix : évolution du chiffre d\'affaires, ventes par client, factures payées et impayées, meilleurs produits et services, dépenses par catégorie.' },
      ], links: [{ label: 'Rapports et statistiques', path: '/reports' }, { label: 'Tableau de bord', path: '/' }] },
      { title: 'Marges et rentabilité', blocks: [
        { p: 'Marges et rentabilité calcule la marge brute par facture, par article et par période : prix de vente moins coût réel de sortie de stock. Les avoirs viennent en déduction du chiffre d\'affaires.' },
        { warn: 'Services et lignes libres n\'ont pas de coût : leur chiffre d\'affaires est affiché « sans coût » et ne compte pas comme marge. Un coût « estimé » (basé sur le coût actuel) est signalé comme tel.' },
      ], links: [{ label: 'Marges et rentabilité', path: '/margins' }] },
      { title: 'Journal d\'activité', blocks: [
        { p: 'Le journal d\'activité retrace qui a fait quoi et quand (création, modification, émission, paiement, connexion…) avec filtres et export CSV. Il est en lecture seule : personne ne peut le modifier.' },
      ], links: [{ label: 'Journal d\'activité', path: '/audit' }] },
    ],
  },
  {
    slug: 'fiscalite', title: 'Fiscalité', icon: 'Percent',
    summary: 'TVA, retenue à la source, timbre fiscal, FODEC, numérotation et avoirs.',
    sections: [
      { title: 'TVA, timbre et FODEC', blocks: [
        { p: 'Les taux de TVA (7 %, 13 %, 19 %…) se gèrent dans Taux de TVA : activez ceux qui s\'appliquent à votre activité et choisissez le taux de chaque ligne ou article.' },
        { p: 'Le timbre fiscal s\'applique aux documents concernés selon vos paramètres (case « Appliquer le timbre fiscal » sur la facture). Le FODEC se coche ligne par ligne pour les articles concernés lorsqu\'il est activé dans les paramètres.' },
        { warn: 'Vérifiez avec votre comptable quels taux, timbre et FODEC s\'appliquent à votre situation : MHFac applique les paramètres que vous choisissez.' },
      ], links: [{ label: 'Taux de TVA', path: '/settings/taxes' }, { label: 'Paramètres', path: '/settings' }] },
      { title: 'Retenue à la source', blocks: [
        { p: 'Le taux de retenue se règle sur la facture (calculé sur le montant TTC) ou par défaut dans les paramètres. À l\'encaissement, la retenue est enregistrée avec le paiement ; les menus RS Ventes et RS Achats / Autres en gardent la liste pour votre suivi.' },
      ], links: [{ label: 'RS Ventes', path: '/withholdings/sales' }, { label: 'RS Achats / Autres', path: '/withholdings/purchases' }] },
      { title: 'Numérotation, mentions légales, avoirs', blocks: [
        { p: 'Les factures reçoivent un numéro automatique et séquentiel à l\'émission ; le format se règle dans Paramètres. Les mentions de l\'entreprise (matricule fiscal, registre de commerce, adresse) figurent sur les PDF.' },
        { p: 'Une facture émise ne se modifie pas : on l\'annule ou la corrige par un avoir, qui garde la trace complète.' },
        { warn: 'MHFac ne transmet aucune facture à une plateforme de l\'administration. La facturation électronique est une fonction prévue, pas encore disponible : ne la considérez pas comme active.' },
      ] },
    ],
  },
];
