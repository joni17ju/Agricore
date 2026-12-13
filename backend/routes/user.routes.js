import { Router } from 'express';
import { createUser, deleteUser, getMyBatch, getUser, listInstructorCourseAccess, listUsers, updateCourseAccess, updateUser } from '../controllers/user.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';
import { instructorAccessCodeStatus, rotateInstructorAccessCodeRoute } from '../controllers/instructorAccessCode.controller.js';

const router = Router();
// Listing accounts is a management action, so students are kept out.
router.get('/users', requireAuth, requireRole('instructor'), listUsers);
router.get('/users/instructors/course-access', requireAuth, requireRole('instructor'), requireContentEditor, listInstructorCourseAccess);
router.get('/users/instructor-access-code/status', requireAuth, requireRole('instructor'), requireContentEditor, instructorAccessCodeStatus);
router.get('/users/me/batch', requireAuth, requireRole('student'), getMyBatch);
router.get('/users/:id', requireAuth, getUser);
router.patch('/users/:id/course-access', requireAuth, requireRole('instructor'), requireContentEditor, updateCourseAccess);
router.post('/users/instructor-access-code', requireAuth, requireRole('instructor'), requireContentEditor, rotateInstructorAccessCodeRoute);
router.patch('/users/:id', requireAuth, updateUser);
// Student creation is removed. Instructors with Course access manage
// instructor permissions; the controller checks the target and last holder.
router.post('/users', requireAuth, requireRole('instructor'), createUser);
router.delete('/users/:id', requireAuth, requireRole('instructor'), deleteUser);
export default router;
