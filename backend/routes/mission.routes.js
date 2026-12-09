import { Router } from 'express';
import { createMission, deleteMission, getMission, listMissions, updateMission, listArchivedMissions, unarchiveMission } from '../controllers/mission.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/missions', requireAuth, listMissions);
router.get('/missions/archived', requireAuth, requireRole('instructor'), requireContentEditor, listArchivedMissions);
router.get('/missions/:id', requireAuth, getMission);
router.post('/missions/:id/unarchive', requireAuth, requireRole('instructor'), requireContentEditor, unarchiveMission);
router.post('/missions', requireAuth, requireRole('instructor'), requireContentEditor, createMission);
router.patch('/missions/:id', requireAuth, requireRole('instructor'), requireContentEditor, updateMission);
router.delete('/missions/:id', requireAuth, requireRole('instructor'), requireContentEditor, deleteMission);
export default router;
