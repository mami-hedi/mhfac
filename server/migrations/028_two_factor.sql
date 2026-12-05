-- Double authentification (TOTP, RFC 6238) : secret chiffré (AES-256-GCM), jamais en clair ; codes de secours stockés hachés (SHA-256), à usage unique.
ALTER TABLE users ADD COLUMN totp_secret VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN totp_enabled_at DATETIME NULL;
ALTER TABLE users ADD COLUMN totp_last_step BIGINT NULL;
CREATE TABLE user_recovery_codes (
  id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id   BIGINT UNSIGNED NOT NULL,
  code_hash CHAR(64) NOT NULL,
  used_at   DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recovery_hash (user_id, code_hash),
  CONSTRAINT fk_recovery_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
