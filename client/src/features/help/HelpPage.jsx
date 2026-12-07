import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BarChart3, Boxes, FileText, Landmark, Lightbulb, Percent, Rocket, Search, ShoppingBag, TriangleAlert, Users, ArrowRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { flatPages } from '../../config/nav.js';
import { Card, EmptyState, PageHeader } from '../../components/ui/index.jsx';
import { GUIDES } from './guides.js';

const ICONS = { Rocket, Users, FileText, ShoppingBag, Boxes, Landmark, BarChart3, Percent };
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const blockText = (b) => (b.p ?? b.tip ?? b.warn ?? (b.steps ? b.steps.join(' ') : ''));
const sectionText = (s) => `${s.title} ${s.blocks.map(blockText).join(' ')}`;

function Block({ b }) {
  if (b.steps) return <ol className="ml-5 list-decimal space-y-1.5 text-sm text-slate-700">{b.steps.map((t) => <li key={t}>{t}</li>)}</ol>;
  if (b.tip) return <div className="flex gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-900"><Lightbulb size={16} className="mt-0.5 shrink-0" aria-hidden /><p><strong>Astuce. </strong>{b.tip}</p></div>;
  if (b.warn) return <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /><p><strong>À savoir. </strong>{b.warn}</p></div>;
  return <p className="text-sm leading-relaxed text-slate-700">{b.p}</p>;
}

export default function HelpPage() {
  const { slug } = useParams(); const { hash } = useLocation(); const navigate = useNavigate(); const { can } = useAuth();
  const [q, setQ] = useState('');
  const permOf = useMemo(() => Object.fromEntries(flatPages().map((p) => [p.path, p.perm])), []);
  const term = norm(q.trim());
  const hits = useMemo(() => (term.length < 2 ? null : GUIDES.map((g) => ({ g, sections: g.sections.filter((s) => norm(`${g.title} ${sectionText(s)}`).includes(term)) })).filter((x) => x.sections.length)), [term]);
  const guide = GUIDES.find((g) => g.slug === slug) ?? GUIDES[0];
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0); }, [hash, guide.slug]);

  return (
    <div>
      <PageHeader title="Aide et guides" subtitle="Des guides pratiques pour utiliser MHFac pas à pas." />
      <div className="relative mb-4 max-w-xl">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher dans les guides (ex. : retenue, avoir, inventaire)…" aria-label="Rechercher dans les guides"
          className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      </div>

      {hits ? (
        <div className="space-y-4">
          {!hits.length && <Card><EmptyState title="Aucun résultat">Essayez un autre mot, ou effacez la recherche pour parcourir les guides.</EmptyState></Card>}
          {hits.map(({ g, sections }) => (
            <Card key={g.slug} className="p-4">
              <Link to={`/help/${g.slug}`} onClick={() => setQ('')} className="font-semibold text-brand-700 hover:underline">{g.title}</Link>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">{sections.map((s) => <li key={s.title}>• <Link to={`/help/${g.slug}#${encodeURIComponent(s.title)}`} onClick={() => setQ('')} className="hover:underline">{s.title}</Link></li>)}</ul>
            </Card>))}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
          <nav aria-label="Guides" className="lg:sticky lg:top-4 lg:self-start">
            <label htmlFor="guide-select" className="sr-only">Choisir un guide</label>
            <select id="guide-select" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm lg:hidden" value={guide.slug} onChange={(e) => navigate(`/help/${e.target.value}`)}>
              {GUIDES.map((g) => <option key={g.slug} value={g.slug}>{g.title}</option>)}
            </select>
            <ul className="hidden space-y-1 lg:block">
              {GUIDES.map((g) => { const Icon = ICONS[g.icon] ?? FileText; const on = g.slug === guide.slug; return (
                <li key={g.slug}><Link to={`/help/${g.slug}`} aria-current={on ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${on ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-slate-100'}`}><Icon size={16} aria-hidden /> {g.title}</Link></li>); })}
            </ul>
          </nav>

          <article className="min-w-0 space-y-5">
            <div><h2 className="text-xl font-semibold text-slate-900">{guide.title}</h2><p className="text-sm text-slate-600">{guide.summary}</p></div>
            {guide.sections.map((s) => {
              const links = (s.links ?? []).filter((l) => !permOf[l.path] || can(permOf[l.path]));
              return (
                <Card key={s.title} className="space-y-3 p-4 sm:p-5">
                  <h3 id={encodeURIComponent(s.title)} className="scroll-mt-4 font-semibold text-slate-900">{s.title}</h3>
                  {s.blocks.map((b, i) => <Block key={i} b={b} />)}
                  {links.length > 0 && <div className="flex flex-wrap gap-2 pt-1">{links.map((l) => <Link key={l.path} to={l.path} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">{l.label} <ArrowRight size={12} aria-hidden /></Link>)}</div>}
                </Card>);
            })}
            <p className="text-xs text-slate-500">Ces guides expliquent le fonctionnement de MHFac. Pour vos obligations fiscales et comptables, rapprochez-vous de votre comptable.</p>
          </article>
        </div>
      )}
    </div>
  );
}
