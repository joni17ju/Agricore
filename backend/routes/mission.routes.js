import { Router } from 'express';
import { createMission, deleteMission, getMission, listMissions, updateMission, listArchivedMissions, unarchiveMission } from '../controllers/mission.controller.js';
import { requireAuth, requireContentManager, requirePermission } from '../middleware/auth.js';

const router = Router();
router.get('/missions', requireAuth, requirePermission('content.view'), listMissions);
router.get('/missions/archived', requireAuth, requireContentManager, requirePermission('content.view'), listArchivedMissions);
router.get('/missions/:id', requireAuth, requirePermission('content.view'), getMission);
router.post('/missions/:id/unarchive', requireAuth, requireContentManager, requirePermission('content.organize'), unarchiveMission);
router.post('/missions', requireAuth, requireContentManager, requirePermission('content.missions'), createMission);
router.patch('/missions/:id', requireAuth, requireContentManager, requirePermission('content.missions'), updateMission);
router.delete('/missions/:id', requireAuth, requireContentManager, requirePermission('content.organize'), deleteMission);
export default router;
