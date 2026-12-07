# 9AL — Alerte « nouveau compte client » (propriétaire de la plateforme)

Quand un client crée un compte (`POST /auth/register-company`), le propriétaire de la plateforme reçoit un e-mail : société, matricule fiscal, responsable, e-mail, offre, date (heure de Tunis), IP. Aucun mot de passe ni jeton dans le message.

- Destinataire : `PLATFORM_ALERT_EMAIL`, sinon `ALERT_EMAIL`, sinon l'e-mail de contact des coordonnées bancaires. Aucun des trois : pas d'alerte.
- Envoi après validation de la transaction, « best-effort » : une panne d'e-mail n'empêche jamais l'inscription.
- Même mécanisme que l'alerte de déclaration de virement (`notifyPlatformOwner`).
- Tests : `new_account_alert.test.js`.
- Variable à renseigner sur Render : `PLATFORM_ALERT_EMAIL` (votre adresse).
