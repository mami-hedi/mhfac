// Contenu éditorial de la page d'accueil, partagé entre l'interface (LandingPage.jsx) et la génération du HTML statique
// lu par les moteurs de recherche et les assistants IA (vite.config.js). Données pures : aucun JSX, aucun import.

export const FAQ = [
  { g: "Sécurité et protection des données", q: [
    ["Mes données professionnelles sont-elles sécurisées ?", "Oui. MHFac met en œuvre des mesures de sécurité pour protéger vos informations professionnelles. Chaque entreprise dispose d'un espace de données isolé afin de garantir la confidentialité de ses informations."],
    ["Qui peut accéder aux données de mon entreprise ?", "Seuls les utilisateurs autorisés peuvent accéder aux informations de votre entreprise. MHFac propose une gestion des rôles et des permissions permettant de contrôler les accès selon les responsabilités de chaque utilisateur."],
    ["Mes données sont-elles chiffrées ?", "Les échanges entre votre navigateur et la plateforme sont chiffrés (HTTPS) et les mots de passe sont stockés sous forme hachée, jamais en clair."],
    ["L'accès à mon compte est-il sécurisé ?", "Oui. L'accès est protégé par identifiant et mot de passe, avec verrouillage temporaire après des tentatives répétées et sessions sécurisées. Chaque action sensible est journalisée."],
  ]},
  { g: "Sauvegardes et récupération des données", q: [
    ["Mes données sont-elles sauvegardées automatiquement ?", "MHFac fournit des outils de sauvegarde et de restauration de la base de données, utilisés par MH Digital Solution pour l'exploitation de la plateforme. Contactez-nous pour connaître les modalités applicables à votre offre."],
    ["Que se passe-t-il si je perds mes données ou si un incident survient ?", "MHFac dispose de mécanismes de restauration permettant de récupérer les données à partir des sauvegardes disponibles, selon la nature de l'incident."],
    ["Puis-je récupérer mes données après une suppression accidentelle ?", "Contactez notre équipe d'assistance dès que possible. Nous étudierons les possibilités de récupération en fonction de la situation et des sauvegardes disponibles."],
  ]},
  { g: "Hébergement et disponibilité", q: [
    ["Où sont hébergées mes données ?", "MHFac repose sur une infrastructure d'hébergement destinée à assurer le fonctionnement et la protection de la plateforme ainsi que de vos données professionnelles."],
    ["MHFac est-il accessible à tout moment ?", "MHFac est conçu pour offrir une disponibilité continue. La plateforme dépend néanmoins de la maintenance technique et des éventuels incidents affectant l'infrastructure ou les connexions Internet."],
    ["Que faire si je rencontre un problème de connexion ?", "Vérifiez votre connexion Internet et réessayez. Si le problème persiste, contactez notre équipe d'assistance afin d'obtenir de l'aide."],
  ]},
  { g: "Assistance et accompagnement", q: [
    ["Comment contacter l'assistance MHFac ?", "Notre équipe est disponible pour vous accompagner dans l'utilisation de MHFac, répondre à vos questions et vous aider en cas de difficulté technique."],
    ["Proposez-vous une assistance en cas de problème technique ?", "Oui. Notre équipe peut vous accompagner dans l'identification et la résolution des problèmes techniques liés à l'utilisation de la plateforme."],
    ["Est-il possible de bénéficier d'une formation ?", "Oui. Un accompagnement à la prise en main de MHFac peut vous aider à maîtriser les différentes fonctionnalités : ventes, achats, facturation, trésorerie, gestion des clients, fournisseurs et stocks."],
    ["Puis-je utiliser MHFac sur plusieurs appareils ?", "MHFac est accessible depuis un navigateur Internet. Vous pouvez ainsi consulter votre espace professionnel depuis les appareils compatibles disposant d'une connexion Internet."],
  ]},
  { g: "Abonnement et utilisation", q: [
    ["Mes données sont-elles conservées si mon abonnement expire ?", "À la fin de l'essai ou de la période payée, l'application passe en lecture seule : vos données restent consultables et exportables, et tout est réactivé dès la confirmation de votre paiement."],
    ["MHFac convient-il aux petites et moyennes entreprises ?", "Oui. MHFac est conçu pour accompagner les commerçants, entrepreneurs et PME dans la gestion quotidienne de leur activité, en centralisant leurs opérations commerciales et administratives au sein d'une seule plateforme."],
    ["Comment payer mon abonnement ?", "Par virement bancaire : après l'essai gratuit de 14 jours, vous voyez nos coordonnées bancaires et le montant dans l'application, effectuez le virement puis le déclarez. L'abonnement est activé après vérification de la réception du virement. Aucun paiement en ligne n'est demandé."],
    ["La facturation électronique est-elle disponible ?", "Pas encore : ce module sera disponible bientôt. En attendant, MHFac émet des factures numérotées et figées, imprimables en PDF, que vous pouvez utiliser dans votre procédure habituelle."],
    ["Puis-je obtenir une démonstration avant de m'abonner ?", "Vous pouvez créer votre entreprise et essayer MHFac gratuitement pendant 14 jours, ou contacter notre équipe sur WhatsApp pour une démonstration en direct."],
  ]},
];

export const FEATURES = [
  { t: "Devis", d: "Créez, envoyez et suivez l'acceptation, puis convertissez en facture en un clic." },
  { t: "Factures & avoirs", d: "Numérotation automatique, TVA tunisienne, timbre fiscal et avoirs liés à la facture d'origine." },
  { t: "Achats & fournisseurs", d: "Commandes, factures fournisseurs et scan automatique des documents." },
  { t: "Stock multi-entrepôts", d: "Inventaire, bons d'entrée, de prélèvement et de transfert, fiches d'inventaire." },
  { t: "Paiements & trésorerie", d: "Comptes, transactions, chèques et traites suivis en temps réel." },
  { t: "Retenue à la source", d: "RS ventes et achats gérées nativement, y compris la retenue enregistrée après émission." },
  { t: "Facturation électronique", d: "Module en préparation, bientôt disponible." },
  { t: "Rapports & exports", d: "Tableau de bord, statistiques et exports CSV, Excel, PDF." },
];

export const FALLBACK_PLANS = [
  { code: "decouverte", n: "Découverte", priced: false, cur: "TND", s: "Pour essayer MHFac", p: "Sur demande", y: null, f: [["1 utilisateur", 1], ["10 factures / mois", 1], ["1 entrepôt", 1], ["5 scans de factures / mois", 1], ["Scan de factures fournisseur", 1], ["Facturation électronique (bientôt)", 0], ["Export des rapports", 0]] },
  { code: "auto_entrepreneur", n: "Auto-entrepreneur", priced: true, cur: "TND", s: "Pour une activité individuelle", p: "31", y: "310 TND / an (2 mois offerts)", f: [["1 utilisateur", 1], ["50 factures / mois", 1], ["1 entrepôt", 1], ["30 scans de factures / mois", 1], ["Scan de factures fournisseur", 1], ["Export des rapports (CSV, Excel, PDF)", 1], ["Facturation électronique (bientôt)", 0]] },
  { code: "pro", n: "Pro", priced: true, cur: "TND", s: "L'offre standard MHFac", p: "56", y: "560 TND / an (2 mois offerts)", hot: true, f: [["5 utilisateurs", 1], ["300 factures / mois", 1], ["3 entrepôts", 1], ["150 scans de factures / mois", 1], ["Facturation électronique (bientôt)", 0], ["Scan de factures fournisseur", 1], ["Export des rapports (CSV, Excel, PDF)", 1]] },
  { code: "business", n: "Business", priced: true, cur: "TND", s: "Pour une entreprise multi-utilisateurs", p: "129", y: "1 290 TND / an (2 mois offerts)", f: [["25 utilisateurs", 1], ["Factures illimitées", 1], ["10 entrepôts", 1], ["1 000 scans de factures / mois", 1], ["Exports illimités", 1], ["Facturation électronique (bientôt)", 0], ["Scan de factures fournisseur", 1]] },
];
