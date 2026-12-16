import { Router } from 'express';
import { answerFourAInteraction, readFourAAbstraction, createFourADraft, createLesson, deleteLesson, getLesson, getLessonVersion, listArchivedLessons, listLessonVersions, listLessons, publishFourADraft, reorderLessons, restoreLessonVersion, unarchiveLesson, updateFourADraft, updateLesson } from '../controllers/lesson.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();
router.get('/lessons', requireAuth, listLessons);
const fourAAnswerLimit = rateLimit({ name: 'four-a-answer', windowMs: 5 * 60 * 1000, max: 120 });
// History and archive: instructors with Course access only.
const editor = [requireAuth, requireRole('instructor'), requireContentEditor];
router.get('/lessons/archived', ...editor, listArchivedLessons);
router.get('/lessons/:id/versions', ...editor, listLessonVersions);
router.get('/lessons/:id/versions/:number', ...editor, getLessonVersion);
router.post('/lessons/:id/versions/:number/restore', ...editor, restoreLessonVersion);
router.post('/lessons/:id/four-a-draft', ...editor, createFourADraft);
router.patch('/lessons/:id/four-a-draft', ...editor, updateFourADraft);
router.post('/lessons/:id/four-a-publish', ...editor, publishFourADraft);
router.post('/lessons/:id/four-a/abstraction/read', requireAuth, requireRole('student'), fourAAnswerLimit, readFourAAbstraction);
router.post('/lessons/:id/four-a/:stage/answer', requireAuth, requireRole('student'), fourAAnswerLimit, answerFourAInteraction);
router.post('/lessons/:id/unarchive', ...editor, unarchiveLesson);
router.get('/lessons/:id', requireAuth, getLesson);
router.post('/lessons', requireAuth, requireRole('instructor'), requireContentEditor, createLesson);
router.patch('/lessons/reorder', requireAuth, requireRole('instructor'), requireContentEditor, reorderLessons);
router.patch('/lessons/:id', requireAuth, requireRole('instructor'), requireContentEditor, updateLesson);
router.delete('/lessons/:id', requireAuth, requireRole('instructor'), requireContentEditor, deleteLesson);
export default router;
