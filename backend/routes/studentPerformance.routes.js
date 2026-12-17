import { Router } from 'express';
import { exportStudentPerformance, getStudentPerformance } from '../controllers/studentPerformance.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
// Instructors see their own sections; the administrator sees every section.
router.get('/performance', requireAuth, requireRole('instructor', 'admin'), getStudentPerformance);
router.get('/performance/export.csv', requireAuth, requireRole('instructor', 'admin'), exportStudentPerformance);
export default router;
