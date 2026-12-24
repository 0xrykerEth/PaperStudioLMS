import { Router } from 'express';
import { branding } from '../config/env.js';

// Public: the client calls this on startup to apply the institute's name, logo and colours.
const router = Router();
router.get('/', (_req, res) => res.json(branding));
export default router;
