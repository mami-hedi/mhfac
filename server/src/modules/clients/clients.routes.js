import { Router } from 'express';
import { makePartiesModule } from '../parties/parties.js';
import addressesRouter from './client-addresses.js';

const router = Router();
router.use(addressesRouter); // chemins /:clientId/addresses… (plus profonds que /:id, aucun conflit)
router.use(makePartiesModule({ table: 'clients', perm: 'client', prefix: 'CLI', label: 'Client', auditPrefix: 'client' }));
export default router;
