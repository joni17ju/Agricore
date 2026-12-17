import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  accessCodeStatus, activity, approveInstructor, assignInstructor, changeRole, exportReport, getSettings, listAllSections, listInstructors,
  overview, rejectInstructor, reports, resetAccess, rotateAccessCode, saveSettings, setInstructorStatus,
} from '../controllers/admin.controller.js';

const router = Router();
/** Everything here is for the administrator (program head) only. */
const admin = [requireAuth, requireAdmin];
router.get('/admin/overview', ...admin, overview);
router.get('/admin/activity', ...admin, activity);
router.get('/admin/instructors', ...admin, listInstructors);
router.post('/admin/instructors/:id/approve', ...admin, approveInstructor);
router.delete('/admin/instructors/:id', ...admin, rejectInstructor);
router.patch('/admin/instructors/:id/status', ...admin, setInstructorStatus);
router.post('/admin/instructors/:id/reset-access', ...admin, resetAccess);
router.patch('/admin/users/:id/role', ...admin, changeRole);
router.get('/admin/instructor-access-code/status', ...admin, accessCodeStatus);
router.post('/admin/instructor-access-code', ...admin, rotateAccessCode);
router.get('/admin/sections', ...admin, listAllSections);
router.put('/admin/sections/:id/instructor', ...admin, assignInstructor);
router.get('/admin/settings', ...admin, getSettings);
router.put('/admin/settings', ...admin, saveSettings);
router.get('/admin/reports', ...admin, reports);
router.get('/admin/reports/export', ...admin, exportReport);
export default router;
