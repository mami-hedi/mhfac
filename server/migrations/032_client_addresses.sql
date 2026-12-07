-- Adresses de livraison multiples par client. L'adresse principale reste celle de la fiche client (clients.address) ;
-- cette table ne contient que les adresses SUPPLÉMENTAIRES (dépôts, chantiers, succursales…).
-- Les documents mémorisent l'adresse choisie par son identifiant ET par une copie figée (delivery_snapshot) :
-- modifier ou archiver une adresse plus tard ne change jamais un document déjà établi.
CREATE TABLE client_addresses (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id      CHAR(36)     NOT NULL,
  company_id     BIGINT UNSIGNED NOT NULL,
  client_id      BIGINT UNSIGNED NOT NULL,
  label          VARCHAR(100) NOT NULL,
  recipient_name VARCHAR(190) NULL,
  phone          VARCHAR(40)  NULL,
  address        VARCHAR(255) NOT NULL,
  governorate    VARCHAR(100) NULL,
  postal_code    VARCHAR(20)  NULL,
  instructions   VARCHAR(500) NULL,
  is_default     TINYINT(1)   NOT NULL DEFAULT 0,
  status         ENUM('active','archived') NOT NULL DEFAULT 'active',
  created_by     BIGINT UNSIGNED NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_client_addr_public (public_id),
  KEY idx_client_addr_client (company_id, client_id, status),
  CONSTRAINT fk_client_addr_company FOREIGN KEY (company_id) REFERENCES companies (id),
  CONSTRAINT fk_client_addr_client FOREIGN KEY (client_id) REFERENCES clients (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE quotes         ADD COLUMN delivery_address_id BIGINT UNSIGNED NULL, ADD COLUMN delivery_snapshot JSON NULL;
ALTER TABLE sales_orders   ADD COLUMN delivery_address_id BIGINT UNSIGNED NULL, ADD COLUMN delivery_snapshot JSON NULL;
ALTER TABLE invoices       ADD COLUMN delivery_address_id BIGINT UNSIGNED NULL, ADD COLUMN delivery_snapshot JSON NULL;
ALTER TABLE delivery_notes ADD COLUMN delivery_address_id BIGINT UNSIGNED NULL, ADD COLUMN delivery_snapshot JSON NULL;
