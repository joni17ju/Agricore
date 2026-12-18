import { Router } from 'express';
import { exportModuleActivity, moduleActivity } from '../controllers/activityLog.controller.js';
import { requireAuth, requireContentManager, requirePermission } from '../middleware/auth.js';

const router = Router();
const viewer = [requireAuth, requireContentManager];
router.get('/modules/:moduleId/activity', ...viewer, requirePermission('content.view'), moduleActivity);
router.get('/modules/:moduleId/activity/export', ...viewer, requirePermission('content.view'), exportModuleActivity);
export default router;
