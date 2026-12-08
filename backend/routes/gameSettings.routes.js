import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getSectionSettings, listHiddenLevels, listSettingSections, saveLevelSettings } from '../controllers/gameSettings.controller.js';

const router = Router();
const instructor = [requireAuth, requireRole('instructor')];

router.get('/game-settings/sections', ...instructor, listSettingSections);
router.get('/game-settings/hidden', ...instructor, listHiddenLevels);
router.get('/game-settings', ...instructor, getSectionSettings);
router.put('/game-settings/:missionId', ...instructor, saveLevelSettings);

export default router;
