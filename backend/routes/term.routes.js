import { Router } from 'express';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';
import { createSchoolYear, getSnapshot, getSnapshotLesson, getSnapshotModule, listSchoolYearSections, listTermNames, listTerms, makeSchoolYearCurrent, renameSchoolYear, startTerm } from '../controllers/term.controller.js';

const router = Router();
const viewer = [requireAuth, requireRole('instructor'), requireContentEditor];

router.get('/terms', ...viewer, listTerms);
// Names only, for the records filters (every instructor).
router.get('/terms/names', requireAuth, requireRole('instructor'), listTermNames);
router.post('/terms/start', ...viewer, startTerm);
router.post('/terms', ...viewer, createSchoolYear);
router.patch('/terms/:id', ...viewer, renameSchoolYear);
router.post('/terms/:id/current', ...viewer, makeSchoolYearCurrent);
router.get('/terms/:id/sections', ...viewer, listSchoolYearSections);
router.get('/terms/:id/snapshot', ...viewer, getSnapshot);
router.get('/terms/:id/snapshot/lessons/:lessonId', ...viewer, getSnapshotLesson);
router.get('/terms/:id/snapshot/modules/:moduleId', ...viewer, getSnapshotModule);

export default router;
