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
import { requireAdmin, requireAuth, requireRole, requirePermission } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

// Changing a section password asks for the instructor's own password, so it is
// limited like any other password check.
const passwordChangeLimit = rateLimit({ name: 'section-password', windowMs: 15 * 60 * 1000, max: 10, message: 'Too many tries. Please wait and try again.' });

const router = Router();
// Section names only (the Profile page needs them): open to every signed in account.
router.get('/sections', requireAuth, listSections);
// Public, and declared before '/sections/:id' so "options" is not read as an id.
// The registration form needs this before the student has an account.
router.get('/sections/options', listSectionOptions);
router.get('/sections/mine', requireAuth, requireRole('instructor'), requirePermission('students.view'), listMySections);
router.get('/sections/unassigned', requireAuth, requireRole('instructor'), requirePermission('students.view'), listUnassignedSections);
router.post('/sections/:id/claim', requireAuth, requireRole('instructor'), passwordChangeLimit, requirePermission('students.view'), claimSection);
router.get('/sections/:id', requireAuth, requirePermission('students.view'), getSection);
router.post('/sections', requireAuth, requireAdmin, createSection);
router.put('/sections/:id/password', requireAuth, requireRole('instructor'), passwordChangeLimit, requirePermission('students.password'), setSectionPassword);
router.put('/sections/:id/require-password', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.password'), setRequirePassword);
router.put('/sections/:id/auto-approve', requireAuth, requireRole('instructor', 'admin'), requirePermission('students.approve'), setAutoApprove);
router.patch('/sections/:id', requireAuth, requireAdmin, updateSection);
router.delete('/sections/:id', requireAuth, requireAdmin, deleteSection);
export default router;
