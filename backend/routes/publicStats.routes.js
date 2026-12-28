import { Router } from 'express';
import { publicStats } from '../utils/publicStats.js';

const router = Router();

/** GET /api/public/stats: counts for the home page. No sign in needed, nothing personal. */
router.get('/public/stats', async (req, res) => res.json(await publicStats()));

export default router;
