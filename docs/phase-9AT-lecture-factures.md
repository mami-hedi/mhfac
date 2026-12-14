# Phase 9AT — Lecture des factures fournisseur (scan) : qualité mesurée

## 1. Constat de départ (audit)
Le moteur est gratuit et local (pdf.js pour les PDF numériques, Tesseract pour les images et PDF scannés) ; l'utilisateur relit toujours le brouillon, les montants sont recalculés côté serveur, les doublons de fichier sont refusés. Ces garde-fous n'ont pas changé.
Avec un banc de **96 documents fictifs** (24 factures × PDF numérique, scan propre, photo téléphone, basse résolution ; 6 mises en page tunisiennes : classique, minimale, multi-TVA, ticket, bilingue FR/AR, matricielle), le lecteur de texte (`parse.js`) avait des défauts **même sur PDF numérique** :
- un total TTC remplacé par un nombre d'une phrase (« … voir total TTC … règlement : 30 jours » → 30) ;
- quantité / prix mal séparés quand une quantité précède un nombre à espace de milliers (« 25 245,000 6 125,000 ») ;
- colonnes « remise % » et « TVA % » confondues, pourcentages écrits « 19 % » avec espace ;
- tickets (désignation sur une ligne, « 5 x 18,000 90,000 » sur la suivante) ; récapitulatif de TVA par taux pris pour des articles ;
- code article laissé dans la désignation ; texte OCR bruité (« | », « 7,900) », « 10%, », « 125, 538 », virgule décimale perdue).

## 2. Améliorations
- `parse.js` : recherche de toutes les façons de regrouper les nombres d'une ligne, **validée par l'arithmétique** (quantité × prix × (1 − remise) = total) ; remise/TVA distinguées ; libellés de totaux acceptés seulement en tête de ligne ; tickets, récapitulatif TVA, codes articles, bruit OCR, confusions O/0 et l/1 ; reconstruction de la virgule perdue, **toujours signalée** (« Chiffres corrigés après lecture optique … vérifiez la ligne »). Aucune valeur n'est inventée : sans lecture cohérente, la ligne reste telle que lue, à vérifier.
- `imageprep.js` (nouveau, JavaScript pur, sans service externe) : cadrage de la feuille, redressement de l'inclinaison, suppression des ombres, netteté.
- `ocr.js` : jusqu'à 3 lectures successives (échelle seule / photo améliorée en 2 modes), on garde la **plus cohérente** (somme des lignes = total HT ; HT + TVA + timbre = TTC) et on s'arrête dès qu'une lecture est cohérente ; budget ~35 s au-delà duquel on ne relance plus.

## 3. Résultats (sur factures FICTIVES — pas un taux sur de vraies factures)
« Exploitable » = n°, date, toutes les lignes, total HT et total TTC justes.

| Format | Avant | Après |
|---|---|---|
| PDF numérique | 0 % | 100 % |
| Scan propre | 0 % | 58 % |
| Photo téléphone (floue, inclinée, ombrée) | 0 % | 17 % |
| Basse résolution + tampon | 0 % | 13 % |

Par champ (ensemble des 96) : fournisseur 98 %, matricule 99 %, n° 92 %, date 95 %, lignes retrouvées 78 %, total HT 80 %, TVA 81 %, TTC 96 %, timbre 94 %.

## 4. Limites connues (à dire aux utilisateurs)
- Photos floues, très inclinées ou en basse résolution : les chiffres sont souvent mal lus ; relire chaque ligne.
- Texte arabe non lu (le moteur n'embarque que le français) ; les noms de fournisseur en arabe sont à saisir.
- 3 pages maximum ; pas d'unité de mesure ni de référence de bon de commande extraites.
- Pas de rapprochement automatique avec les articles existants (livraison suivante).
- Le banc est synthétique : la vraie qualité dépend des fournisseurs. Un retour sur 10–20 vraies factures (floutées si besoin) permettrait de la mesurer vraiment.

## 5. Tests
`tests/purchase_scan_parse_ocr.test.js` (7 cas issus du banc) + `purchase_scan_parse.test.js` (7) + `purchase_scan.test.js` (3, dont lecture réelle de PDF/photo/scan) : 15/15 verts. Banc reproductible : `server/scripts/bench-scan/`.

## 6. Déploiement
Aucune migration, aucune variable d'environnement, aucune dépendance nouvelle. Retour en arrière : remettre les anciens `parse.js` et `ocr.js`.

## 7. Ne plus perdre d'articles en silence (ajout)
- `parse.js` restitue les **lignes du tableau non reconnues** (`unreadLines`) ; l'écran les affiche sous le tableau avec un bouton « Ajouter ».
- Chaque ligne porte `consistent` (quantité × prix × (1 − remise) = montant lu) : une ligne incohérente est surlignée en orange avec le montant lu.
- `normalize.js` compare la **somme des lignes lues au total HT du document** et avertit explicitement avec l'écart (« un article manque ou une quantité/un prix est faux »). L'écran affiche la même comparaison en continu pendant les corrections.
- `rawText` : le texte brut lu est consultable (« Voir le texte lu par le moteur ») et copiable, pour diagnostiquer une erreur sans envoyer le document.
- Tests : 9 dans `purchase_scan_parse_ocr.test.js`, 22/22 avec les tests scan et achats ; build client OK.
