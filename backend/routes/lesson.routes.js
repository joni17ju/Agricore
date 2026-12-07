import { Router } from 'express';
import { createLesson, deleteLesson, getLesson, listLessons, reorderLessons, updateLesson } from '../controllers/lesson.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/lessons', requireAuth, listLessons);
router.get('/lessons/:id', requireAuth, getLesson);
router.post('/lessons', requireAuth, requireRole('instructor'), requireContentEditor, createLesson);
router.patch('/lessons/reorder', requireAuth, requireRole('instructor'), requireContentEditor, reorderLessons);
router.patch('/lessons/:id', requireAuth, requireRole('instructor'), requireContentEditor, updateLesson);
router.delete('/lessons/:id', requireAuth, requireRole('instructor'), requireContentEditor, deleteLesson);
export default router;
