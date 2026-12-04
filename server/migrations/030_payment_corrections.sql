-- Trace des corrections de montant d'un règlement (ex. retenue à la source oubliée après un règlement complet).
-- Le règlement n'est jamais supprimé : l'ancien montant, le nouveau, le motif et l'auteur sont conservés ici et dans le journal d'audit.
CREATE TABLE payment_corrections (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id    BIGINT UNSIGNED NOT NULL,
  direction     ENUM('sales','purchase') NOT NULL,
  payment_id    BIGINT UNSIGNED NOT NULL,
  invoice_id    BIGINT UNSIGNED NULL,
  old_amount    DECIMAL(15,3) NOT NULL,
  new_amount    DECIMAL(15,3) NOT NULL,
  reason        VARCHAR(255) NOT NULL,
  withholding_payment_id BIGINT UNSIGNED NULL,
  created_by    BIGINT UNSIGNED NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pc_payment (company_id, direction, payment_id),
  CONSTRAINT fk_pc_company FOREIGN KEY (company_id) REFERENCES companies (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
