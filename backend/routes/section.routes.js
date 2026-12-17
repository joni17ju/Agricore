import { Router } from 'express';
import {
  claimSection,
  createSection,
  deleteSection,
  getSection,
  listMySections,
  listSectionOptions,
  listSections,
  listUnassignedSections,
  setAutoApprove,
  setRequirePassword,
  setSectionPassword,
  updateSection,
} from '../controllers/section.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

// Changing a section password asks for the instructor's own password, so it is
// limited like any other password check.
const passwordChangeLimit = rateLimit({ name: 'section-password', windowMs: 15 * 60 * 1000, max: 10, message: 'Too many tries. Please wait and try again.' });

const router = Router();
router.get('/sections', requireAuth, listSections);
// Public, and declared before '/sections/:id' so "options" is not read as an id.
// The registration form needs this before the student has an account.
router.get('/sections/options', listSectionOptions);
router.get('/sections/mine', requireAuth, requireRole('instructor'), listMySections);
router.get('/sections/unassigned', requireAuth, requireRole('instructor'), listUnassignedSections);
router.post('/sections/:id/claim', requireAuth, requireRole('instructor'), passwordChangeLimit, claimSection);
router.get('/sections/:id', requireAuth, getSection);
router.post('/sections', requireAuth, requireRole('instructor'), createSection);
router.put('/sections/:id/password', requireAuth, requireRole('instructor'), passwordChangeLimit, setSectionPassword);
router.put('/sections/:id/require-password', requireAuth, requireRole('instructor'), setRequirePassword);
router.put('/sections/:id/auto-approve', requireAuth, requireRole('instructor'), setAutoApprove);
router.patch('/sections/:id', requireAuth, requireRole('instructor'), updateSection);
router.delete('/sections/:id', requireAuth, requireRole('instructor'), deleteSection);
export default router;
