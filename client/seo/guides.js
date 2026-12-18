// Guides pratiques publics (HTML statique généré au build, aucune dépendance au JavaScript du navigateur).
// RÈGLE ÉDITORIALE : uniquement des faits vérifiés sur des sources citées en bas de chaque guide, datés, avec un avertissement
// « information générale, pas un conseil fiscal ». Aucune revendication de conformité de MHFac. À revoir à chaque loi de finances.
const VERIFIED = '18 décembre 2026';
const VERIFIED_ISO = '2026-12-18';

const SRC_PWC = { t: 'PwC Tax Summaries — Tunisia, Other taxes (revue le 29 juin 2026)', u: 'https://taxsummaries.pwc.com/tunisia/corporate/other-taxes' };
const SRC_NC6 = { t: 'Ministère des Finances — Note commune n° 6/2025 (retenue à la source, article 52 du Code de l\'IRPP et de l\'IS)', u: 'https://jibaya.tn/wp-content/uploads/2025/03/Note-Commune-N%C2%B006.pdf' };

export const GUIDES = [
  {
    slug: 'taux-tva-tunisie',
    title: 'Taux de TVA en Tunisie : 19 %, 13 % et 7 %',
    desc: 'Les trois taux de TVA applicables en Tunisie, comment calculer le montant TTC d\'une facture et ce qu\'il faut vérifier avant d\'appliquer un taux.',
    intro: 'En Tunisie, la TVA se calcule sur le prix hors taxe (HT) de chaque vente de biens ou de services imposable. Voici les taux à connaître et la méthode de calcul.',
    sections: [
      ['Les taux de TVA', ['Le taux normal est de **19 %**. Deux taux réduits existent, **13 %** et **7 %**, pour des opérations limitativement énumérées par la loi. Ces taux s\'appliquent depuis le 1er janvier 2018 (ils remplaçaient 18 %, 12 % et 6 %).', 'Certaines opérations sont exonérées ou suspendues (exportations, par exemple). Le taux applicable dépend de la nature du bien ou du service : en cas de doute, vérifiez le texte de loi ou demandez à votre comptable.']],
      ['Calculer la TVA et le TTC', ['Montant de TVA = prix HT × taux. Prix TTC = prix HT + TVA.', 'Exemple : un article à 100,000 TND HT au taux de 19 % donne 19,000 TND de TVA et 119,000 TND TTC.', 'Sur une facture de plusieurs lignes, la TVA se calcule par taux : additionnez les bases HT de chaque taux, puis appliquez le taux. Arrondissez au millime (3 décimales en dinars).']],
      ['Ne pas oublier le timbre fiscal', ['Le droit de timbre sur les factures est ajouté après la TVA et n\'est pas soumis à la TVA. Voir le guide sur le [timbre fiscal](/guides/timbre-fiscal-facture-tunisie).']],
      ['Avec MHFac', ['Dans MHFac, chaque article porte un taux de TVA, les totaux HT, TVA et TTC sont calculés par le serveur à chaque modification de la facture, et le détail par taux apparaît sur le document. Vous restez responsable du choix du taux applicable à vos opérations.']],
    ],
    sources: [SRC_PWC],
  },
  {
    slug: 'timbre-fiscal-facture-tunisie',
    title: 'Timbre fiscal sur les factures en Tunisie : 1 dinar',
    desc: 'Le droit de timbre sur les factures en Tunisie est de 1 dinar par facture depuis le 1er janvier 2023. Montant, exonérations et traitement sur la facture.',
    intro: 'Le droit de timbre est une petite taxe fixe qui s\'ajoute au total de la facture. Voici ce qu\'il faut savoir pour le faire figurer correctement.',
    sections: [
      ['Quel montant ?', ['Le droit de timbre est de **1 dinar (1,000 TND) par facture**. La loi de finances pour 2023 l\'a porté de 0,600 TND à 1 TND à compter du 1er janvier 2023.', 'Les factures relatives à des opérations d\'exportation en sont exemptées.']],
      ['Où le faire figurer sur la facture ?', ['Le timbre s\'ajoute au total TTC pour obtenir le net à payer. Il n\'entre pas dans la base de calcul de la TVA : calculez d\'abord HT, TVA et TTC, puis ajoutez le timbre.', 'Exemple : total TTC 119,000 TND + timbre 1,000 TND = 120,000 TND à payer.']],
      ['Avec MHFac', ['Le timbre fiscal est un paramètre de l\'entreprise (1,000 TND par défaut), ajouté automatiquement au total de chaque facture et pouvant être désactivé sur un document. Contrôlez que le montant correspond à la règle en vigueur au moment de votre facture.']],
    ],
    sources: [SRC_PWC],
  },
  {
    slug: 'retenue-a-la-source-tunisie',
    title: 'Retenue à la source sur les achats en Tunisie : seuil et taux',
    desc: 'Retenue à la source sur les paiements aux fournisseurs en Tunisie : seuil de 1 000 DT TTC, taux de 0,5 %, 1 % ou 1,5 % selon le fournisseur, et déclaration TEJ.',
    intro: 'Quand une entreprise paie un fournisseur au-dessus d\'un certain montant, elle doit parfois retenir une partie de la somme et la verser à l\'administration fiscale. Voici le principe général.',
    sections: [
      ['Le principe', ['Selon l\'article 52 du Code de l\'IRPP et de l\'IS, les paiements pour acquisitions de biens, de matériel et de services d\'un montant **égal ou supérieur à 1 000 dinars TTC** sont soumis à une retenue à la source, qui est un acompte sur l\'impôt du fournisseur. Le payeur retient la somme, la déclare et la reverse ; le fournisseur reçoit un certificat de retenue.']],
      ['Les taux', ['Les taux de retenue sur ces paiements sont de **0,5 %, 1 % ou 1,5 %** selon le régime d\'imposition du fournisseur. Le fournisseur qui présente une carte d\'identification fiscale conserve ces taux.', 'D\'autres retenues existent pour d\'autres revenus (honoraires, loyers, non-résidents…) avec des taux différents. Les taux et les cas particuliers peuvent changer à chaque loi de finances : vérifiez la règle applicable à votre cas.']],
      ['Déclaration', ['Les retenues sont déclarées par l\'intermédiaire de la plateforme TEJ de l\'administration fiscale.']],
      ['Avec MHFac', ['MHFac gère la retenue à la source sur les ventes et sur les achats, y compris une retenue enregistrée après l\'émission de la facture, et prépare le fichier XML de la déclaration TEJ. **MHFac ne dépose rien à votre place** : vous déposez vous-même le fichier sur la plateforme TEJ, et le taux appliqué reste à votre charge.']],
    ],
    sources: [SRC_NC6],
  },
  {
    slug: 'mentions-obligatoires-facture-tunisie',
    title: 'Mentions obligatoires d\'une facture en Tunisie',
    desc: 'Liste de contrôle des mentions à faire figurer sur une facture en Tunisie : date, numéro, matricule fiscal, désignation, prix HT, TVA, timbre fiscal.',
    intro: 'Une facture incomplète peut vous exposer à des pénalités et priver votre client de la déduction de la TVA. Voici une liste de contrôle pratique, fondée sur l\'article 18 du Code de la TVA.',
    sections: [
      ['Les mentions à vérifier', ['La **date** de l\'opération et le **numéro** de la facture (numérotation continue, sans trou).', 'L\'**identification du client** : nom ou raison sociale, adresse complète et matricule fiscal (le matricule du client n\'est pas exigé dans certains cas, par exemple pour les ventes à des particuliers).', 'L\'identification du **fournisseur** : nom ou raison sociale, adresse et **matricule fiscal**, qui indique l\'assujettissement à la TVA.', 'La **désignation** des biens ou des services et leur **prix hors taxe**.', 'Le **taux** et le **montant de TVA**, puis le total TTC.', 'Le **droit de timbre** (1 dinar), lorsqu\'il est dû. Voir le [guide sur le timbre fiscal](/guides/timbre-fiscal-facture-tunisie).']],
      ['Bonnes pratiques', ['Ne modifiez jamais une facture émise : pour corriger, émettez un **avoir** lié à la facture d\'origine.', 'Conservez vos factures et vérifiez le matricule fiscal de vos clients professionnels avant d\'émettre.']],
      ['Avec MHFac', ['MHFac numérote automatiquement vos factures, fige un document une fois émis, applique la TVA par ligne et le timbre fiscal, et permet de corriger par avoir. Cette liste est un aide-mémoire : vérifiez le texte de loi en vigueur pour vos opérations.']],
    ],
    sources: [{ t: 'Code de la TVA, article 18 (mentions obligatoires de la facture)', u: null }],
  },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Mini-balisage : **gras** et [texte](lien interne ou externe), après échappement.
const md = (s, site) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((\/[^)]*|https:\/\/[^)]+)\)/g, (_, t, u) => `<a href="${u.startsWith('/') ? site + u : u}">${t}</a>`);

const CSS = `*{box-sizing:border-box}body{margin:0;font:17px/1.65 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1a2033;background:#f7f8fb}header,main,footer{max-width:760px;margin:0 auto;padding:0 20px}header{padding-top:18px;padding-bottom:6px}header a{font-weight:800;color:#0e1222;text-decoration:none;font-size:20px}h1{font-size:30px;line-height:1.2;margin:28px 0 8px}h2{font-size:22px;margin:32px 0 8px}p{margin:10px 0}a{color:#1d4ed8}.meta{color:#5b6477;font-size:14px}.cta{display:inline-block;margin:24px 0;padding:14px 22px;border-radius:999px;background:#1d4ed8;color:#fff;font-weight:700;text-decoration:none}.note{background:#fff7e6;border:1px solid #f1d49a;border-radius:12px;padding:12px 16px;font-size:15px}ul{padding-left:20px}footer{padding-bottom:40px;color:#5b6477;font-size:14px}.card{display:block;background:#fff;border:1px solid #e3e7ef;border-radius:14px;padding:16px 18px;margin:12px 0;text-decoration:none;color:inherit}.card strong{display:block;color:#0e1222}`;

function page({ site, path, title, desc, body, jsonLd }) {
  const url = `${site}${path}`;
  return `<!doctype html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — MHFac</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:site_name" content="MHFac"><meta property="og:locale" content="fr_TN"><meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${site}/og-image.jpg">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<style>${CSS}</style></head><body>
<header><a href="${site}/">MHFac</a></header>
<main>${body}</main>
<footer><p>MHFac — logiciel de facturation et de gestion commerciale pour la Tunisie, édité par MH Digital Solution. <a href="${site}/legal/mentions-legales">Mentions légales</a> · <a href="${site}/legal/confidentialite">Confidentialité</a></p></footer>
</body></html>`;
}

export function renderGuides(site) {
  const files = {};
  for (const g of GUIDES) {
    const path = `/guides/${g.slug}`;
    const body = `<p class="meta"><a href="${site}/guides">Guides</a> › ${esc(g.title)}</p><h1>${esc(g.title)}</h1><p class="meta">Dernière vérification : ${VERIFIED}</p><p>${md(g.intro, site)}</p>
${g.sections.map(([h, ps]) => `<h2>${esc(h)}</h2>${ps.map((p) => (p.startsWith('•') ? '' : `<p>${md(p, site)}</p>`)).join('')}`).join('\n')}
<a class="cta" href="${site}/">Essayer MHFac gratuitement 14 jours</a>
<h2>Sources</h2><ul>${g.sources.map((s) => `<li>${s.u ? `<a href="${s.u}" rel="noopener">${esc(s.t)}</a>` : esc(s.t)}</li>`).join('')}</ul>
<p class="note">Information générale à jour à la date indiquée, qui ne constitue pas un conseil fiscal ou juridique. Les taux et seuils évoluent avec les lois de finances : vérifiez le texte en vigueur ou consultez un expert-comptable avant de décider.</p>`;
    files[`guides/${g.slug}.html`] = page({ site, path, title: g.title, desc: g.desc, body, jsonLd: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'Article', headline: g.title, description: g.desc, inLanguage: 'fr', dateModified: VERIFIED_ISO, mainEntityOfPage: url(site, path), author: { '@type': 'Organization', name: 'MH Digital Solution' }, publisher: { '@type': 'Organization', name: 'MH Digital Solution' } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'MHFac', item: `${site}/` }, { '@type': 'ListItem', position: 2, name: 'Guides', item: `${site}/guides` }, { '@type': 'ListItem', position: 3, name: g.title, item: url(site, path) }] }] } });
  }
  const list = GUIDES.map((g) => `<a class="card" href="${site}/guides/${g.slug}"><strong>${esc(g.title)}</strong>${esc(g.desc)}</a>`).join('');
  files['guides.html'] = page({ site, path: '/guides', title: 'Guides facturation et fiscalité en Tunisie', desc: 'Guides pratiques pour facturer en Tunisie : TVA, timbre fiscal, retenue à la source, mentions obligatoires.', body: `<h1>Guides facturation et fiscalité en Tunisie</h1><p>Des explications courtes, datées et sourcées pour les commerçants et les PME. Dernière vérification : ${VERIFIED}.</p>${list}<a class="cta" href="${site}/">Découvrir MHFac</a>`, jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Guides facturation et fiscalité en Tunisie', inLanguage: 'fr', url: `${site}/guides` } });
  return files;
}
const url = (site, path) => `${site}${path}`;
export const GUIDE_PATHS = ['/guides', ...GUIDES.map((g) => `/guides/${g.slug}`)];
