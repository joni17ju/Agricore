import { Router } from 'express';
import { getPestDex } from '../controllers/pestDex.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
// The signed-in student's own Pest Dex (Module 3), from their submitted attempts.
router.get('/pestDex', requireAuth, getPestDex);
export default router;
