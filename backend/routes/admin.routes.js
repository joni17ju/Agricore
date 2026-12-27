import { Router } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  activity, approveInstructor, dashboard, assignInstructor, changeRole, getSettings, listAllSections, listInstructors,
  overview, rejectInstructor, resetAccess, saveSettings, setInstructorStatus,
} from '../controllers/admin.controller.js';
import {
  approveStudent, bulkStudents, listStudents, moveStudent, permissionCatalog, rejectStudent, removeStudent, resetStudentAccess,
  setInstructorPermissions, setStudentStatus,
} from '../controllers/adminPeople.controller.js';
import { createInstructor, resendInvite } from '../controllers/instructorAccount.controller.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { adminReportExport, adminReports } from '../controllers/reports.controller.js';

const router = Router();
/** Everything here is for the administrator (program head) only. */
const admin = [requireAuth, requireAdmin];
router.get('/admin/overview', ...admin, overview);
router.get('/admin/dashboard', ...admin, dashboard);
router.get('/admin/activity', ...admin, activity);
router.get('/admin/instructors', ...admin, listInstructors);
const createLimit = rateLimit({ name: 'create-instructor', windowMs: 15 * 60 * 1000, max: 20, message: 'Too many accounts made in a short time. Please wait a few minutes.' });
router.post('/admin/instructors', ...admin, createLimit, createInstructor);
router.post('/admin/instructors/:id/resend-invite', ...admin, createLimit, resendInvite);
router.post('/admin/instructors/:id/approve', ...admin, approveInstructor);
router.delete('/admin/instructors/:id', ...admin, rejectInstructor);
router.patch('/admin/instructors/:id/status', ...admin, setInstructorStatus);
router.post('/admin/instructors/:id/reset-access', ...admin, resetAccess);
router.put('/admin/instructors/:id/permissions', ...admin, setInstructorPermissions);
router.get('/admin/permissions', ...admin, permissionCatalog);
router.patch('/admin/users/:id/role', ...admin, changeRole);
router.get('/admin/students', ...admin, listStudents);
router.post('/admin/students/bulk', ...admin, bulkStudents);
router.post('/admin/students/:id/approve', ...admin, approveStudent);
router.post('/admin/students/:id/reject', ...admin, rejectStudent);
router.patch('/admin/students/:id/status', ...admin, setStudentStatus);
router.post('/admin/students/:id/move', ...admin, moveStudent);
router.post('/admin/students/:id/reset-access', ...admin, resetStudentAccess);
router.post('/admin/students/:id/remove', ...admin, removeStudent);
router.get('/admin/sections', ...admin, listAllSections);
router.put('/admin/sections/:id/instructor', ...admin, assignInstructor);
router.get('/admin/settings', ...admin, getSettings);
router.put('/admin/settings', ...admin, saveSettings);
router.get('/admin/reports', ...admin, adminReports);
router.get('/admin/reports/export', ...admin, adminReportExport);
export default router;
