# Phase 9AS — Code de connexion par e-mail (OTP) et appareils de confiance

## Principe
Après un mot de passe correct, MHFac envoie un code à 6 chiffres à l'adresse e-mail du compte. L'utilisateur le saisit pour terminer la connexion. Choix retenus : **tous les comptes**, avec option « Faire confiance à cet appareil pendant 30 jours ».

## Activation (important)
Variable Render **`LOGIN_EMAIL_OTP`** : `false` par défaut (aucun changement de comportement). Passer à `true` **seulement après** avoir vérifié que les e-mails partent (Resend). Retour arrière immédiat : remettre `false` dans Render (redémarrage automatique).

## Règles
- Code : 6 chiffres aléatoires (CSPRNG), valable 10 minutes, usage unique, 5 essais maximum, jamais stocké en clair (HMAC lié à l'utilisateur) ni écrit dans les journaux.
- Renvoi : au plus 1 e-mail par minute ; 5 codes par heure et par compte (puis erreur « trop de codes »). Un nouveau code invalide le précédent.
- Un code faux compte comme un échec de connexion (même verrouillage que le mot de passe : 5 échecs → 15 min).
- Si l'e-mail ne part pas : erreur 503 « le code n'a pas pu être envoyé », le code est annulé, la connexion reste impossible tant que l'envoi ne fonctionne pas (c'est volontaire : on n'ouvre pas de faille).
- Les comptes avec double authentification par application (TOTP) ne reçoivent pas de code e-mail : leur 2FA suffit.
- Inscription et acceptation d'invitation : pas de code (l'e-mail est déjà prouvé par le lien reçu).

## Appareils de confiance
- Case à cocher à la connexion → cookie `mhfac_td` (httpOnly, Secure en production, SameSite=Strict, 30 jours), jeton aléatoire haché en base (SHA-256), lié à l'utilisateur.
- 10 appareils maximum par compte (les plus anciens sont retirés).
- **Révoqués** automatiquement à chaque changement ou réinitialisation de mot de passe.
- Mentionné dans la politique de confidentialité (section cookies).

## Fichiers
Migration `034_login_email_otp.sql` (tables `login_otp_codes`, `trusted_devices`), `auth/login-otp.service.js`, `auth.service.js` (login), `auth.routes.js` (cookie), `auth.schemas.js`, `env.js`, page de connexion, `AuthContext`, texte légal, `tests/login_email_otp.test.js` (6 tests).

## Limites connues
- Pas encore d'écran « mes appareils de confiance » (la révocation se fait en changeant le mot de passe).
- Dépend de la délivrabilité de l'e-mail (Resend gratuit : 100 e-mails/jour) ; un code peut arriver dans les courriers indésirables.
- Un compte dont l'e-mail est inaccessible ne peut plus se connecter : prévoir une procédure de récupération côté support.
