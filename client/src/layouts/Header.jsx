import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Building2, Check, ChevronDown, LogOut, Menu, Plus, Search, Settings, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import NotificationBell from '../features/notifications/NotificationBell.jsx';
import { QUICK_CREATE, flatPages } from '../config/nav.js';
import { useClickOutside } from '../hooks/useClickOutside.js';
import { ROLE_LABELS, cn } from '../utils/format.js';
import { api } from '../services/api.js';

function Dropdown({ trigger, children, align = 'right', width = 'sm:w-56', label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, () => setOpen(false), open);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={label}
        className="flex items-center gap-1.5 rounded-md p-2 text-slate-600 hover:bg-slate-100">{trigger}</button>
      {open && (
        <div role="menu" onClick={() => setOpen(false)}
          className={cn('fixed inset-x-3 top-16 z-50 max-h-[calc(100vh-5rem)] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:mt-1 sm:max-h-none sm:overflow-visible', width, align === 'right' ? 'sm:right-0' : 'sm:left-0')}>
          {children}
        </div>
      )}
    </div>
  );
}
const Item = ({ icon: Icon, children, disabled, ...props }) => (
  <button role="menuitem" disabled={disabled} {...props}
    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent">
    {Icon && <Icon size={16} aria-hidden />}{children}
  </button>
);

// Recherche globale : pages accessibles + données (clients, fournisseurs, articles, factures) selon les droits de l'utilisateur.
// Raccourci : « / » ou Ctrl+K. Le serveur filtre par entreprise et par permission.
function GlobalSearch({ visible = false }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const ref = useRef(null); const input = useRef(null);
  useClickOutside(ref, () => setQ(''), !!q);
  useEffect(() => {
    const onKey = (e) => { if ((e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); input.current?.focus(); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setData(null); return undefined; }
    let live = true; const h = setTimeout(() => { api.get('/search', { params: { q: t } }).then((r) => { if (live) setData(r.data.data); }).catch(() => { if (live) setData(null); }); }, 250);
    return () => { live = false; clearTimeout(h); };
  }, [q]);
  const pages = useMemo(() => flatPages().filter((p) => !p.perm || can(p.perm)), [can]);
  const term = q.trim().toLowerCase();
  const pageHits = term ? pages.filter((p) => `${p.group ?? ''} ${p.label}`.toLowerCase().includes(term)).slice(0, 4).map((p) => ({ key: `p${p.path}`, group: 'Pages', title: p.label, sub: p.group, path: p.path })) : [];
  const hits = [
    ...(data?.clients ?? []).map((c) => ({ key: `c${c.id}`, group: 'Clients', title: c.name, sub: [c.code, c.phone, c.taxId].filter(Boolean).join(' · '), path: `/clients?q=${encodeURIComponent(c.name)}` })),
    ...(data?.suppliers ?? []).map((c) => ({ key: `s${c.id}`, group: 'Fournisseurs', title: c.name, sub: [c.code, c.phone].filter(Boolean).join(' · '), path: `/suppliers?q=${encodeURIComponent(c.name)}` })),
    ...(data?.products ?? []).map((c) => ({ key: `a${c.id}`, group: 'Articles', title: c.name, sub: [c.sku, c.barcode].filter(Boolean).join(' · '), path: `/products?q=${encodeURIComponent(c.sku)}` })),
    ...(data?.invoices ?? []).map((c) => ({ key: `i${c.id}`, group: 'Factures', title: c.number ?? 'Brouillon', sub: c.clientName, path: `/sales/invoices/${c.id}` })),
    ...pageHits,
  ];
  const go = (path) => { setQ(''); navigate(path); };
  return (
    <div ref={ref} className={cn('relative max-w-md flex-1', visible ? 'block w-full max-w-none' : 'hidden md:block')}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
      <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Rechercher client, article, facture…  ( / )" aria-label="Recherche globale"
        onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) go(hits[0].path); if (e.key === 'Escape') setQ(''); }}
        className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/25" />
      {q.trim() && (
        <ul className="absolute z-50 mt-1 max-h-96 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg" role="listbox">
          {hits.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{term.length < 2 ? 'Saisissez au moins 2 caractères' : 'Aucun résultat'}</li>}
          {hits.map((p, i) => (
            <li key={p.key}>
              {(i === 0 || hits[i - 1].group !== p.group) && <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{p.group}</p>}
              <button onClick={() => go(p.path)} className="flex w-full flex-col rounded-md px-3 py-2 text-left text-sm hover:bg-slate-100">
                <span className="font-medium text-slate-800">{p.title}</span>
                {p.sub && <span className="text-xs text-slate-500">{p.sub}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Offre en cours (et jours d'essai restants) : visible dès l'arrivée dans l'application, lien vers la page Abonnement.
function PlanBadge() {
  const { can, company } = useAuth();
  const navigate = useNavigate();
  const [sub, setSub] = useState(null);
  useEffect(() => {
    if (!can('subscription.read')) return undefined;
    let alive = true; setSub(null);
    api.get('/subscription').then((r) => { if (alive) setSub(r.data.data); }).catch(() => {});
    return () => { alive = false; };
  }, [can, company.id]);
  if (!sub?.plan) return null;
  const trial = sub.effectiveStatus === 'trial' && sub.trialDaysLeft != null;
  const txt = sub.readOnly ? `${sub.plan.name} · expiré` : trial ? `${sub.plan.name} · essai ${sub.trialDaysLeft} j` : sub.plan.name;
  return (
    <button onClick={() => navigate('/subscription')} title="Voir mon abonnement"
      className={cn('hidden items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex', sub.readOnly ? 'border-red-200 bg-red-50 text-red-700' : 'border-brand-200 bg-brand-50 text-brand-700')}>
      {txt}
    </button>
  );
}

export default function Header({ onMenu }) {
  const { user, company, role, memberships, can, logout, switchCompany } = useAuth();
  const navigate = useNavigate(); const location = useLocation(); const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => { setSearchOpen(false); }, [location.pathname, location.search]);
  const quick = QUICK_CREATE.filter((q) => can(q.perm));
  const initials = user.fullName.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur sm:px-6">
      <button onClick={onMenu} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Ouvrir le menu"><Menu size={20} /></button>
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-1">
        <button type="button" onClick={() => setSearchOpen((v) => !v)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label="Rechercher" aria-expanded={searchOpen}><Search size={20} /></button>
        {quick.length > 0 && (
          <Dropdown label="Création rapide" width="sm:w-52" trigger={<><Plus size={16} /><span className="hidden text-sm font-medium sm:inline">Nouveau</span></>}>
            {quick.map((q) => <Item key={q.path} onClick={() => navigate(q.path)}>{q.label}</Item>)}
          </Dropdown>
        )}
        <Dropdown label="Entreprise" width="sm:w-72" trigger={<><Building2 size={18} /><span className="hidden max-w-[10rem] truncate text-sm font-medium lg:inline">{company.name}</span><ChevronDown size={14} /></>}>
          <p className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Mes entreprises</p>
          {memberships.map((m) => (
            <Item key={m.companyId} onClick={() => m.companyId !== company.id && switchCompany(m.companyId).then(() => navigate('/'))}>
              <span className="flex-1 truncate">{m.name}</span>
              {m.companyId === company.id ? <Check size={16} className="text-brand-600" /> : <span className="text-xs text-slate-400">{ROLE_LABELS[m.role]}</span>}
            </Item>
          ))}
        </Dropdown>
        <PlanBadge />
        <NotificationBell />
        <Dropdown label="Profil" width="sm:w-64" trigger={
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">{initials}</span>}>
          <div className="border-b border-slate-100 px-2.5 pb-2 pt-1.5">
            <p className="truncate text-sm font-medium text-slate-900">{user.fullName}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <p className="mt-0.5 text-xs text-brand-700">{ROLE_LABELS[role]}</p>
          </div>
          <Item icon={User} onClick={() => navigate('/settings?tab=account')}>Mon compte</Item>
          <Item icon={Bell} onClick={() => navigate('/notifications')}>Mes notifications</Item>
          {can('settings.read') && <Item icon={Settings} onClick={() => navigate('/settings')}>Paramètres</Item>}
          <Item icon={LogOut} onClick={() => logout().then(() => navigate('/login'))}>Se déconnecter</Item>
        </Dropdown>
      </div>
      {searchOpen && <div className="absolute inset-x-0 top-16 border-b border-slate-200 bg-white p-3 shadow-sm md:hidden"><GlobalSearch visible /></div>}
    </header>
  );
}
