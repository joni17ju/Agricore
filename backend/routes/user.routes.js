import { Router } from 'express';
import { createUser, deleteUser, getMyBatch, getUser, listUsers, updateUser } from '../controllers/user.controller.js';
import { requireAuth, requireRole, requirePermission, requirePermissionUnlessSelf } from '../middleware/auth.js';

const router = Router();
// Listing accounts is a management action, so students are kept out.
router.get('/users', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.view'), listUsers);
router.get('/users/me/batch', requireAuth, requireRole('student'), getMyBatch);
router.get('/users/:id', requireAuth, requirePermissionUnlessSelf('students.view', (req) => req.params.id), getUser);
router.patch('/users/:id', requireAuth, requirePermissionUnlessSelf('students.view', (req) => req.params.id), updateUser);
// Student creation is removed. Instructor accounts are managed by the admin (routes/admin.routes.js).
router.post('/users', requireAuth, requireRole('instructor'), requirePermission('students.approve'), createUser);
router.delete('/users/:id', requireAuth, requireRole('instructor'), requirePermission('students.approve'), deleteUser);
export default router;
