-- Dernière activité de la session (alimentée par le client toutes les quelques minutes d'usage réel) :
-- sert à la déconnexion automatique après inactivité, contrôlée côté serveur au rafraîchissement.
ALTER TABLE refresh_tokens ADD COLUMN last_activity_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP;
