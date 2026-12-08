import { Router } from 'express';
import { createLesson, deleteLesson, getLesson, getLessonVersion, listArchivedLessons, listLessonVersions, listLessons, reorderLessons, restoreLessonVersion, unarchiveLesson, updateLesson } from '../controllers/lesson.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/lessons', requireAuth, listLessons);
// History and archive: course content editors and the admin only.
const editor = [requireAuth, requireRole('instructor'), requireContentEditor];
router.get('/lessons/archived', ...editor, listArchivedLessons);
router.get('/lessons/:id/versions', ...editor, listLessonVersions);
router.get('/lessons/:id/versions/:number', ...editor, getLessonVersion);
router.post('/lessons/:id/versions/:number/restore', ...editor, restoreLessonVersion);
router.post('/lessons/:id/unarchive', ...editor, unarchiveLesson);
router.get('/lessons/:id', requireAuth, getLesson);
router.post('/lessons', requireAuth, requireRole('instructor'), requireContentEditor, createLesson);
router.patch('/lessons/reorder', requireAuth, requireRole('instructor'), requireContentEditor, reorderLessons);
router.patch('/lessons/:id', requireAuth, requireRole('instructor'), requireContentEditor, updateLesson);
router.delete('/lessons/:id', requireAuth, requireRole('instructor'), requireContentEditor, deleteLesson);
export default router;
