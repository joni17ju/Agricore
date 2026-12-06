import { Router } from 'express';
import { approveAccountRequest, approveAllInSection, listAccountRequests, rejectAccountRequest } from '../controllers/accountRequest.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// Account requests, per section. Instructors only; each one sees its own sections' requests.
const router = Router();
router.get('/account-requests', requireAuth, requireRole('instructor'), listAccountRequests);
router.post('/account-requests/approve-all', requireAuth, requireRole('instructor'), approveAllInSection);
router.post('/account-requests/:id/approve', requireAuth, requireRole('instructor'), approveAccountRequest);
router.delete('/account-requests/:id', requireAuth, requireRole('instructor'), rejectAccountRequest);
export default router;
