-- Journal des erreurs serveur (5xx et erreurs de processus). Aucun corps de requête, aucun en-tête, aucun jeton : uniquement la route nettoyée, le message nettoyé et la pile.
-- Conservé 30 jours puis purgé automatiquement.
CREATE TABLE error_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source      ENUM('request','process') NOT NULL DEFAULT 'request',
  fingerprint CHAR(40) NOT NULL,
  method      VARCHAR(10) NULL,
  path        VARCHAR(255) NULL,
  status      SMALLINT UNSIGNED NULL,
  message     VARCHAR(500) NOT NULL,
  stack       TEXT NULL,
  company_id  BIGINT UNSIGNED NULL,
  user_id     BIGINT UNSIGNED NULL,
  ms          INT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_err_time (occurred_at),
  KEY idx_err_fp (fingerprint, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
