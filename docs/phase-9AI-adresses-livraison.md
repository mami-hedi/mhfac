# Phase 9AI — Adresses de livraison multiples par client

## Décisions
- L'adresse principale reste celle de la fiche client (`clients.address`) : aucune migration de données. La nouvelle table `client_addresses` ne contient que les adresses SUPPLÉMENTAIRES (libellé, destinataire, téléphone, adresse, gouvernorat, code postal, consignes, par défaut, actif/archivé).
- Une seule adresse « par défaut » par client (changement atomique). Maximum 50 adresses actives par client.
- Documents concernés : devis, commandes, factures de vente, bons de livraison. Chacun mémorise l'identifiant de l'adresse choisie ET une copie figée (`delivery_snapshot`) : modifier, archiver ou supprimer ensuite l'adresse ne change jamais un document déjà établi. Absence de choix (`deliveryAddressId` null) = adresse principale, comme avant.
- Suivi : devis → commande et devis → facture recopient l'adresse ; un bon de livraison créé depuis une commande hérite de l'adresse de la commande (modifiable tant que le bon est en brouillon) ; un bon généré depuis une facture reprend celle de la facture. Les avoirs n'ont pas d'adresse de livraison.
- Le choix de l'adresse est figé à chaque enregistrement du brouillon (pas de rafraîchissement automatique à l'émission).
- Adresse supprimable seulement si aucun document ne la référence (sinon 409 `ADDRESS_IN_USE` : archiver). Adresse archivée refusée sur un nouveau document (422 `ADDRESS_ARCHIVED`) ; adresse d'un autre client ou d'une autre entreprise : 422 / 404.
- Le PDF affiche le bloc « Adresse de livraison » (libellé, destinataire · téléphone, adresse, consignes) sous les coordonnées du client.
- Audit : `client.address_created / updated (avec changes) / archived / restored / deleted`.

## Base de données (migration 032, non destructive)
Table `client_addresses` ; colonnes `delivery_address_id` et `delivery_snapshot` ajoutées à `quotes`, `sales_orders`, `invoices`, `delivery_notes`.

## API
`GET|POST /clients/:clientId/addresses`, `PATCH|DELETE /clients/:clientId/addresses/:addrId`, `POST …/:addrId/archive|restore` (lecture : client.read ; écriture : client.write). Champ optionnel `deliveryAddressId` sur les corps de devis/commande/facture/bon de livraison ; les réponses exposent `deliveryAddressId` et `deliveryAddress` (copie figée).

## Interface
Bouton « Adresses de livraison » (icône repère) sur chaque ligne client ; liste déroulante dans l'éditeur de devis/commande/facture (affichée seulement si le client a des adresses supplémentaires, adresse par défaut préselectionnée sur un nouveau document) et dans les formulaires de bon de livraison ; adresse affichée sur la vue du document.

## Tests : tests/client_addresses.test.js (4 scénarios : CRUD et défaut unique, isolation, suivi sur les documents + figé + PDF, suppression/archivage/journal).
