// Déclencheur externe (cron-job.org, GitHub Actions…) : réveille le service gratuit de Render et lance les relances automatiques.
// Protégé par CRON_SECRET (variable Render) ; sans cette variable, la route n'existe pas (404).
import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { HttpError } from '../../utils/httpError.js';
import { asyncHandler } from '../../middlewares/asyncHandler.js';
import { runAutoReminders } from '../payments/reminders.auto.js';

const router = Router();
router.use(rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false }));
const same = (a, b) => { const x = crypto.createHash('sha256').update(a).digest(); const y = crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(x, y); };
router.post('/run-reminders', asyncHandler(async (req, res) => {
  if (!env.CRON_SECRET) throw new HttpError(404, 'NOT_FOUND', 'Introuvable');
  const given = String(req.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!given || !same(given, env.CRON_SECRET)) throw new HttpError(401, 'UNAUTHORIZED', 'Jeton invalide');
  res.json({ data: await runAutoReminders() });
}));
export default router;
