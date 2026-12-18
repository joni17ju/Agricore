import { Router } from 'express';
import { approveAccountRequest, approveAllInSection, listAccountRequests, rejectAccountRequest } from '../controllers/accountRequest.controller.js';
import { requireAuth, requireRole, requirePermission } from '../middleware/auth.js';

// Account requests, per section. Instructors only; each one sees its own sections' requests.
const router = Router();
router.get('/account-requests', requireAuth, requireRole('instructor'), requirePermission('students.approve'), listAccountRequests);
router.post('/account-requests/approve-all', requireAuth, requireRole('instructor'), requirePermission('students.approve'), approveAllInSection);
router.post('/account-requests/:id/approve', requireAuth, requireRole('instructor'), requirePermission('students.approve'), approveAccountRequest);
router.delete('/account-requests/:id', requireAuth, requireRole('instructor'), requirePermission('students.approve'), rejectAccountRequest);
export default router;
