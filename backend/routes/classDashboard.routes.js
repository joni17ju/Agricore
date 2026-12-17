import { Router } from 'express';
import {
  exportClassDashboard,
  getClassDashboard,
  getDashboardLesson,
  getDashboardStudent,
} from '../controllers/classDashboard.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
// Instructor only; each handler limits the data to the instructor's own sections.
router.get('/instructor/dashboard', requireAuth, requireRole('instructor'), getClassDashboard);
router.get('/instructor/dashboard/export.csv', requireAuth, requireRole('instructor'), exportClassDashboard);
router.get('/instructor/dashboard/students/:studentId', requireAuth, requireRole('instructor'), getDashboardStudent);
router.get('/instructor/dashboard/lessons/:lessonId', requireAuth, requireRole('instructor'), getDashboardLesson);
export default router;
