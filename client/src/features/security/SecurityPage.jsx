import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../../services/api.js';
import { Alert, Button, Card, EmptyState, PageHeader, Spinner, Badge } from '../../components/ui/index.jsx';
import { Pagination } from '../masterdata/shared.jsx';

const dt = (v) => (v ? new Date(v).toLocaleString('fr-FR', { timeZone: 'Africa/Tunis' }) : '—');
const field = 'block w-full rounded-md border border-slate-300 px-3 py-2 text-sm';
const EVENTS = { 'auth.login': 'Connexion', 'auth.login_failed': 'Échec de connexion', 'auth.logout': 'Déconnexion', 'auth.session_idle_expired': 'Fermée pour inactivité', 'auth.session_revoked': 'Session fermée', 'auth.password_reset': 'Mot de passe réinitialisé', 'user.password_reset_requested': 'Réinitialisation demandée' };

export default function SecurityPage() {
  const [idle, setIdle] = useState(null); const [idleSaved, setIdleSaved] = useState(null);
  const [sessions, setSessions] = useState(null); const [hist, setHist] = useState(null); const [page, setPage] = useState(1);
  const [notice, setNotice] = useState({ tone: 'success', text: '' }); const [busy, setBusy] = useState('');
  const fail = (e) => setNotice({ tone: 'error', text: errorMessage(e) });

  const loadSessions = useCallback(async () => { try { setSessions((await api.get('/users/sessions')).data.data); } catch (e) { fail(e); } }, []);
  const loadHist = useCallback(async () => { try { setHist((await api.get('/users/login-history', { params: { page, limit: 20 } })).data); } catch (e) { fail(e); } }, [page]);
  useEffect(() => { api.get('/companies/current/settings').then((r) => { const v = r.data.data?.security?.idleTimeoutMinutes ?? 60; setIdle(v); setIdleSaved(v); }).catch(fail); }, []);
  useEffect(() => { loadSessions(); }, [loadSessions]);
  useEffect(() => { loadHist(); }, [loadHist]);

  const valid = Number.isInteger(Number(idle)) && (Number(idle) === 0 || (Number(idle) >= 5 && Number(idle) <= 480));
  const saveIdle = async () => {
    setBusy('idle'); setNotice({ tone: 'success', text: '' });
    try { await api.patch('/companies/current/settings', { security: { idleTimeoutMinutes: Number(idle) } }); setIdleSaved(Number(idle)); setNotice({ tone: 'success', text: 'Délai d\'inactivité enregistré. Il s\'applique à la prochaine connexion de chaque utilisateur.' }); } catch (e) { fail(e); } finally { setBusy(''); }
  };
  const revoke = async (s) => {
    if (!window.confirm(`Fermer cette session (${s.userName}, ${s.device}) ?`)) return;
    setBusy(`s-${s.id}`); setNotice({ tone: 'success', text: '' });
    try { await api.delete(`/users/sessions/${s.id}`); setNotice({ tone: 'success', text: 'Session fermée. L\'accès actuel peut rester valable jusqu\'à 15 minutes au plus.' }); await loadSessions(); } catch (e) { fail(e); } finally { setBusy(''); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Sécurité et sessions" subtitle="Qui est connecté, depuis quel appareil, et délai de déconnexion automatique." />
      {notice.text && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold text-slate-900">Déconnexion automatique après inactivité</h2>
        {idle == null ? <Spinner /> : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Délai (minutes)
              <input type="number" min="0" max="480" className={`${field} w-40`} value={idle} onChange={(e) => setIdle(e.target.value)} /></label>
            <Button onClick={saveIdle} loading={busy === 'idle'} disabled={!valid || Number(idle) === idleSaved}>Enregistrer</Button>
            <p className="text-xs text-slate-500">0 = désactivée, sinon entre 5 et 480 minutes. Un avertissement s'affiche 60 secondes avant la déconnexion.</p>
          </div>
        )}
        {!valid && idle != null && <p className="text-xs text-red-600">Saisissez 0, ou une valeur entre 5 et 480.</p>}
      </Card>

      <Card className="overflow-x-auto">
        <div className="px-4 pt-4"><h2 className="font-semibold text-slate-900">Sessions actives</h2>
          <p className="text-xs text-slate-500">Fermer une session déconnecte l'appareil ; l'accès déjà ouvert peut rester valable jusqu'à 15 minutes.</p></div>
        {!sessions ? <Spinner /> : !sessions.length ? <EmptyState title="Aucune session active" /> : (
          <table className="mt-2 w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Utilisateur</th><th className="px-4 py-2">Appareil</th><th className="px-4 py-2">Adresse IP</th><th className="px-4 py-2">Début</th><th className="px-4 py-2">Dernière activité</th><th className="px-4 py-2" /></tr></thead>
            <tbody className="divide-y divide-slate-100">{sessions.map((s) => (
              <tr key={s.id}><td className="px-4 py-2">{s.userName}</td><td className="px-4 py-2">{s.device}</td><td className="px-4 py-2">{s.ip ?? '—'}</td><td className="whitespace-nowrap px-4 py-2">{dt(s.startedAt ?? s.createdAt)}</td><td className="whitespace-nowrap px-4 py-2">{dt(s.lastActivityAt)}</td>
                <td className="px-4 py-2 text-right"><Button variant="secondary" loading={busy === `s-${s.id}`} onClick={() => revoke(s)}>Fermer la session</Button></td></tr>
            ))}</tbody>
          </table>
        )}
      </Card>

      <Card className="overflow-x-auto">
        <div className="px-4 pt-4"><h2 className="font-semibold text-slate-900">Historique des connexions</h2></div>
        {!hist ? <Spinner /> : !hist.data.length ? <EmptyState title="Aucun événement" /> : (<>
          <table className="mt-2 w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Utilisateur</th><th className="px-4 py-2">Événement</th><th className="px-4 py-2">IP</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{hist.data.map((h, i) => (
              <tr key={i}><td className="whitespace-nowrap px-4 py-2">{dt(h.at)}</td><td className="px-4 py-2">{h.userName ?? h.email ?? '—'}</td>
                <td className="px-4 py-2"><Badge tone={h.success ? 'green' : 'red'}>{h.label ?? EVENTS[h.event] ?? h.event}</Badge></td><td className="px-4 py-2">{h.ip ?? '—'}</td></tr>
            ))}</tbody>
          </table>
          <Pagination meta={hist.meta} onPage={setPage} />
        </>)}
      </Card>
    </div>
  );
}
