# Phase 9AK — Scénarios 8 (rapports et tableaux de bord) et 9 (historique et traçabilité)

Aucune anomalie trouvée : le code existant a été conservé, seuls des tests ont été ajoutés (`server/tests/consistency_traceability.test.js`, 4 scénarios).

## Scénario 8 — mêmes chiffres partout
Un jeu d'opérations mixte (entrée de stock, facture avec sortie de stock, facture de service, brouillon, encaissement partiel en caisse, avoir partiel émis, facture d'achat, règlement fournisseur) est comparé module par module :
- CA : tableau de bord = rapport des ventes = rapport CA par période (brouillons exclus, avoir déduit).
- Impayés : tableau de bord = rapport des impayés = rapport des créances = somme des soldes clients.
- Dettes : tableau de bord = rapport des dettes = somme des soldes fournisseurs.
- Encaissé : tableau de bord = rapport des encaissements.
- Trésorerie : tableau de bord = somme des soldes des comptes (ouverture + encaissement − règlement).
- Stock : valorisation = quantité restante × coût moyen pondéré.
- Une facture émise puis annulée disparaît de tous ces chiffres en même temps.
- Isolation : une autre entreprise voit zéro partout.

## Scénario 9 — traçabilité
- Facture : création, modification du brouillon, émission et paiement sont tracés avec auteur et date ; une modification refusée sur une facture émise (409) n'écrit rien et ne change rien ; l'annulation conserve son motif ; le journal central voit les mêmes actions et n'accepte aucune écriture (POST/PUT/PATCH/DELETE refusés) ; autre entreprise : 404.
- Commande et bon de livraison : création, confirmation, validation et annulation tracées ; l'annulation du bon remet bien le stock.
