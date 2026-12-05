# Phase 9AB — Audit sécurité & QA (29/11/2026)

Méthode : revue du code (auth, sessions, permissions, SQL, uploads, e-mails, endpoints publics, client), `npm audit`, tests offensifs automatisés. Suite : 271 tests verts sur MariaDB.

## Déjà solide (vérifié, rien à changer)
Requêtes SQL paramétrées ; entreprise toujours lue depuis le jeton + base ; permissions relues à chaque requête ; refresh token en rotation avec détection de réutilisation ; verrouillage de compte ; cookie httpOnly/SameSite strict ; uploads validés par le contenu ; export CSV protégé contre les formules ; montants en DECIMAL, surpaiement refusé, documents émis non modifiables ; envoi d'e-mails limité (compte confirmé, plafond horaire) ; aucun secret dans le dépôt.

## Failles corrigées
| # | Gravité | Problème | Correctif |
|---|---|---|---|
| 1 | Moyenne | Tri de liste avec `sort=constructor`/`__proto__` : fragment parasite dans le SQL (erreur 500, surface d'injection) | `orderBy` n'accepte que les clés propres de la liste blanche (`Object.hasOwn`) |
| 2 | Moyenne | Les journaux du serveur contenaient l'URL complète : le jeton d'un lien WhatsApp aurait été lisible dans les logs Render | URL nettoyée (`/public/documents/[jeton]`, `?token=`, `?password=`…) |
| 3 | Moyenne | Lien public WhatsApp resté valide après suspension de la société | Le lien exige une société active |
| 4 | Faible | Saut de ligne dans l'objet d'un e-mail (nom de société) → injection d'en-têtes | Objet nettoyé dans `sendMail` (tous fournisseurs) |
| 5 | Haute | Aucune protection si le mot de passe du super admin fuit | **Double authentification TOTP** (Google/Microsoft Authenticator, Authy) : secret chiffré AES-256-GCM, codes de secours hachés à usage unique, anti-rejeu, échecs comptés pour le verrouillage ; réglage Paramètres → Mon compte |
| 6 | Moyenne | Interface sans en-têtes de sécurité (clickjacking, XSS) | `client/vercel.json` : CSP stricte (testée dans Chromium), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS |
| 7 | Moyenne | Dépendances client vulnérables (follow-redirects) | `npm audit fix` (lockfile mis à jour) |

## À faire de ton côté (je ne peux pas le faire d'ici)
1. **Activer ta 2FA maintenant** (Paramètres → Mon compte → Double authentification), noter les 8 codes de secours hors ligne. Ensuite seulement, mettre `PLATFORM_ADMIN_REQUIRE_2FA=true` dans les variables Render : l'espace plateforme refusera tout compte sans 2FA. Option : `TOTP_ENC_KEY` (≥ 32 caractères aléatoires) pour chiffrer les secrets 2FA avec une clé dédiée ; à définir AVANT d'activer la 2FA (sinon les secrets sont chiffrés avec dérivation de `JWT_REFRESH_SECRET` et changer cette valeur les invaliderait).
2. **Passer le dépôt GitHub en privé** (capture du 18/11 : « Public ») et vérifier qu'aucun `.env` n'est suivi (`git ls-files | findstr .env`).
3. Dans Vercel, vérifier que `vercel.json` pointe bien sur `https://mhfac.onrender.com` (fichier livré avec cette URL).
4. Activer / vérifier les sauvegardes TiDB Cloud.

## Risques acceptés / connus
- L'inscription révèle qu'un e-mail existe déjà (`EMAIL_TAKEN`) : choix d'ergonomie ; limité par le plafond d'inscriptions par IP.
- Le verrouillage de compte après N échecs peut être utilisé pour gêner un utilisateur (déni de service ciblé) ; durée limitée.
- `uuid` (dépendance de `exceljs`) : alerte non exploitable ici (le défaut ne concerne que l'appel avec tampon fourni, que le code n'utilise pas).
- Un lien WhatsApp public est lisible par quiconque le possède jusqu'à expiration/révocation (par conception).
- Pas de mise à jour majeure forcée de `react-router`/`zod` (changements cassants) : à planifier avec tests.
