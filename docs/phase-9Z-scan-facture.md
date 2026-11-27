## 9Z — Scan de facture fournisseur : audit, mesures et corrections

**Principe inchangé** : lecture 100 % locale et gratuite (texte du PDF, sinon OCR Tesseract), analyse par règles, résultat jamais enregistré sans relecture humaine, calculs refaits côté serveur, totaux imprimés comparés aux totaux calculés.

**Méthode** : 4 factures fabriquées (4 mises en page : colonne remise, plusieurs taux de TVA, séparateurs de milliers, échéance) rendues en PDF numérique, en image nette, en photo dégradée (rotation, flou, bruit, JPEG), en basse résolution (1000 px), en très grande photo (4000–5500 px) et en photo de téléphone avec étiquette EXIF d'orientation. Score = 7 champs par document (fournisseur, matricule fiscal, n°, lignes, HT, TVA, TTC).

**Défauts trouvés et corrigés** :
1. Fournisseur mal lu sur 4 documents sur 4 : le nom partage sa ligne avec le mot « FACTURE » (rejeté) puis l'en-tête du tableau ou l'adresse était pris pour le nom. Les lignes sont maintenant découpées en segments (grands espaces), seule la zone avant le tableau est examinée, et les mots d'en-tête sont exclus. Le filtre rejetait aussi tout nom contenant « rc » (ex. MARCO) : corrigé (mots entiers).
2. Zéro ligne lue quand l'OCR coupe l'en-tête du tableau en deux (« TVA  Total HT » prise pour la fin du tableau) : une fin de tableau doit être une vraie ligne de total avec un montant.
3. Colonne « Remise % » : « 4 × 118 − 5 % » était lu « 4118 × 5 » ; quantité × prix × (1 − remise) = total est maintenant testé.
4. Petites images mal lues par l'OCR : agrandies à 1 800 px de large avant lecture. Les essais montrent que retoucher le contraste ou passer en niveaux de gris dégrade les photos bruitées : on ne fait que redimensionner ; au-delà de 2 400 px la photo est réduite (mémoire).
5. Mémoire : Tesseract ne rend pas sa mémoire ; sur Render gratuit (512 Mo) elle s'accumulait scan après scan (plus de 600 Mo mesurés avec un prétraitement lourd). Désormais un seul document à la fois et le moteur OCR est libéré après chacun (≈ 1 s de rechargement). Mesuré : ~200–300 Mo de crête pour un scan, y compris une photo de 4 000 px. Délai OCR ramené de 120 s à 75 s pour répondre avant la coupure de l'hébergeur.
6. Robustesse : dates en toutes lettres (« 12 novembre 2026 »), montants suivis de « DT/TND », avertissement si le matricule fiscal n'a pas 7 chiffres ou n'est pas lu.

**Résultats mesurés (28 lectures)** : PDF numériques 4/4 parfaits ; images nettes, photos bruitées, très grandes photos et photos EXIF 7/7 ; basse résolution (1000 px ≈ 85 dpi) 5 à 7 sur 7 — dans ce cas le matricule fiscal ou le n° de facture manquent parfois et un avertissement le dit.

**Limites honnêtes** : ces documents sont des factures de test que nous avons générées, pas de vraies factures de fournisseurs. Cachets, logos, texte manuscrit, tableaux sans ligne d'en-tête, factures en arabe, documents très penchés ou froissés seront moins bien lus ; l'écran de relecture et la comparaison des totaux restent le filet de sécurité. À l'essai en production : mesurer le temps réel sur Render gratuit (processeur partagé, plus lent que ce banc d'essai).

Tests : `tests/purchase_scan_parse.test.js` (5, dont un PDF réel). Total : 256.
