import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Upload } from 'lucide-react';
import { api, errorMessage } from '../../services/api.js';
import { Alert, Button, Modal } from '../../components/ui/index.jsx';

export function Pagination({ meta, onPage }) {
  if (!meta || meta.total === 0) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
      <span>{meta.total} résultat{meta.total > 1 ? 's' : ''} · page {meta.page}/{meta.pages}</span>
      <div className="flex gap-1">
        <Button variant="secondary" aria-label="Page précédente" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft size={16} /></Button>
        <Button variant="secondary" aria-label="Page suivante" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}><ChevronRight size={16} /></Button>
      </div>
    </div>
  );
}

// Export via l'API authentifiee (le jeton est en memoire : un simple lien <a> ne l'enverrait pas).
export async function downloadCsv(path, params, filename) {
  const r = await api.get(path, { params, responseType: 'blob' });
  const url = URL.createObjectURL(r.data);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export function ExportButton({ path, params, filename, onError, label = 'Exporter' }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="secondary" loading={busy} onClick={async () => { setBusy(true); try { await downloadCsv(path, params, filename); } catch (e) { onError?.(errorMessage(e)); } finally { setBusy(false); } }}>
      <Download size={16} aria-hidden /> {label}
    </Button>
  );
}

// Import intelligent en 2 temps : analyse (dryRun, rien n'est écrit) puis confirmation.
// Chaque ligne est classée : nouvelle (importée), doublon (ignorée sauf mise à jour confirmée) ou incorrecte (rejetée, jamais bloquante).
const csvCell = (v) => { const t = String(v ?? '').replace(/"/g, '""'); return /^[=+\-@]/.test(t) ? `"'${t}"` : `"${t}"`; };
function downloadReport(res, fileName) {
  const rows = [...res.errors.map((e) => ['Incorrecte', e.line, e.message]), ...res.duplicates.map((d) => [d.updated ? 'Doublon mis à jour' : 'Doublon ignoré', d.line, d.message])].sort((x, y) => x[1] - y[1]);
  const csv = `\uFEFFStatut;Ligne;Détail\r\n${rows.map((r) => r.map(csvCell).join(';')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `rapport-import-${(fileName || 'fichier').replace(/\.csv$/i, '')}.csv`; a.click(); URL.revokeObjectURL(url);
}
export function ImportModal({ path, title, columnsHint, onClose, onDone }) {
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [update, setUpdate] = useState(false); const [confirmUpdate, setConfirmUpdate] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef();

  const pick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(''); setPreview(null); setResult(null); setUpdate(false); setConfirmUpdate(false);
    if (f.size > 800_000) { setError('Fichier trop volumineux (800 Ko maximum, 1000 lignes).'); return; }
    setFileName(f.name); setCsv(await f.text());
  };
  const run = async (dryRun) => {
    setBusy(true); setError('');
    try {
      const r = await api.post(`${path}/import`, { csv, dryRun, updateExisting: !dryRun && update && confirmUpdate });
      if (dryRun) setPreview(r.data.data); else { setResult(r.data.data); setPreview(null); }
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const existingDup = preview ? preview.duplicates.filter((d) => d.kind === 'existing').length : 0;
  const finish = () => { if (result) onDone(result); else onClose(); };
  return (
    <Modal title={title} onClose={result ? finish : onClose} size="lg">
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        {!result && <>
          <p className="text-sm text-slate-600">Fichier CSV (séparateur « ; » ou « , », encodage UTF-8). {columnsHint}</p>
          <div className="flex items-center gap-3">
            <input ref={input} type="file" accept=".csv,text/csv" onChange={pick} className="hidden" aria-label="Fichier CSV" />
            <Button variant="secondary" onClick={() => input.current.click()}><Upload size={16} aria-hidden /> Choisir un fichier</Button>
            <span className="truncate text-sm text-slate-500">{fileName || 'Aucun fichier'}</span>
          </div>
        </>}
        {preview && (
          <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm" data-testid="import-preview">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-center">
              <div className="rounded bg-white p-2"><div className="text-lg font-semibold">{preview.total}</div><div className="text-xs text-slate-500">lignes</div></div>
              <div className="rounded bg-white p-2"><div className="text-lg font-semibold text-emerald-700" data-testid="imp-new">{preview.newCount}</div><div className="text-xs text-slate-500">nouvelles</div></div>
              <div className="rounded bg-white p-2"><div className="text-lg font-semibold text-amber-700" data-testid="imp-dup">{preview.duplicateCount}</div><div className="text-xs text-slate-500">doublons</div></div>
              <div className="rounded bg-white p-2"><div className="text-lg font-semibold text-red-700" data-testid="imp-err">{preview.errorCount}</div><div className="text-xs text-slate-500">incorrectes</div></div>
            </div>
            <p>{preview.newCount} nouveau(x) enregistrement(s) peu(ven)t être importé(s). {preview.duplicateCount} doublon(s) sera(ont) ignoré(s) et {preview.errorCount} ligne(s) nécessite(nt) une correction.</p>
            {preview.errors.length > 0 && (<ul className="max-h-32 list-disc space-y-1 overflow-y-auto pl-5 text-red-700">{preview.errors.slice(0, 50).map((x, i) => <li key={i}>Ligne {x.line} : {x.message}</li>)}</ul>)}
            {preview.duplicates.length > 0 && (<ul className="max-h-32 list-disc space-y-1 overflow-y-auto pl-5 text-amber-800">{preview.duplicates.slice(0, 50).map((x, i) => <li key={i}>Ligne {x.line} : {x.message}</li>)}</ul>)}
            {existingDup > 0 && (
              <div className="rounded border border-amber-300 bg-amber-50 p-2">
                <label className="flex items-start gap-2"><input type="checkbox" checked={update} onChange={(e) => { setUpdate(e.target.checked); setConfirmUpdate(false); }} className="mt-1" /> <span>Mettre aussi à jour les {existingDup} enregistrement(s) existant(s) avec les colonnes renseignées du fichier (par défaut : ignorés, données existantes intactes).</span></label>
                {update && <label className="mt-2 flex items-start gap-2 font-medium"><input type="checkbox" checked={confirmUpdate} onChange={(e) => setConfirmUpdate(e.target.checked)} className="mt-1" /> <span>Je confirme : les valeurs actuelles de ces enregistrements seront remplacées.</span></label>}
              </div>)}
          </div>
        )}
        {result && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm" data-testid="import-result">
            <p className="font-semibold">Importation terminée :</p>
            <p>{result.created} enregistrement(s) importé(s).{result.updated > 0 && <> {result.updated} mis à jour.</>}</p>
            <p>{result.ignored} doublon(s) ignoré(s).</p>
            <p>{result.rejected} ligne(s) rejetée(s).</p>
          </div>)}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {(preview ? preview.errors.length + preview.duplicates.length > 0 : result && result.errors.length + result.duplicates.length > 0) && (
            <Button variant="secondary" onClick={() => downloadReport(preview ?? result, fileName)}><Download size={16} aria-hidden /> Télécharger le rapport</Button>)}
          {result ? <Button onClick={finish}>Fermer</Button> : <>
            <Button variant="secondary" onClick={onClose}>Annuler l'importation</Button>
            <Button variant="secondary" disabled={!csv} loading={busy} onClick={() => run(true)}>{preview ? 'Réanalyser' : 'Analyser'}</Button>
            {preview && (preview.newCount > 0 || (update && confirmUpdate && existingDup > 0)) && (
              <Button loading={busy} onClick={() => run(false)}>{update && confirmUpdate ? 'Importer et mettre à jour' : `Importer les ${preview.newCount} nouvelle(s) uniquement`}</Button>)}
          </>}
        </div>
      </div>
    </Modal>
  );
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
