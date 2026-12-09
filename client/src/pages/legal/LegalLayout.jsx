import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL_DATE } from './legalInfo.js';

export const LEGAL_LINKS = [['/legal/cgu', "Conditions générales d'utilisation"], ['/legal/confidentialite', 'Politique de confidentialité'], ['/legal/mentions-legales', 'Mentions légales']];

export const H = ({ children }) => <h2 className="mt-8 text-lg font-semibold text-slate-900">{children}</h2>;
export const P = ({ children }) => <p className="mt-3 text-sm leading-relaxed text-slate-700">{children}</p>;
export const UL = ({ items }) => <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

export default function LegalLayout({ title, children, current }) {
  useEffect(() => { const t = document.title; document.title = `${title} — MHFac`; window.scrollTo(0, 0); return () => { document.title = t; }; }, [title]);
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link to="/" className="text-lg font-extrabold text-slate-900">MHFac</Link>
          <Link to="/" className="text-sm text-brand-700 hover:underline">← Retour à l'accueil</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>
        <p className="mt-1 text-xs text-slate-500">Version du {LEGAL_DATE}</p>
        <article>{children}</article>
        <nav aria-label="Documents légaux" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-6 text-sm">
          {LEGAL_LINKS.filter(([to]) => to !== current).map(([to, l]) => <Link key={to} to={to} className="text-brand-700 hover:underline">{l}</Link>)}
        </nav>
      </main>
    </div>
  );
}
