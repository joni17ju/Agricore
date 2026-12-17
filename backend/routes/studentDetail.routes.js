import { Router } from 'express';
import { getStudentAvatar, getStudentDetail, postStudentReminder } from '../controllers/studentDetail.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
// Instructors (own sections only) and the administrator; the scope is checked in the handler.
router.get('/students/:id/detail', requireAuth, requireRole('instructor', 'admin'), getStudentDetail);
router.post('/students/:id/reminder', requireAuth, requireRole('instructor', 'admin'), postStudentReminder);
// Also the student's own picture; others only within their scope.
router.get('/students/:id/avatar', requireAuth, getStudentAvatar);
export default router;
