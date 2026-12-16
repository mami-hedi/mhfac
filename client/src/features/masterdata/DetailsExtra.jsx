// Blocs « chiffres calculés par le serveur » de la fenêtre de détails : solde et derniers documents (client / fournisseur),
// stock par entrepôt et derniers mouvements (article). Chaque bloc se masque seul si l'utilisateur n'a pas la permission
// ou si la lecture échoue : aucune valeur n'est jamais devinée ni calculée côté navigateur.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Badge, Spinner } from '../../components/ui/index.jsx';
import { fmtDate, fmtMoney } from '../sales/shared.jsx';

const PAY = { unpaid: ['Impayée', 'orange'], partial: ['Partiellement payée', 'blue'], paid: ['Payée', 'green'], credited: ['Soldée par avoir', 'green'] };
const docBadge = (d) => {
  if (d.status === 'draft') return <Badge tone="neutral">Brouillon</Badge>;
  if (d.status === 'cancelled') return <Badge tone="red">Annulée</Badge>;
  if (d.kind === 'credit_note') return <Badge tone="green">Avoir</Badge>;
  const [t, tone] = PAY[d.paymentStatus] ?? ['Enregistrée', 'blue'];
  return <span className="inline-flex gap-1"><Badge tone={tone}>{t}</Badge>{d.overdue && <Badge tone="red">En retard</Badge>}</span>;
};
const KIND = { entry: 'Entrée', withdrawal: 'Sortie', transfer_in: 'Transfert (entrée)', transfer_out: 'Transfert (sortie)', adjustment: 'Ajustement', inventory: 'Inventaire', delivery: 'Livraison', delivery_reversal: 'Livraison annulée', cancellation: 'Annulation', return_in: 'Retour (entrée)', return_out: 'Retour (sortie)' };
const qty = (v) => (v === null || v === undefined ? '—' : String(Number(v)));

function useLoad(fn, deps) {
  const [s, set] = useState({ loading: true });
  useEffect(() => { let on = true; set({ loading: true }); fn().then((data) => on && set({ data })).catch(() => on && set({ hidden: true })); return () => { on = false; }; }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}
const Block = ({ title, state, children }) => (state.hidden ? null : (
  <section>
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
    {state.loading ? <Spinner /> : children}
  </section>
));

export function PartyExtra({ side, party }) {
  const { can } = useAuth();
  const client = side === 'client';
  const permBal = client ? 'invoice.read' : 'purchase.read';
  const bal = useLoad(() => (can(permBal) ? api.get(`/${side}-balances/${party.id}`).then((r) => r.data.data.summary) : Promise.reject(new Error('perm'))), [party.id]);
  const docs = useLoad(() => (can(permBal) ? api.get(client ? '/invoices' : '/purchase-invoices', { params: { [client ? 'clientId' : 'supplierId']: party.id, limit: 5 } }).then((r) => r.data.data) : Promise.reject(new Error('perm'))), [party.id]);
  const base = client ? '/sales/invoices' : '/purchases/invoices';
  return (
    <>
      <Block title={client ? 'Solde client' : 'Solde fournisseur'} state={bal}>
        {(bal.data ?? []).length === 0 ? <p className="text-sm text-emerald-700">Aucun solde ouvert : tout est réglé.</p> : (
          <div className="space-y-2">{bal.data.map((s) => (
            <div key={s.currency} className="rounded-md border border-slate-200 p-3 text-sm">
              <p className="text-base font-semibold text-slate-900">{client ? 'Dû par le client' : 'Dû au fournisseur'} : {fmtMoney(s.net, s.currency)}</p>
              <p className="mt-1 text-slate-600">{s.openInvoices} facture{s.openInvoices > 1 ? 's' : ''} ouverte{s.openInvoices > 1 ? 's' : ''} · en retard : <span className={Number(s.overdue) > 0 ? 'font-medium text-red-700' : ''}>{fmtMoney(s.overdue, s.currency)}</span>{Number(s.advances) > 0 ? ` · avances non affectées : ${fmtMoney(s.advances, s.currency)}` : ''}</p>
            </div>))}</div>)}
      </Block>
      <Block title="Dernières factures" state={docs}>
        {(docs.data ?? []).length === 0 ? <p className="text-sm text-slate-500">Aucune facture pour le moment.</p> : (
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">{docs.data.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div><Link className="font-medium text-brand-700 hover:underline" to={`${base}/${d.id}`}>{d.number ?? 'Brouillon'}</Link><span className="ml-2 text-xs text-slate-500">{fmtDate(d.issueDate)}</span></div>
              <div className="flex items-center gap-2">{docBadge(d)}<span className="tabular-nums">{fmtMoney(d.netPayable, d.currency)}</span></div>
            </li>))}</ul>)}
      </Block>
    </>
  );
}

export function ProductExtra({ product }) {
  const { can } = useAuth();
  const tracked = product.type === 'product' && product.trackStock;
  const lvl = useLoad(() => (tracked && can('stock.read') ? api.get('/stock/levels', { params: { q: product.sku || product.name, limit: 100 } }).then((r) => r.data.data.find((x) => x.productId === product.id) ?? null) : Promise.reject(new Error('skip'))), [product.id]);
  const mov = useLoad(() => (tracked && can('stock.read') ? api.get('/stock/movements', { params: { productId: product.id, limit: 5 } }).then((r) => r.data.data) : Promise.reject(new Error('skip'))), [product.id]);
  return (
    <>
      <Block title="Stock actuel" state={lvl}>
        {!lvl.data ? <p className="text-sm text-slate-500">Aucun stock enregistré pour cet article.</p> : (
          <div className="rounded-md border border-slate-200 p-3 text-sm">
            <p className="text-base font-semibold text-slate-900">{qty(lvl.data.totalQuantity)} {lvl.data.unit} en stock{lvl.data.belowThreshold && <span className="ml-2"><Badge tone="orange">À réapprovisionner</Badge></span>}</p>
            {lvl.data.threshold !== null && <p className="mt-1 text-slate-600">Seuil d'alerte : {qty(lvl.data.threshold)} · coût moyen : {fmtMoney(lvl.data.avgCost)} · valeur : {fmtMoney(lvl.data.value)}</p>}
            {lvl.data.warehouses.length > 0 && <ul className="mt-2 space-y-0.5 text-slate-700">{lvl.data.warehouses.map((w) => <li key={w.id} className="flex justify-between"><span>{w.name}</span><span className="tabular-nums">{qty(w.quantity)}</span></li>)}</ul>}
          </div>)}
      </Block>
      <Block title="Derniers mouvements" state={mov}>
        {(mov.data ?? []).length === 0 ? <p className="text-sm text-slate-500">Aucun mouvement.</p> : (
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">{mov.data.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div><span className="font-medium">{KIND[m.kind] ?? m.kind}</span><span className="ml-2 text-xs text-slate-500">{fmtDate(m.date)} · {m.warehouseName}{m.sourceNumber ? ` · ${m.sourceNumber}` : ''}</span></div>
              <span className="tabular-nums">{Number(m.quantity) > 0 ? '+' : ''}{qty(m.quantity)}</span>
            </li>))}</ul>)}
      </Block>
    </>
  );
}
