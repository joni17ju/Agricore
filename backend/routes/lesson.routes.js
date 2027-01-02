import { Router } from 'express';
import { checkLessonVideo, answerFourAInteraction, finishFourAThink, readFourAAbstraction, saveLessonPosition, createFourADraft, createLesson, deleteLesson, deleteLessonPermanently, setLessonPublished, getLesson, getLessonVersion, listArchivedLessons, listLessonVersions, listLessons, publishFourADraft, reorderLessons, restoreLessonVersion, unarchiveLesson, updateFourADraft, updateLesson } from '../controllers/lesson.controller.js';
import { requireAdmin, requireAnyPermission, requireAuth, requireContentManager, requireRole, requirePermission } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { serveLessonPicture, uploadLessonPicture } from '../controllers/lessonPicture.controller.js';

const router = Router();
router.get('/lessons', requireAuth, requirePermission('content.view'), listLessons);
const fourAAnswerLimit = rateLimit({ name: 'four-a-answer', windowMs: 5 * 60 * 1000, max: 120 });
// History, archive and editing: instructor or admin.
const editor = [requireAuth, requireContentManager];
router.get('/lessons/archived', ...editor, requirePermission('content.view'), listArchivedLessons);
router.get('/lessons/:id/versions', ...editor, requirePermission('content.view'), listLessonVersions);
router.get('/lessons/:id/versions/:number', ...editor, requirePermission('content.view'), getLessonVersion);
router.post('/lessons/:id/versions/:number/restore', ...editor, requirePermission('content.edit'), restoreLessonVersion);
router.post('/lessons/:id/four-a-draft', ...editor, requireAnyPermission('content.edit', 'content.games'), createFourADraft);
router.patch('/lessons/:id/four-a-draft', ...editor, requireAnyPermission('content.edit', 'content.games'), updateFourADraft);
router.post('/lessons/:id/four-a-publish', ...editor, requirePermission('content.publish'), publishFourADraft);
router.put('/lessons/:id/position', requireAuth, requireRole('student'), fourAAnswerLimit, saveLessonPosition);
router.post('/lessons/:id/four-a/abstraction/read', requireAuth, requireRole('student'), fourAAnswerLimit, readFourAAbstraction);
router.post('/lessons/:id/four-a/think/done', requireAuth, requireRole('student'), fourAAnswerLimit, finishFourAThink);
router.post('/lessons/:id/four-a/:stage/answer', requireAuth, requireRole('student'), fourAAnswerLimit, answerFourAInteraction);
router.post('/lessons/:id/unarchive', ...editor, requirePermission('content.organize'), unarchiveLesson);
router.get('/lessons/:id', requireAuth, requirePermission('content.view'), getLesson);
const videoCheckLimit = rateLimit({ name: 'lesson-video-check', windowMs: 5 * 60 * 1000, max: 40 });
router.post('/lessons/video-check', ...editor, requirePermission('content.edit'), videoCheckLimit, checkLessonVideo);
router.post('/lessons', requireAuth, requireContentManager, requirePermission('content.create'), createLesson);
router.patch('/lessons/reorder', requireAuth, requireContentManager, requirePermission('content.organize'), reorderLessons);
router.patch('/lessons/:id', requireAuth, requireContentManager, requirePermission('content.edit'), updateLesson);
// Pictures in 4 A's questions: upload (lesson content editors), then served by their random key to <img> tags.
const pictureLimit = rateLimit({ name: 'lesson-picture', windowMs: 10 * 60 * 1000, max: 120 });
router.post('/lessons/:id/pictures', ...editor, requirePermission('content.edit'), pictureLimit, uploadLessonPicture);
router.get('/lesson-pictures/:key', serveLessonPicture);
router.patch('/lessons/:id/published', requireAuth, requireContentManager, requirePermission('content.publish'), setLessonPublished);
router.delete('/lessons/:id/permanent', requireAuth, requireAdmin, deleteLessonPermanently);
router.delete('/lessons/:id', requireAuth, requireContentManager, requirePermission('content.organize'), deleteLesson);
export default router;
