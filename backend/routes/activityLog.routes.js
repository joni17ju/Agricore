import { Router } from 'express';
import { activityOptions, exportActivity, listActivity } from '../controllers/activityLog.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';

const router = Router();
const viewer = [requireAuth, requireRole('instructor'), requireContentEditor];
router.get('/activity-log', ...viewer, listActivity);
router.get('/activity-log/options', ...viewer, activityOptions);
router.get('/activity-log/export', ...viewer, exportActivity);
export default router;
