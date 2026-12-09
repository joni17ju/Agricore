import { Router } from 'express';
import { requireAdmin, requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';
import { getSnapshot, getSnapshotLesson, getSnapshotModule, listTermNames, listTerms, renameSchoolYear, startTerm } from '../controllers/term.controller.js';

const router = Router();
const viewer = [requireAuth, requireRole('instructor'), requireContentEditor];

router.get('/terms', ...viewer, listTerms);
// Names only, for the records filters (every instructor).
router.get('/terms/names', requireAuth, requireRole('instructor'), listTermNames);
router.post('/terms/start', requireAuth, requireRole('instructor'), requireAdmin, startTerm);
router.patch('/terms/:id', requireAuth, requireRole('instructor'), requireAdmin, renameSchoolYear);
router.get('/terms/:id/snapshot', ...viewer, getSnapshot);
router.get('/terms/:id/snapshot/lessons/:lessonId', ...viewer, getSnapshotLesson);
router.get('/terms/:id/snapshot/modules/:moduleId', ...viewer, getSnapshotModule);

export default router;
