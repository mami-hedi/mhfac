# Phase 9AN — Double authentification (2FA) du super admin

## Ce qui existe déjà (aucun code modifié)
- 2FA par code à 6 chiffres (application d'authentification : Google Authenticator, Microsoft Authenticator, Authy…) + 8 codes de secours à usage unique.
- Activation : **Paramètres → Double authentification → Activer** (clé à saisir dans l'application, puis code de confirmation).
- `PLATFORM_ADMIN_REQUIRE_2FA=true` (variable Render) : l'espace `/platform` refuse (403 `TWO_FACTOR_REQUIRED`) tout super admin sans 2FA. Les entreprises et leurs utilisateurs ne sont PAS concernés.
- Protection contre le rejeu d'un même code ; désactivation = mot de passe + code.
- Test automatique : `tests/two_factor.test.js` (refus sans 2FA, accès avec 2FA).

## Procédure d'activation (dans cet ordre)
1. **(Seulement si la 2FA n'est PAS déjà activée sur le compte)** Render → Environment → ajouter `TOTP_ENC_KEY` = 32 caractères aléatoires minimum (gestionnaire de mots de passe). Cette clé chiffre les secrets 2FA en base. Si la 2FA est déjà activée, NE PAS l'ajouter : cela invaliderait le secret existant.
2. Se connecter avec le compte super admin → Paramètres → Double authentification → Activer.
3. Ajouter la clé dans l'application d'authentification, saisir le code, confirmer.
4. **Noter les 8 codes de secours** (affichés une seule fois) hors ligne : gestionnaire de mots de passe + copie papier.
5. Se déconnecter puis se reconnecter : le code doit être demandé. Tester aussi un code de secours (il sera consommé : en regénérer en désactivant/réactivant si besoin).
6. Seulement ensuite : Render → `PLATFORM_ADMIN_REQUIRE_2FA` = `true` → redéployer.
7. Vérifier que `/platform` s'ouvre toujours avec le compte super admin.

## Perte du téléphone ET des codes de secours (secours d'urgence)
Le super admin garde l'accès à l'application normale tant que la 2FA est active sur son compte ; sans le code il ne peut plus se connecter. Désactivation d'urgence, directement dans la base (console SQL de TiDB Cloud, accès réservé au propriétaire de la base) :

```sql
-- 1. Vérifier le compte visé (remplacer l'e-mail)
SELECT id, email, is_platform_admin, totp_enabled_at FROM users WHERE email = 'VOTRE_EMAIL_SUPER_ADMIN';
-- 2. Désactiver sa 2FA (remplacer l'id lu à l'étape 1)
UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ID_LU;
DELETE FROM user_recovery_codes WHERE user_id = ID_LU;
```
Ensuite : se reconnecter avec le mot de passe, réactiver la 2FA et noter de nouveaux codes. Si `PLATFORM_ADMIN_REQUIRE_2FA=true`, l'espace `/platform` reste fermé jusqu'à la réactivation (l'application normale reste accessible pour le faire).

## Bonnes pratiques
- Garder les codes de secours dans deux endroits distincts.
- Même pratique pour GitHub, Render, TiDB Cloud, Vercel et la messagerie qui reçoit les alertes.
- Un seul super admin = un seul point de défaillance : envisager un deuxième compte super admin (avec sa propre 2FA).
