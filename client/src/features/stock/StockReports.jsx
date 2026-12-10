// Stock : valorisation (valeur du stock) et liste « à réapprovisionner » (avec création d'un brouillon de commande fournisseur).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, PackageCheck, ShoppingCart } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { api, errorMessage } from '../../services/api.js';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../../components/ui/index.jsx';
import { fmtMoney, todayIso } from '../sales/shared.jsx';

const num = (v) => (v === null || v === undefined ? '—' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 }).format(Number(v)));
const field = 'rounded-md border border-slate-300 px-2 py-1 text-sm';

const Stat = ({ label, value, hint, tone }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === 'warn' ? 'text-amber-700' : 'text-slate-900'}`}>{value}</p>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</div>
);
const Block = ({ title, rows, nameKey, extra }) => (
  <Card className="min-w-0"><h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-800">{title}</h2>
    {rows.length === 0 ? <p className="p-4 text-sm text-slate-500">Aucune donnée.</p> : (
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Nom</th><th className="px-4 py-2 text-right">Articles</th><th className="px-4 py-2 text-right">Valeur</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i}><td className="px-4 py-2">{r[nameKey]}{extra?.(r)}</td><td className="px-4 py-2 text-right tabular-nums">{r.articles}</td><td className="px-4 py-2 text-right tabular-nums font-medium">{fmtMoney(r.value, '')}</td></tr>)}</tbody></table></div>)}
  </Card>
);

// ---------------- Valorisation du stock
export function ValuationPage() {
  const [state, setState] = useState({ loading: true });
  useEffect(() => { api.get('/stock/valuation').then((r) => setState({ d: r.data.data })).catch((e) => setState({ error: errorMessage(e) })); }, []);
  if (state.loading) return <Spinner />;
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  const d = state.d;
  return (
    <>
      <PageHeader title="Valorisation du stock" subtitle="Valeur de votre stock au coût moyen pondéré : quantité en stock × coût moyen de chaque article. Mêmes articles que l'écran Inventaire." />
      {d.articles === 0 ? <EmptyState icon={PackageCheck} title="Aucun article suivi en stock">Activez « Suivre le stock » sur un article, puis enregistrez une entrée de stock.</EmptyState> : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="valuation-stats">
            <Stat label="Valeur totale du stock" value={fmtMoney(d.totalValue)} hint="Hors taxes, coût moyen pondéré" />
            <Stat label="Articles suivis" value={d.articles} />
            <Stat label="Stock sans coût" value={d.withoutCost} tone={d.withoutCost ? 'warn' : undefined} hint="En stock mais coût moyen nul : valeur sous-estimée" />
            <Stat label="Stock négatif" value={d.negativeStock} tone={d.negativeStock ? 'warn' : undefined} hint="Articles dont la quantité est négative" />
          </div>
          {(d.withoutCost > 0 || d.negativeStock > 0) && <Alert tone="info">Certains articles faussent la valorisation (coût nul ou stock négatif). Régularisez-les par une entrée de stock avec le coût d'achat, ou par un ajustement.</Alert>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Par entrepôt" rows={d.byWarehouse} nameKey="name" extra={(r) => r.archived && <Badge tone="neutral">archivé</Badge>} />
            <Block title="Par catégorie" rows={d.byCategory} nameKey="category" />
          </div>
          <Card className="min-w-0"><h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-800">10 articles de plus grande valeur</h2>
            {d.topArticles.length === 0 ? <p className="p-4 text-sm text-slate-500">Aucun article en stock positif.</p> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Article</th><th className="px-4 py-2 text-right">Quantité</th><th className="px-4 py-2 text-right">Coût moyen</th><th className="px-4 py-2 text-right">Valeur</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{d.topArticles.map((r) => <tr key={r.productId}><td className="px-4 py-2">{r.name} <span className="font-mono text-xs text-slate-500">{r.sku}</span></td><td className="px-4 py-2 text-right tabular-nums">{num(r.quantity)} <span className="text-xs text-slate-500">{r.unit}</span></td><td className="px-4 py-2 text-right tabular-nums">{fmtMoney(r.avgCost, '')}</td><td className="px-4 py-2 text-right tabular-nums font-medium">{fmtMoney(r.value, '')}</td></tr>)}</tbody></table></div>)}
          </Card>
          <p className="text-xs text-slate-500">Le coût moyen est global par article (il ne varie pas d'un entrepôt à l'autre). Les articles archivés ou sans suivi de stock ne sont pas comptés. La valeur n'est pas reconstituable à une date passée.</p>
        </div>)}
    </>
  );
}

// ---------------- À réapprovisionner
export function ReorderPage() {
  const { can } = useAuth(); const navigate = useNavigate();
  const [state, setState] = useState({ loading: true }); const [suppliers, setSuppliers] = useState([]);
  const [qty, setQty] = useState({}); const [pick, setPick] = useState({}); const [supplierFor, setSupplierFor] = useState({}); const [busy, setBusy] = useState(''); const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await api.get('/stock/reorder'); const rows = r.data.data;
      setState({ rows, rule: r.data.meta.rule });
      setQty(Object.fromEntries(rows.map((x) => [x.productId, String(Number(x.suggestedQuantity))])));
      setPick(Object.fromEntries(rows.map((x) => [x.productId, !x.alreadyOrdered])));
    } catch (e) { setState({ error: errorMessage(e) }); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (can('purchase.write')) api.get('/suppliers', { params: { limit: 100, status: 'active' } }).then((r) => setSuppliers(r.data.data)).catch(() => {}); }, [can]);
  const groups = useMemo(() => {
    const m = new Map(); for (const r of state.rows ?? []) { const k = r.supplier?.id ?? ''; if (!m.has(k)) m.set(k, { supplier: r.supplier, rows: [] }); m.get(k).rows.push(r); }
    return [...m.entries()].sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[1].supplier.name.localeCompare(b[1].supplier.name)));
  }, [state.rows]);
  const create = async (key, supplierId, rows) => {
    const lines = rows.filter((r) => pick[r.productId] && Number(String(qty[r.productId]).replace(',', '.')) > 0).map((r) => ({ productId: r.productId, quantity: String(qty[r.productId]).replace(',', '.') }));
    if (!supplierId) { setError('Choisissez le fournisseur de cette commande.'); return; }
    if (!lines.length) { setError('Cochez au moins un article avec une quantité supérieure à zéro.'); return; }
    setBusy(key); setError('');
    try { const r = await api.post('/purchase-orders', { supplierId, issueDate: todayIso(), lines }); navigate(`/purchases/orders/${r.data.data.id}`); }
    catch (e) { setError(errorMessage(e)); setBusy(''); }
  };
  if (state.loading) return <Spinner />;
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  return (
    <>
      <PageHeader title="À réapprovisionner" subtitle="Articles dont le stock a atteint le seuil d'alerte. Vérifiez les quantités, puis créez un brouillon de commande par fournisseur : rien n'est envoyé ni confirmé." />
      <div className="mb-4"><Alert tone="error" onClose={() => setError('')}>{error}</Alert></div>
      {state.rows.length === 0 ? <EmptyState icon={PackageCheck} title="Rien à réapprovisionner">Aucun article n'a atteint son seuil d'alerte. Les seuils se règlent sur chaque article (menu Articles).</EmptyState> : (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">{state.rule}. Le fournisseur proposé est celui de votre dernier achat de l'article ; les « déjà commandé » sont les commandes fournisseur confirmées pas encore reçues.</p>
          {groups.map(([key, g]) => {
            const supplierId = g.supplier?.id ?? supplierFor[key] ?? ''; const k = key || 'none';
            return (
              <Card key={k} className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                  <h2 className="text-sm font-semibold text-slate-800">{g.supplier ? g.supplier.name : 'Fournisseur à choisir'} <span className="font-normal text-slate-500">· {g.rows.length} article{g.rows.length > 1 ? 's' : ''}</span></h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {!g.supplier && can('purchase.write') && <select aria-label="Fournisseur de la commande" value={supplierFor[key] ?? ''} onChange={(e) => setSupplierFor({ ...supplierFor, [key]: e.target.value })} className={field}><option value="">Choisir un fournisseur…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
                    {can('purchase.write') ? <Button loading={busy === k} onClick={() => create(k, supplierId, g.rows)}><ShoppingCart size={16} aria-hidden /> Créer le brouillon de commande</Button> : <span className="text-xs text-slate-500">Droit « achats : écriture » requis pour commander</span>}
                  </div>
                </div>
                <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2" /><th className="px-4 py-2">Article</th><th className="px-4 py-2 text-right">Stock</th><th className="px-4 py-2 text-right">Seuil</th><th className="px-4 py-2 text-right">Déjà commandé</th><th className="px-4 py-2 text-right">Quantité à commander</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{g.rows.map((r) => (
                    <tr key={r.productId}>
                      <td className="px-4 py-2"><input type="checkbox" aria-label={`Inclure ${r.name} dans la commande`} checked={!!pick[r.productId]} onChange={(e) => setPick({ ...pick, [r.productId]: e.target.checked })} /></td>
                      <td className="px-4 py-2"><Link to="/products" className="font-medium text-slate-900 hover:underline">{r.name}</Link> <span className="font-mono text-xs text-slate-500">{r.sku}</span>{r.alreadyOrdered && <span className="ml-2"><Badge tone="green">déjà commandé</Badge></span>}</td>
                      <td className="px-4 py-2 text-right tabular-nums"><span className={Number(r.quantity) <= 0 ? 'font-medium text-red-700' : ''}>{num(r.quantity)}</span> <span className="text-xs text-slate-500">{r.unit}</span></td>
                      <td className="px-4 py-2 text-right tabular-nums">{num(r.threshold)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{Number(r.onOrder) ? num(r.onOrder) : '—'}</td>
                      <td className="px-4 py-2 text-right"><input aria-label={`Quantité à commander ${r.name}`} inputMode="decimal" value={qty[r.productId] ?? ''} onChange={(e) => setQty({ ...qty, [r.productId]: e.target.value })} className={`${field} w-24 text-right tabular-nums`} /></td>
                    </tr>))}</tbody></table></div>
              </Card>);
          })}
          <p className="flex items-center gap-1 text-xs text-slate-500"><AlertTriangle size={12} aria-hidden /> Le prix de chaque ligne vient du prix d'achat de l'article ; vous le modifiez dans la commande avant de la confirmer.</p>
        </div>)}
    </>
  );
}
