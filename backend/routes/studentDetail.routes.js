import { Router } from 'express';
import { getStudentAvatar, getStudentDetail, postStudentReminder } from '../controllers/studentDetail.controller.js';
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js';

const router = Router();
// Instructors (own sections only) and the administrator; the scope is checked in the handler.
router.get('/students/:id/detail', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.view'), getStudentDetail);
router.post('/students/:id/reminder', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.remind'), postStudentReminder);
// Also the student's own picture; others only within their scope.
router.get('/students/:id/avatar', requireAuth, requirePermission('students.view'), getStudentAvatar);
export default router;
