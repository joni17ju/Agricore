import { Router } from 'express';
import { requireAdmin, requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';
import { createSchoolYear, getSnapshot, getSnapshotLesson, getSnapshotModule, listSchoolYearSections, listTermNames, listTerms, makeSchoolYearCurrent, renameSchoolYear, startTerm } from '../controllers/term.controller.js';

const router = Router();
const viewer = [requireAuth, requireRole('instructor'), requireContentEditor];

router.get('/terms', ...viewer, listTerms);
// Names only, for the records filters (every instructor).
router.get('/terms/names', requireAuth, requireRole('instructor'), listTermNames);
router.post('/terms/start', requireAuth, requireRole('instructor'), requireAdmin, startTerm);
router.post('/terms', requireAuth, requireRole('instructor'), requireAdmin, createSchoolYear);
router.patch('/terms/:id', requireAuth, requireRole('instructor'), requireAdmin, renameSchoolYear);
router.post('/terms/:id/current', requireAuth, requireRole('instructor'), requireAdmin, makeSchoolYearCurrent);
router.get('/terms/:id/sections', requireAuth, requireRole('instructor'), requireAdmin, listSchoolYearSections);
router.get('/terms/:id/snapshot', ...viewer, getSnapshot);
router.get('/terms/:id/snapshot/lessons/:lessonId', ...viewer, getSnapshotLesson);
router.get('/terms/:id/snapshot/modules/:moduleId', ...viewer, getSnapshotModule);

export default router;
