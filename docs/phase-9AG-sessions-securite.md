# Phase 9AG — Sessions, connexions, réinitialisation admin, inactivité

## Décisions
- Session = famille de refresh tokens (`refresh_tokens.family_id`). Fermer une session révoque la famille ; l'accès JWT déjà émis reste valable ≤ 15 min (limite connue).
- Inactivité : délai par entreprise (`settings.security.idleTimeoutMinutes`, défaut 60, 0 = désactivé, 5–480). Le client signale l'activité réelle (POST /auth/activity, au plus toutes les 4 min) ; le serveur refuse le refresh (401 `SESSION_IDLE`) si dernière activité + délai + 5 min de tolérance est dépassée.
- Réinitialisation par l'admin : e-mail avec lien à usage unique (2 h) envoyé à l'utilisateur ; l'admin ne voit jamais de mot de passe ni de lien. Limite 3/heure/utilisateur. Impossible sur soi-même, sur le propriétaire (si admin), ou hors entreprise. Révoque les sessions à l'utilisation du lien.
- Audit : `session.revoked`, `auth.session_idle_expired`, `user.password_reset_requested`.

## Base de données
Migration 031 : `refresh_tokens.last_activity_at` (ajout non destructif).

## API (permission user.write)
GET /users/sessions · DELETE /users/sessions/:id · GET /users/login-history · POST /users/:id/revoke-sessions · POST /users/:id/password-reset · POST /auth/activity (cookie).

## Interface
Page « Sécurité et sessions » (/security), boutons sur la page Utilisateurs, avertissement 60 s avant déconnexion, message sur la page de connexion.

## Tests
tests/sessions_security.test.js (5 scénarios).
