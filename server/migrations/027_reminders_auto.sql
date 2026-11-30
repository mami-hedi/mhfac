-- Relances automatiques : le journal distingue les relances envoyées par un utilisateur (manual) de celles envoyées par le planificateur (auto).
ALTER TABLE payment_reminders ADD COLUMN source ENUM('manual','auto') NOT NULL DEFAULT 'manual';
