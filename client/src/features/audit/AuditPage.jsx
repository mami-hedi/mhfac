import { Fragment, useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../../services/api.js';
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from '../../components/ui/index.jsx';
import { ExportButton, Pagination } from '../masterdata/shared.jsx';

// Libellés lisibles ; un module ou une action inconnue s'affiche tel quel.
const MODULES = { clients: 'Clients', suppliers: 'Fournisseurs', products: 'Articles', invoices: 'Factures', quotes: 'Devis', sales_orders: 'Commandes client', delivery_notes: 'Bons de livraison', purchase_invoices: 'Factures d\'achat', payments: 'Encaissements', supplier_payments: 'Règlements fournisseurs', users: 'Utilisateurs', company: 'Entreprise', audit_logs: 'Journal d\'activité' };
const verb = (a) => { const v = a.split('.').pop(); return { create: 'Création', update: 'Modification', delete: 'Suppression', issue: 'Validation', validate: 'Validation', cancel: 'Annulation', archive: 'Archivage', restore: 'Restauration', export: 'Export', import: 'Import', login: 'Connexion' }[v] ?? v; };
const tone = (a) => (/delete|cancel|purged|revoke/.test(a) ? 'red' : /create|import/.test(a) ? 'green' : /update|archive|restore/.test(a) ? 'blue' : 'neutral');
const field = 'block w-full rounded-md border border-slate-300 px-3 py-2 text-sm';
const show = (v) => (v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export default function AuditPage() {
  const [f, setF] = useState({ userId: '', from: '', to: '', module: '', action: '' }); const [page, setPage] = useState(1);
  const [opts, setOpts] = useState({ users: [], modules: [], actions: [] }); const [res, setRes] = useState(null); const [error, setError] = useState(''); const [open, setOpen] = useState(null);
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  useEffect(() => { api.get('/audit-logs/filters').then((r) => setOpts(r.data.data)).catch((e) => setError(errorMessage(e))); }, []);
  const load = useCallback(async () => { try { setRes(null); setRes((await api.get('/audit-logs', { params: { ...params, page, limit: 50 } })).data); setError(''); } catch (e) { setError(errorMessage(e)); setRes({ data: [], meta: null }); } }, [JSON.stringify(params), page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  return (
    <div className="space-y-4">
      <PageHeader title="Journal d'activité" subtitle="Qui a fait quoi, et quand. Les traces sont en lecture seule : personne ne peut les modifier ni les supprimer." actions={<ExportButton path="/audit-logs/export.csv" params={params} filename="journal-activite.csv" onError={setError} />} />
      <Alert tone="error">{error}</Alert>
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm">Utilisateur<select className={field} value={f.userId} onChange={set('userId')}><option value="">Tous</option>{opts.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label className="text-sm">Module<select className={field} value={f.module} onChange={set('module')}><option value="">Tous</option>{opts.modules.map((m) => <option key={m} value={m}>{MODULES[m] ?? m}</option>)}</select></label>
        <label className="text-sm">Action<select className={field} value={f.action} onChange={set('action')}><option value="">Toutes</option>{opts.actions.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
        <label className="text-sm">Du<input type="date" className={field} value={f.from} onChange={set('from')} /></label>
        <label className="text-sm">Au<input type="date" className={field} value={f.to} onChange={set('to')} /></label>
      </Card>
      {!res ? <Spinner /> : !res.data.length ? <EmptyState title="Aucune trace">Aucune action ne correspond à ces filtres.</EmptyState> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Utilisateur</th><th className="px-4 py-2">Action</th><th className="px-4 py-2">Module</th><th className="px-4 py-2">Enregistrement</th><th className="px-4 py-2" /></tr></thead>
            <tbody className="divide-y divide-slate-100">{res.data.map((r) => (
              <Fragment key={r.id}>
                <tr>
                  <td className="whitespace-nowrap px-4 py-2">{new Date(r.at).toLocaleString('fr-FR', { timeZone: 'Africa/Tunis' })}</td>
                  <td className="px-4 py-2">{r.userName ?? 'Système'}</td>
                  <td className="px-4 py-2"><Badge tone={tone(r.action)}>{verb(r.action)}</Badge> <span className="text-xs text-slate-400">{r.action}</span></td>
                  <td className="px-4 py-2">{MODULES[r.module] ?? r.module ?? '—'}</td>
                  <td className="px-4 py-2 break-all">{r.entityLabel ?? r.entityId ?? '—'}</td>
                  <td className="px-4 py-2 text-right">{r.details && <button type="button" className="text-xs underline" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>Détails</button>}</td>
                </tr>
                {open === r.id && <tr key={`${r.id}-d`}><td colSpan={6} className="bg-slate-50 px-4 py-3 text-xs">
                  {r.details.changes && Object.keys(r.details.changes).length > 0 && (<table className="mb-2"><thead><tr className="text-left text-slate-500"><th className="pr-4">Champ</th><th className="pr-4">Ancienne valeur</th><th>Nouvelle valeur</th></tr></thead><tbody>{Object.entries(r.details.changes).map(([k, v]) => <tr key={k}><td className="pr-4 font-medium">{k}</td><td className="pr-4">{show(v.from)}</td><td>{show(v.to)}</td></tr>)}</tbody></table>)}
                  <pre className="overflow-x-auto whitespace-pre-wrap">{JSON.stringify(Object.fromEntries(Object.entries(r.details).filter(([k]) => k !== 'changes')), null, 1)}</pre>
                  <p className="mt-1 text-slate-400">IP : {r.ip ?? '—'}</p></td></tr>}
              </Fragment>))}</tbody>
          </table>
          <Pagination meta={res.meta} onPage={setPage} />
        </Card>)}
    </div>
  );
}
