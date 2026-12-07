import { useCallback, useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Star, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../../services/api.js';
import { Alert, Badge, Button, Input, Modal, Select, Spinner } from '../../components/ui/index.jsx';

const EMPTY = { label: '', recipientName: '', phone: '', address: '', governorate: '', postalCode: '', instructions: '', isDefault: false };
export const oneLine = (a) => [a.address, [a.postalCode, a.governorate].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/** Liste déroulante « adresse de livraison » d'un client. value = identifiant de l'adresse, '' = adresse principale. */
export function DeliveryAddressSelect({ clientId, value, onChange, current, disabled, preselectDefault = false, label = 'Adresse de livraison' }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true; setData(null);
    if (!clientId) return undefined;
    api.get(`/clients/${clientId}/addresses`).then((r) => {
      if (!alive) return; setData(r.data.data);
      if (preselectDefault && !value) { const d = r.data.data.addresses.find((a) => a.isDefault); if (d) onChange(d.id, d, r.data.data.principal); }
    }).catch(() => alive && setData({ principal: null, addresses: [] }));
    return () => { alive = false; };
  }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!clientId || !data || (!data.addresses.length && !value)) return null; // client sans adresse supplémentaire : rien à choisir
  const known = data.addresses.some((a) => a.id === value);
  return (
    <Select label={label} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value || null, data.addresses.find((a) => a.id === e.target.value) ?? null, data.principal)}
      hint={data.addresses.find((a) => a.id === value)?.instructions}>
      <option value="">Adresse principale{data.principal?.address ? ` — ${data.principal.address}` : ''}</option>
      {data.addresses.map((a) => <option key={a.id} value={a.id}>{a.label}{a.isDefault ? ' (par défaut)' : ''} — {a.address}</option>)}
      {value && !known && <option value={value}>{current?.label ?? 'Adresse'} (archivée) — {current?.address ?? ''}</option>}
    </Select>
  );
}

export function ClientAddressesModal({ client, canWrite, onClose }) {
  const [data, setData] = useState(null); const [edit, setEdit] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [showArchived, setShowArchived] = useState(false);
  const base = `/clients/${client.id}/addresses`;
  const load = useCallback(async () => { try { setData((await api.get(base, { params: { includeArchived: showArchived } })).data.data); } catch (e) { setErr(errorMessage(e)); } }, [base, showArchived]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); await load(); return true; } catch (e) { setErr(errorMessage(e)); return false; } finally { setBusy(false); } };
  const set = (k) => (e) => setEdit((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const save = async () => {
    const body = { label: edit.label, recipientName: edit.recipientName, phone: edit.phone, address: edit.address, governorate: edit.governorate, postalCode: edit.postalCode, instructions: edit.instructions, isDefault: !!edit.isDefault };
    const done = await run(() => (edit.id ? api.patch(`${base}/${edit.id}`, body) : api.post(base, body)));
    if (done) setEdit(null);
  };
  const del = (a) => { if (window.confirm(`Supprimer l'adresse « ${a.label} » ?`)) run(() => api.delete(`${base}/${a.id}`)); };

  return (
    <Modal title={`Adresses de livraison — ${client.name}`} onClose={onClose} size="lg">
      <div className="space-y-3">
        {err && <Alert tone="error">{err}</Alert>}
        {!data ? <Spinner /> : edit ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Libellé *" placeholder="Dépôt Sousse, Chantier…" value={edit.label} onChange={set('label')} maxLength={100} />
            <Input label="Destinataire" value={edit.recipientName ?? ''} onChange={set('recipientName')} maxLength={190} />
            <Input label="Téléphone du destinataire" value={edit.phone ?? ''} onChange={set('phone')} maxLength={40} />
            <Input label="Adresse *" value={edit.address} onChange={set('address')} maxLength={255} />
            <Input label="Gouvernorat" value={edit.governorate ?? ''} onChange={set('governorate')} maxLength={100} />
            <Input label="Code postal" value={edit.postalCode ?? ''} onChange={set('postalCode')} maxLength={20} />
            <div className="sm:col-span-2"><Input label="Consignes de livraison" placeholder="Horaires, accès, personne à contacter…" value={edit.instructions ?? ''} onChange={set('instructions')} maxLength={500} /></div>
            <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2"><input type="checkbox" className="h-4 w-4" checked={!!edit.isDefault} onChange={set('isDefault')} /> Adresse proposée par défaut sur les nouveaux documents</label>
            <div className="flex justify-end gap-2 sm:col-span-2"><Button variant="secondary" onClick={() => setEdit(null)}>Annuler</Button><Button loading={busy} disabled={!edit.label.trim() || edit.address.trim().length < 3} onClick={save}>Enregistrer</Button></div>
          </div>
        ) : (<>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"><div className="font-medium text-slate-900">Adresse principale <span className="text-xs font-normal text-slate-500">(fiche client)</span></div>
            <div className="text-slate-600">{data.principal.address ? oneLine(data.principal) : 'Aucune adresse renseignée sur la fiche client.'}</div></div>
          {!data.addresses.length && <p className="text-sm text-slate-500">Aucune adresse de livraison supplémentaire.</p>}
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {data.addresses.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div className="min-w-0"><div className="font-medium text-slate-900">{a.label} {a.isDefault && <Badge tone="green">Par défaut</Badge>} {a.status === 'archived' && <Badge tone="neutral">Archivée</Badge>}</div>
                  <div className="text-slate-600">{oneLine(a)}</div>
                  {(a.recipientName || a.phone) && <div className="text-xs text-slate-500">{[a.recipientName, a.phone].filter(Boolean).join(' · ')}</div>}
                  {a.instructions && <div className="text-xs italic text-slate-500">{a.instructions}</div>}</div>
                {canWrite && <div className="flex shrink-0 gap-1">
                  {a.status === 'active' && !a.isDefault && <Button variant="ghost" aria-label={`Définir ${a.label} par défaut`} title="Définir par défaut" onClick={() => run(() => api.patch(`${base}/${a.id}`, { isDefault: true }))}><Star size={15} /></Button>}
                  <Button variant="ghost" aria-label={`Modifier ${a.label}`} onClick={() => setEdit({ ...EMPTY, ...a })}><Pencil size={15} /></Button>
                  <Button variant="ghost" aria-label={`${a.status === 'active' ? 'Archiver' : 'Restaurer'} ${a.label}`} onClick={() => run(() => api.post(`${base}/${a.id}/${a.status === 'active' ? 'archive' : 'restore'}`))}>{a.status === 'active' ? <Archive size={15} /> : <ArchiveRestore size={15} />}</Button>
                  <Button variant="ghost" aria-label={`Supprimer ${a.label}`} onClick={() => del(a)}><Trash2 size={15} className="text-red-600" /></Button>
                </div>}
              </li>))}
          </ul>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" className="h-4 w-4" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Afficher les adresses archivées</label>
            {canWrite && <Button onClick={() => setEdit({ ...EMPTY })}>+ Nouvelle adresse</Button>}
          </div>
          <p className="text-xs text-slate-500">Une adresse déjà utilisée sur un document ne peut pas être supprimée, seulement archivée. Les documents déjà établis gardent l'adresse telle qu'elle était.</p>
        </>)}
      </div>
    </Modal>
  );
}
