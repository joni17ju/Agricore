import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { getSectionSettings, listHiddenLevels, listSettingSections, saveLevelSettings } from '../controllers/gameSettings.controller.js';

const router = Router();
// Game settings belong to the administrator (the program head).
const instructor = [requireAuth, requireAdmin];

router.get('/game-settings/sections', ...instructor, listSettingSections);
router.get('/game-settings/hidden', ...instructor, listHiddenLevels);
router.get('/game-settings', ...instructor, getSectionSettings);
router.put('/game-settings/:missionId', ...instructor, saveLevelSettings);

export default router;
