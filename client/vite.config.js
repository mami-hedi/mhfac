import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { staticBody, faqJsonLd, llmsTxt, SITEMAP_PATHS } from './seo/build-seo.js';
import { renderGuides } from './seo/guides.js';

// Référencement : l'adresse publique du site (VITE_SITE_URL, sans « / » final) remplace %SITE_URL% dans index.html
// et sert à générer robots.txt et sitemap.xml. Vide en développement : les liens restent relatifs.
function seo(siteUrl) {
  return {
    name: 'mhfac-seo',
    transformIndexHtml: (html) => html.replace('<div id="root"></div>', () => `<div id="root"></div>\n    ${staticBody('%SITE_URL%')}`).replace('</head>', () => `<script type="application/ld+json">${faqJsonLd()}</script>\n  </head>`).replaceAll('%SITE_URL%', siteUrl),
    generateBundle() {
      const rules = ['User-agent: *', 'Allow: /$', 'Allow: /landing/', 'Allow: /legal/', 'Allow: /guides', 'Allow: /llms.txt', 'Allow: /og-image.jpg', 'Disallow: /api/', 'Disallow: /platform', 'Disallow: /login', 'Disallow: /register', 'Disallow: /forgot-password', 'Disallow: /reset-password', 'Disallow: /verify-email', 'Disallow: /accept-invitation', 'Disallow: /subscription', 'Disallow: /status'];
      if (siteUrl) rules.push('', `Sitemap: ${siteUrl}/sitemap.xml`);
      for (const [fileName, source] of Object.entries(renderGuides(siteUrl))) this.emitFile({ type: 'asset', fileName, source });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: rules.join('\n') + '\n' });
      if (siteUrl) {
        const day = new Date().toISOString().slice(0, 10);
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${SITEMAP_PATHS.map((p) => `<url><loc>${siteUrl}${p}</loc><lastmod>${day}</lastmod><changefreq>${p === '/' ? 'weekly' : 'yearly'}</changefreq><priority>${p === '/' ? '1.0' : '0.3'}</priority></url>`).join('\n  ')}\n</urlset>\n` });
        this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt(siteUrl) });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // VITE_SITE_URL en priorité ; sinon, sur Vercel, l'adresse de production fournie par la plateforme (sans elle les aperçus de lien
  // Messenger/WhatsApp/Facebook affichent « / », car og:url et og:image restent relatifs).
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_PROJECT_PRODUCTION_URL || '';
  const siteUrl = (env.VITE_SITE_URL || (vercelHost ? `https://${vercelHost}` : '')).replace(/\/+$/, '');
  return {
    plugins: [react(), tailwindcss(), seo(siteUrl)],
    server: {
      port: 5173,
      // En dev, /api est relaye vers le serveur : pas de CORS ni d'URL en dur dans le code.
      proxy: { '/api': { target: env.VITE_API_PROXY || 'http://localhost:4000', changeOrigin: true } },
    },
  };
});
