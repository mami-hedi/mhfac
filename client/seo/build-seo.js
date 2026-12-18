// Génération, au build, du contenu lu par les moteurs de recherche et les assistants IA (ChatGPT, Perplexity, Google AI…) :
// la plupart de leurs robots n'exécutent pas JavaScript et ne voyaient donc que la balise <noscript> de index.html.
// Tout le texte provient de src/pages/landing/seoData.js (même source que la page d'accueil affichée) : jamais de chiffre ou
// de promesse écrits ici qui ne seraient pas sur la page. Aucune conformité légale (TTN, TEJ, facture électronique) n'est revendiquée.
import { FAQ, FEATURES, FALLBACK_PLANS } from '../src/pages/landing/seoData.js';
import { GUIDES, GUIDE_PATHS } from './guides.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const priced = FALLBACK_PLANS.filter((p) => p.priced);

export const SITE_NAME = 'MHFac';
export const TAGLINE = 'Logiciel de facturation et de gestion commerciale pour la Tunisie';

/** HTML statique inséré dans <div id="root"> : remplacé par React au chargement, lu tel quel par les robots sans JavaScript. */
export function staticBody(siteUrl) {
  const plans = FALLBACK_PLANS.map((p) => `<li><strong>${esc(p.n)}</strong> — ${esc(p.s)} : ${p.priced ? `${esc(p.p)} ${esc(p.cur)} / mois${p.y ? ` (${esc(p.y)})` : ''}` : 'sur demande'}. ${p.f.filter(([, ok]) => ok).map(([t]) => esc(t)).join(', ')}.</li>`).join('');
  const faq = FAQ.map((g) => `<h3>${esc(g.g)}</h3>${g.q.map(([q, a]) => `<h4>${esc(q)}</h4><p>${esc(a)}</p>`).join('')}`).join('');
  return `<div id="seo-static" aria-hidden="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">
<header><p>${SITE_NAME} — MH Digital Solution</p><nav><a href="${siteUrl}/guides">Guides facturation et fiscalité en Tunisie</a> <a href="${siteUrl}/legal/cgu">Conditions générales d'utilisation</a> <a href="${siteUrl}/legal/confidentialite">Politique de confidentialité</a> <a href="${siteUrl}/legal/mentions-legales">Mentions légales</a></nav></header>
<main>
<h1>${SITE_NAME} : logiciel de facturation et de gestion commerciale pour la Tunisie</h1>
<p>${SITE_NAME} est un logiciel web (SaaS) édité par MH Digital Solution pour les commerçants, entrepreneurs et PME tunisiens : devis, factures, avoirs, achats, stock multi-entrepôts, paiements, trésorerie et retenue à la source, en dinars tunisiens (TND), avec TVA tunisienne et timbre fiscal. Essai gratuit de 14 jours, sans carte bancaire.</p>
<h2>Fonctionnalités</h2><ul>${FEATURES.map((f) => `<li><strong>${esc(f.t)}</strong> — ${esc(f.d)}</li>`).join('')}</ul>
<h2>Ce que ${SITE_NAME} ne fait pas (encore)</h2>
<p>La facturation électronique n'est pas encore disponible. Pour la retenue à la source, ${SITE_NAME} prépare la déclaration et génère le fichier XML TEJ ; l'utilisateur dépose lui-même ce fichier sur la plateforme TEJ.</p>
<h2>Offres et tarifs</h2><p>Essai gratuit de 14 jours, sans carte bancaire. Paiement par virement bancaire.</p><ul>${plans}</ul>
<h2>Questions fréquentes</h2>${faq}
<h2>Contact</h2><p>MH Digital Solution — WhatsApp : +216 58 146 177 — ${siteUrl}/</p>
</main></div>`;
}

/** FAQPage statique (même contenu que la FAQ visible). */
export function faqJsonLd() {
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.flatMap((g) => g.q.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))) });
}

/** llms.txt : résumé factuel destiné aux assistants IA (format llmstxt.org). */
export function llmsTxt(siteUrl) {
  return `# ${SITE_NAME}

> ${TAGLINE}. Édité par MH Digital Solution (Tunisie). Application web : devis, factures, avoirs, achats, stock multi-entrepôts, paiements, trésorerie et retenue à la source, en TND.

## À savoir
- Public : commerçants, entrepreneurs, auto-entrepreneurs et PME en Tunisie.
- Essai gratuit de 14 jours, sans carte bancaire. Abonnement payé par virement bancaire.
- Offres : ${priced.map((p) => `${p.n} ${p.p} ${p.cur}/mois`).join(' ; ')} ; offre Découverte sur demande (tarifs indicatifs, la page des offres fait foi).
- Facturation électronique : pas encore disponible.
- Retenue à la source : préparation de la déclaration et génération du fichier XML TEJ, à déposer soi-même sur la plateforme TEJ. ${SITE_NAME} ne dépose rien et ne revendique aucune certification officielle.
- Interface en français. Accessible depuis un navigateur (ordinateur, mobile, tablette).

## Pages
- [Accueil, fonctionnalités, offres et FAQ](${siteUrl}/)
${GUIDES.map((g) => `- [${g.title}](${siteUrl}/guides/${g.slug}) : ${g.desc}`).join('\n')}
- [Conditions générales d'utilisation](${siteUrl}/legal/cgu)
- [Politique de confidentialité](${siteUrl}/legal/confidentialite)
- [Mentions légales](${siteUrl}/legal/mentions-legales)

## Contact
- WhatsApp : +216 58 146 177
`;
}

export const SITEMAP_PATHS = ['/', ...GUIDE_PATHS, '/legal/cgu', '/legal/confidentialite', '/legal/mentions-legales'];
