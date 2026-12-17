import { Router } from 'express';
import { createMission, deleteMission, getMission, listMissions, updateMission, listArchivedMissions, unarchiveMission } from '../controllers/mission.controller.js';
import { requireAuth, requireContentManager } from '../middleware/auth.js';

const router = Router();
router.get('/missions', requireAuth, listMissions);
router.get('/missions/archived', requireAuth, requireContentManager, listArchivedMissions);
router.get('/missions/:id', requireAuth, getMission);
router.post('/missions/:id/unarchive', requireAuth, requireContentManager, unarchiveMission);
router.post('/missions', requireAuth, requireContentManager, createMission);
router.patch('/missions/:id', requireAuth, requireContentManager, updateMission);
router.delete('/missions/:id', requireAuth, requireContentManager, deleteMission);
export default router;
