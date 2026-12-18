import { Router } from 'express';
import { getLeaderboard } from '../controllers/leaderboard.controller.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

const router = Router();
router.get('/leaderboard', requireAuth, requirePermission('reports.leaderboard'), getLeaderboard);
export default router;
