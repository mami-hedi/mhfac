// Informations de l'éditeur et version des documents légaux : UN SEUL endroit à tenir à jour.
// Les champs vides (matricule fiscal, e-mail) ne sont simplement pas affichés : les renseigner dès qu'ils existent.
// Changer LEGAL_VERSION (et TERMS_VERSION dans server/src/config/legal.js) à chaque modification de fond des textes.
export const LEGAL_VERSION = '2026-12-08';
export const LEGAL_DATE = '8 décembre 2026';

export const PUBLISHER = {
  brand: 'MHFac',
  name: 'MH Digital Solution',
  holder: 'Hedi Mami',
  status: 'Entreprise individuelle (personne physique)',
  taxId: '',                                   // matricule fiscal : à renseigner
  address: 'Hammamet / Nabeul, Tunisie',       // adresse complète : à préciser
  whatsapp: '+216 58 146 177',
  whatsappUrl: 'https://wa.me/21658146177',
  email: '',                                   // e-mail de contact : à renseigner (pour les demandes liées aux données personnelles)
  site: 'https://mhfac.mh-digital-solution.com',
  courts: 'Nabeul',
};

// Prestataires techniques qui peuvent traiter des données (hors de Tunisie).
export const PROVIDERS = [
  ['Vercel Inc.', "hébergement de l'interface web (pages et fichiers de l'application)"],
  ['Render Services, Inc.', "hébergement du serveur de l'application (traitement des demandes)"],
  ['PingCAP (TiDB Cloud)', 'base de données : stockage de toutes les données saisies dans l’application'],
  ['Resend', "envoi des e-mails de l'application (confirmation d'adresse, invitations, rappels)"],
  ['GitHub, Inc.', 'sauvegardes quotidiennes chiffrées de la base, conservées 14 jours'],
];
