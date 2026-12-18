# Phase 9AU — Référencement (SEO) et visibilité dans les assistants IA (GEO/AEO)

## Constat (audit du 18/12/2026)
Déjà en place : balises title/description/Open Graph, canonical, JSON-LD Organization + SoftwareApplication, robots.txt et sitemap.xml générés au build.
Manque principal : MHFac est une application React (SPA). Les robots qui n'exécutent pas JavaScript (la plupart des robots des assistants IA)
ne voyaient que la balise `<noscript>` : ni fonctionnalités, ni offres, ni FAQ. Le FAQPage JSON-LD n'était injecté que par JavaScript.

## Ce qui change
- `client/seo/build-seo.js` : au build, HTML statique (h1, présentation, fonctionnalités, limites assumées, offres, FAQ complète, contact),
  FAQPage JSON-LD statique, `llms.txt` (résumé factuel pour les assistants IA), sitemap étendu (accueil + 3 pages légales).
- `client/src/pages/landing/seoData.js` : source unique du contenu (FAQ, fonctionnalités, offres de repli), utilisée par la page affichée ET le HTML statique.
- Le bloc statique est masqué (`aria-hidden`, hors écran) : les visiteurs ne voient que la page React, les lecteurs d'écran n'entendent pas de doublon.
- Aucune promesse nouvelle : facturation électronique « pas encore disponible », TEJ « fichier XML à déposer soi-même », aucune certification revendiquée.

## À savoir
- Les tarifs du HTML statique viennent du repli de `seoData.js` (31 / 56 / 129 TND). Si vous changez les offres dans l'administration, mettez aussi ce fichier à jour.
- Vercel : définir la variable `VITE_SITE_URL=https://mhfac.mh-digital-solution.com` (sans « / » final), sinon canonical et sitemap prennent l'adresse *.vercel.app.
- Pas de migration, pas de variable serveur.

## Actions hors code (propriétaire)
1. Google Search Console : ajouter la propriété du domaine, soumettre `/sitemap.xml`, demander l'indexation de `/`.
2. Bing Webmaster Tools : importer depuis Search Console (alimente aussi ChatGPT Search et Copilot).
3. Fiches et mentions : annuaires professionnels tunisiens, LinkedIn de MH Digital Solution, Instagram @mhfac_tn avec le lien du site.
4. Avis clients réels (jamais fabriqués) sur les plateformes d'avis.

## Guides (livrés)
4 guides statiques générés au build (`client/seo/guides.js`), servis sous `/guides` et `/guides/<nom>` (`cleanUrls` activé dans vercel.json) :
TVA (19/13/7 %), timbre fiscal (1 TND), retenue à la source sur achats (seuil 1 000 DT TTC, 0,5/1/1,5 %), mentions obligatoires d'une facture.
Chaque guide : date de vérification (18/12/2026), sources, avertissement « pas un conseil fiscal », lien d'essai. Faits vérifiés sur PwC Tax Summaries
(TVA, timbre) et la Note commune 6/2025 du ministère des Finances (retenue à la source). La liste des mentions suit l'article 18 du Code de la TVA ;
aucun montant de pénalité n'est cité faute de source à jour. À RELIRE après chaque loi de finances (modifier les textes et la date dans guides.js).

## Suite possible
Guides complémentaires (auto-entrepreneur, facture d'avoir, matricule fiscal), puis mesure : pages indexées et requêtes dans Search Console.
