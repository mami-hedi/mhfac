import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Button, Modal } from '../components/ui/index.jsx';

// Déconnexion automatique après inactivité (délai réglé par l'entreprise ; 0 = désactivée).
// Le client mesure l'activité réelle (souris, clavier, toucher, défilement) et la signale au serveur toutes les 4 minutes d'usage ;
// le serveur ferme lui-même la session si le signal cesse (onglet fermé, navigateur gelé). Avertissement 60 s avant la fin.
const KEY = 'mhfac_last_activity'; // partagé entre onglets : l'activité dans un onglet protège les autres
const PING_EVERY = 4 * 60_000; const WARN_MS = 60_000;
const readShared = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
const writeShared = (t) => { try { localStorage.setItem(KEY, String(t)); } catch { /* sans stockage : suivi local seulement */ } };

export default function IdleGuard() {
  const { idleTimeoutMinutes, logout, status } = useAuth();
  const minutes = idleTimeoutMinutes ?? 0;
  const last = useRef(Date.now()); const lastPing = useRef(Date.now()); const dirty = useRef(false); const lastWrite = useRef(0);
  const [left, setLeft] = useState(null); // secondes restantes quand l'avertissement est affiché

  useEffect(() => {
    if (!minutes || status !== 'authenticated') return undefined;
    const timeout = minutes * 60_000;
    const mark = () => { const n = Date.now(); last.current = n; dirty.current = true; if (n - lastWrite.current > 5000) { lastWrite.current = n; writeShared(n); } };
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'wheel'];
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    mark(); lastPing.current = Date.now();
    const out = () => logout({ idle: true });
    const tick = async () => {
      const lastAct = Math.max(last.current, readShared()); const idle = Date.now() - lastAct;
      if (idle >= timeout) { out(); return; }
      if (idle >= timeout - WARN_MS) { setLeft(Math.ceil((timeout - idle) / 1000)); return; }
      setLeft(null);
      if (dirty.current && Date.now() - lastPing.current >= PING_EVERY) {
        dirty.current = false; lastPing.current = Date.now();
        try { await api.post('/auth/activity'); } catch (e) { if (e?.response?.status === 401) out(); /* réseau coupé : on réessaiera */ }
      }
    };
    const id = setInterval(tick, 5000);
    return () => { clearInterval(id); events.forEach((e) => window.removeEventListener(e, mark)); };
  }, [minutes, status, logout]);

  if (left == null) return null;
  const stay = async () => {
    last.current = Date.now(); writeShared(last.current); setLeft(null);
    try { await api.post('/auth/activity'); lastPing.current = Date.now(); } catch (e) { if (e?.response?.status === 401) logout({ idle: true }); }
  };
  return (
    <Modal title="Toujours là ?" onClose={stay}>
      <p className="text-sm text-slate-600" role="alert">Sans activité de votre part, vous allez être déconnecté(e) dans <strong>{left} s</strong> pour protéger vos données.</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => logout({ idle: true })}>Me déconnecter</Button><Button onClick={stay}>Rester connecté(e)</Button></div>
    </Modal>
  );
}
