import { Router } from 'express';
import { exportStudentPerformance, getStudentPerformance } from '../controllers/studentPerformance.controller.js';
import { instructorReportExport } from '../controllers/reports.controller.js';
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js';

const router = Router();
// Instructors see their own sections; the administrator sees every section.
router.get('/performance', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.view'), getStudentPerformance);
router.get('/performance/export.csv', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.export'), exportStudentPerformance);
// Grades export (Excel or CSV): own sections only, checked on the server; needs "Export grades".
router.get('/instructor/reports/export', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.exportGrades'), instructorReportExport);
export default router;
