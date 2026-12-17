import { Router } from 'express';
import { answerFourAInteraction, readFourAAbstraction, saveLessonPosition, createFourADraft, createLesson, deleteLesson, deleteLessonPermanently, setLessonPublished, getLesson, getLessonVersion, listArchivedLessons, listLessonVersions, listLessons, publishFourADraft, reorderLessons, restoreLessonVersion, unarchiveLesson, updateFourADraft, updateLesson } from '../controllers/lesson.controller.js';
import { requireAdmin, requireAuth, requireContentManager, requireRole } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();
router.get('/lessons', requireAuth, listLessons);
const fourAAnswerLimit = rateLimit({ name: 'four-a-answer', windowMs: 5 * 60 * 1000, max: 120 });
// History, archive and editing: instructor or admin.
const editor = [requireAuth, requireContentManager];
router.get('/lessons/archived', ...editor, listArchivedLessons);
router.get('/lessons/:id/versions', ...editor, listLessonVersions);
router.get('/lessons/:id/versions/:number', ...editor, getLessonVersion);
router.post('/lessons/:id/versions/:number/restore', ...editor, restoreLessonVersion);
router.post('/lessons/:id/four-a-draft', ...editor, createFourADraft);
router.patch('/lessons/:id/four-a-draft', ...editor, updateFourADraft);
router.post('/lessons/:id/four-a-publish', ...editor, publishFourADraft);
router.put('/lessons/:id/position', requireAuth, requireRole('student'), fourAAnswerLimit, saveLessonPosition);
router.post('/lessons/:id/four-a/abstraction/read', requireAuth, requireRole('student'), fourAAnswerLimit, readFourAAbstraction);
router.post('/lessons/:id/four-a/:stage/answer', requireAuth, requireRole('student'), fourAAnswerLimit, answerFourAInteraction);
router.post('/lessons/:id/unarchive', ...editor, unarchiveLesson);
router.get('/lessons/:id', requireAuth, getLesson);
router.post('/lessons', requireAuth, requireContentManager, createLesson);
router.patch('/lessons/reorder', requireAuth, requireContentManager, reorderLessons);
router.patch('/lessons/:id', requireAuth, requireContentManager, updateLesson);
router.patch('/lessons/:id/published', requireAuth, requireContentManager, setLessonPublished);
router.delete('/lessons/:id/permanent', requireAuth, requireAdmin, deleteLessonPermanently);
router.delete('/lessons/:id', requireAuth, requireContentManager, deleteLesson);
export default router;
