-- Liens publics TEMPORAIRES vers le PDF d'un document (pour WhatsApp). Le jeton n'est jamais stocké en clair : seule son empreinte SHA-256 l'est.
-- Lecture seule, expiration obligatoire, révocable ; le PDF est régénéré à chaque ouverture (jamais de copie figée du document).
CREATE TABLE document_share_links (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id    BIGINT UNSIGNED NOT NULL,
  doc_type      ENUM('quote','invoice','credit_note','sales_order','delivery_note') NOT NULL,
  doc_public_id CHAR(36) NOT NULL,
  token_hash    CHAR(64) NOT NULL,
  expires_at    DATETIME NOT NULL,
  revoked_at    DATETIME NULL,
  created_by    BIGINT UNSIGNED NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_access_at DATETIME NULL,
  access_count  INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_share_token (token_hash),
  KEY idx_share_doc (company_id, doc_type, doc_public_id),
  KEY idx_share_rate (company_id, created_at),
  CONSTRAINT fk_share_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
