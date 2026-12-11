-- Acceptation des conditions générales et de la politique de confidentialité à l'inscription (preuve du consentement).
-- Colonnes facultatives : les comptes existants (créés avant les documents légaux) restent à NULL ; aucune donnée n'est modifiée ni supprimée.
-- Deux ALTER séparés : TiDB refuse qu'un même ALTER place une colonne « AFTER » une colonne qu'il vient d'ajouter.
ALTER TABLE users ADD COLUMN terms_version VARCHAR(20) NULL AFTER email_verified_at;
ALTER TABLE users ADD COLUMN terms_accepted_at DATETIME NULL AFTER terms_version;
