import { Router } from 'express';
import { exportModuleActivity, moduleActivity } from '../controllers/activityLog.controller.js';
import { requireAuth, requireContentEditor } from '../middleware/auth.js';

const router = Router();
const viewer = [requireAuth, requireContentEditor];
router.get('/modules/:moduleId/activity', ...viewer, moduleActivity);
router.get('/modules/:moduleId/activity/export', ...viewer, exportModuleActivity);
export default router;
