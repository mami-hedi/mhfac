-- Bon de livraison de vente : option « afficher les prix » (désactivée par défaut). Les prix ne sont jamais copiés dans le bon :
-- ils sont relus à chaque affichage depuis la ligne de commande / de facture d'origine, et recalculés côté serveur sur la quantité livrée.
ALTER TABLE delivery_notes ADD COLUMN show_prices TINYINT(1) NOT NULL DEFAULT 0;
