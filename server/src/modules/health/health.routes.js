import { Router } from 'express';
import { pingDb } from '../../config/db.js';
import { reportHealth } from '../../core/uptime-alert.js';

const router = Router();

// Sonde « vivant » sans base de données : pour un ping toutes les 5 min qui garde le service éveillé sans solliciter TiDB.
router.get('/live', (_req, res) => res.json({ data: { status: 'ok', service: 'mhfac-api', uptimeSeconds: Math.round(process.uptime()) } }));

// Sonde complète (base de données incluse) : à surveiller depuis l'extérieur ; 503 si la base ne répond pas ou trop lentement.
router.get('/', async (_req, res) => {
  let db = 'up'; const t0 = Date.now();
  try {
    await Promise.race([pingDb(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))]);
  } catch {
    db = 'down';
  }
  reportHealth(db === 'up').catch(() => {}); // alerte e-mail (ALERT_EMAIL) en cas de base indisponible
  res.status(db === 'up' ? 200 : 503).json({
    data: { status: db === 'up' ? 'ok' : 'degraded', db, service: 'mhfac-api', time: new Date().toISOString(), dbMs: Date.now() - t0, uptimeSeconds: Math.round(process.uptime()) },
  });
});

export default router;
