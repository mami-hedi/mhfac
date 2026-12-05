import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../services/api.js';
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from '../../components/ui/index.jsx';
import { ExportButton, Pagination } from '../masterdata/shared.jsx';
import { formatMoney } from '../../utils/format.js';

const field = 'rounded-md border border-slate-300 px-3 py-2 text-sm';
const pctTxt = (v) => (v == null ? '—' : `${Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
const tone = (v) => (v == null ? '' : Number(v) < 0 ? 'text-red-600' : 'text-emerald-700');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(new Date());

function Kpi({ label, value, sub, cls = '' }) {
  return <Card className="p-4"><p className="text-xs uppercase text-slate-500">{label}</p><p className={`mt-1 text-xl font-semibold tabular-nums ${cls}`}>{value}</p>{sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}</Card>;
}
const Cells = ({ r }) => (<>
  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(r.revenue)}</td>
  <td className="px-4 py-2 text-right tabular-nums">{formatMoney(r.cost)}</td>
  <td className={`px-4 py-2 text-right tabular-nums font-medium ${tone(r.grossMargin)}`}>{r.revenueWithCost === '0.000' ? '—' : formatMoney(r.grossMargin)}</td>
  <td className={`px-4 py-2 text-right tabular-nums ${tone(r.marginPct)}`}>{pctTxt(r.marginPct)}</td>
  <td className="px-4 py-2">{r.revenueWithoutCost !== '0.000' && <Badge tone="orange">{formatMoney(r.revenueWithoutCost)} sans coût</Badge>}{r.estimatedCost !== '0.000' && <Badge tone="blue">coût estimé</Badge>}</td>
</>);
const Head = ({ first }) => (<thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">{first}</th><th className="px-4 py-2 text-right">Ventes nettes HT</th><th className="px-4 py-2 text-right">Coût</th><th className="px-4 py-2 text-right">Marge brute</th><th className="px-4 py-2 text-right">Taux</th><th className="px-4 py-2">Qualité</th></tr></thead>);

export default function MarginsPage() {
  const [range, setRange] = useState({ from: `${today().slice(0, 8)}01`, to: today() }); const [tab, setTab] = useState('summary'); const [page, setPage] = useState(1);
  const [sort, setSort] = useState('margin'); const [data, setData] = useState(null); const [detail, setDetail] = useState(null); const [error, setError] = useState('');
  const valid = range.from && range.to && range.from <= range.to;
  useEffect(() => {
    if (!valid) { setData(null); return; }
    let live = true; setData(null); setError('');
    const url = tab === 'summary' ? '/margins/summary' : tab === 'products' ? '/margins/products' : '/margins/invoices';
    api.get(url, { params: { ...range, ...(tab === 'products' ? { sort } : {}), ...(tab === 'invoices' ? { page } : {}) } }).then((r) => { if (live) setData(r.data); }).catch((e) => { if (live) { setError(errorMessage(e)); setData({ data: null }); } });
    return () => { live = false; };
  }, [range.from, range.to, tab, sort, page]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = async (id) => { try { setDetail((await api.get(`/margins/invoices/${id}`)).data.data); } catch (e) { setError(errorMessage(e)); } };
  const d = data?.data;
  return (
    <div className="space-y-4">
      <PageHeader title="Marges et rentabilité" subtitle="Marge brute = ventes nettes HT − coût d'achat des marchandises vendues. Ce n'est pas un bénéfice net : les charges (loyer, salaires, etc.) ne sont pas déduites." actions={tab !== 'summary' && <ExportButton path="/margins/export.csv" params={{ ...range, view: tab }} filename={`marges-${tab}.csv`} onError={setError} />} />
      <Alert tone="error">{error}</Alert>
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm">Du<input type="date" className={`${field} block`} value={range.from} onChange={(e) => { setRange({ ...range, from: e.target.value }); setPage(1); }} /></label>
        <label className="text-sm">Au<input type="date" className={`${field} block`} value={range.to} onChange={(e) => { setRange({ ...range, to: e.target.value }); setPage(1); }} /></label>
        <div className="ml-auto flex gap-1" role="tablist">{[['summary', 'Résumé'], ['products', 'Par article'], ['invoices', 'Par facture']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setPage(1); }} className={`rounded-md px-3 py-2 text-sm ${tab === k ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{l}</button>)}</div>
      </Card>
      {!valid && <Alert tone="error">La date de début dépasse la date de fin.</Alert>}
      {valid && !data && <Spinner />}
      {valid && d && tab === 'summary' && (<>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Ventes nettes HT" value={formatMoney(d.revenue)} sub={`dont sans coût connu : ${formatMoney(d.revenueWithoutCost)}`} />
          <Kpi label="Coût des marchandises" value={formatMoney(d.cost)} sub={d.estimatedCost !== '0.000' ? `dont estimé : ${formatMoney(d.estimatedCost)}` : 'coût réel du stock'} />
          <Kpi label="Marge brute" value={formatMoney(d.grossMargin)} cls={tone(d.grossMargin)} sub={`calculée sur ${pctTxt(d.coveragePct)} des ventes`} />
          <Kpi label="Taux de marge" value={pctTxt(d.marginPct)} cls={tone(d.marginPct)} />
        </div>
        <Card className="p-4 text-sm"><h2 className="mb-2 font-semibold">Évolution par rapport à la période précédente ({d.comparison.period.from} → {d.comparison.period.to})</h2>
          <p>Ventes : <strong>{formatMoney(d.comparison.revenue)}</strong> → <strong>{formatMoney(d.revenue)}</strong> ({Number(d.comparison.change.revenue) >= 0 ? '+' : ''}{formatMoney(d.comparison.change.revenue)})</p>
          <p>Marge brute : <strong>{formatMoney(d.comparison.grossMargin)}</strong> → <strong>{formatMoney(d.grossMargin)}</strong> ({Number(d.comparison.change.grossMargin) >= 0 ? '+' : ''}{formatMoney(d.comparison.change.grossMargin)}{d.comparison.change.marginPctPoints != null && <>, {Number(d.comparison.change.marginPctPoints) >= 0 ? '+' : ''}{d.comparison.change.marginPctPoints} pts</>})</p></Card>
        {d.monthly.length > 0 && <Card className="overflow-x-auto"><table className="w-full text-sm"><Head first="Mois" /><tbody className="divide-y divide-slate-100">{d.monthly.map((m) => <tr key={m.month}><td className="px-4 py-2">{m.month}</td><Cells r={m} /></tr>)}</tbody></table></Card>}
        <p className="text-xs text-slate-500">Méthode : coût réel des sorties de stock (CMUP) lorsque la vente a sorti du stock ; sinon estimation au CMUP actuel signalée « coût estimé ». Services et lignes libres : aucune marge calculée (« sans coût »). Avoirs déduits des ventes ; retours validés restituent leur coût.</p>
      </>)}
      {valid && d && tab === 'products' && (!d.length ? <EmptyState title="Aucune vente sur la période" /> : (
        <Card className="overflow-x-auto"><div className="flex items-center gap-2 p-3 text-sm">Classer par <select className={field} value={sort} onChange={(e) => setSort(e.target.value)}><option value="margin">Marge brute (articles les plus rentables)</option><option value="pct">Taux de marge</option><option value="revenue">Ventes</option></select></div>
          <table className="w-full text-sm"><Head first="Article" /><tbody className="divide-y divide-slate-100">{d.map((r, i) => <tr key={r.id ?? `${r.name}${i}`}><td className="px-4 py-2">{r.name}{r.sku && <span className="ml-2 text-xs text-slate-400">{r.sku}</span>}<div className="text-xs text-slate-500">Qté nette : {Number(r.quantity)}</div></td><Cells r={r} /></tr>)}</tbody></table></Card>))}
      {valid && d && tab === 'invoices' && (!d.length ? <EmptyState title="Aucune facture sur la période" /> : (
        <Card className="overflow-x-auto"><table className="w-full text-sm"><Head first="Pièce" /><tbody className="divide-y divide-slate-100">{d.map((r) => <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => open(r.id)}><td className="px-4 py-2">{r.number} {r.kind === 'credit_note' && <Badge tone="orange">Avoir</Badge>}<div className="text-xs text-slate-500">{r.date} · {r.clientName}</div></td><Cells r={r} /></tr>)}</tbody></table>
          <Pagination meta={data.meta} onPage={setPage} /></Card>))}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Marge par ligne" onClick={() => setDetail(null)}>
          <Card className="max-h-[85vh] w-full max-w-3xl overflow-auto p-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 font-semibold">{detail.number} — marge par ligne</h2>
            <table className="w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th>Ligne</th><th className="text-right">Ventes</th><th className="text-right">Coût</th><th className="text-right">Marge</th><th className="text-right">Taux</th></tr></thead>
              <tbody>{detail.lines.map((l, i) => <tr key={i} className="border-t border-slate-100"><td className="py-2">{l.description}<div className="text-xs text-slate-500">{l.costBasisLabel}</div></td><td className="text-right tabular-nums">{formatMoney(l.revenue)}</td><td className="text-right tabular-nums">{l.cost == null ? '—' : formatMoney(l.cost)}</td><td className={`text-right tabular-nums ${tone(l.grossMargin)}`}>{l.grossMargin == null ? '—' : formatMoney(l.grossMargin)}</td><td className="text-right tabular-nums">{pctTxt(l.marginPct)}</td></tr>)}</tbody></table>
            <div className="mt-3 text-right"><button className="rounded-md bg-slate-100 px-3 py-2 text-sm" onClick={() => setDetail(null)}>Fermer</button></div>
          </Card>
        </div>)}
    </div>
  );
}
