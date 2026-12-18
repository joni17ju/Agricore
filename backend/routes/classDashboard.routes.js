import { Router } from 'express';
import {
  exportClassDashboard,
  getClassDashboard,
  getDashboardLesson,
} from '../controllers/classDashboard.controller.js';
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js';

const router = Router();
// Instructor only; each handler limits the data to the instructor's own sections.
router.get('/instructor/dashboard', requireAuth, requireRole('instructor'), requirePermission('reports.dashboard'), getClassDashboard);
router.get('/instructor/dashboard/export.csv', requireAuth, requireRole('instructor'), requirePermission('students.export'), exportClassDashboard);
router.get('/instructor/dashboard/lessons/:lessonId', requireAuth, requireRole('instructor'), requirePermission('reports.dashboard'), getDashboardLesson);
export default router;
