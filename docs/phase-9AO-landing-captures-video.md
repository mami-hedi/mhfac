# Phase 9AO — Page d'accueil : captures réelles et parcours animé

## Contenu
- 9 captures réelles de l'application (1600×1000, JPG ≈ 110–160 Ko) dans `client/public/landing/` : tableau de bord, factures, facture détaillée (avec retenue à la source), paiements, achats, articles, stock (alerte de seuil), retenue à la source (préparation TEJ), rapports.
- `mhfac-demo.mp4` : parcours réel de 25 s (muet, boucle, ≈ 0,7 Mo) affiché dans le cadre du haut de la page, avec l'image `app-tableau-de-bord.jpg` comme aperçu.
- Carrousel « Aperçu » : 9 diapositives (les 6 existantes mises à jour + stock, retenue à la source, rapports).
- Composant `client/src/pages/landing/DemoVideo.jsx` : respecte « réduire les animations » (image fixe), ne joue que lorsque la vidéo est visible, repasse à l'image fixe si la vidéo ne peut pas être lue.

## Règles respectées
- Toutes les données sont **fictives** (société « Société Démo Médina », utilisateur « Sami Trabelsi »), mentionnées sous le cadre et au-dessus du carrousel.
- Aucune promesse de conformité TTN/TEJ : la légende dit « préparation » et le texte du carrousel précise que le fichier est déposé par l'utilisateur.
- Poids maîtrisé : aucune vidéo ni GIF lourd sur la page ; le GIF (≈ 3,3 Mo) sert uniquement aux publications et messages.
- CSP (`vercel.json`) inchangée : la vidéo est servie par le même domaine (`default-src 'self'`).

## Pour refaire les captures plus tard
Les captures montrent l'état de l'application au 08/12/2026. Après un changement visible de l'interface, refaire : une société de démonstration remplie de données fictives, des captures 1600×1000 enregistrées en JPG (qualité ≈ 82) sous les mêmes noms, et un nouveau parcours converti en MP4 (H.264, sans audio, ≈ 1 Mo maximum).
