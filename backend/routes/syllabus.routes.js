import { Router } from 'express';
import {
  assignSyllabusToTerm,
  createSyllabusVersion,
  getAssignedSyllabus,
  getPublishedSyllabusOverview,
  getSyllabusVersion,
  listSyllabusVersions,
  publishSyllabusVersion,
  reviewSyllabusVersion,
  streamAssignedOrEditorSyllabusPdf,
  updateSyllabusVersion,
  uploadSyllabusPdf,
} from '../controllers/syllabus.controller.js';
import { requireAuth, requireContentEditor, requireRole, requirePermission } from '../middleware/auth.js';
import { httpError } from '../utils/http.js';

const router = Router();
const editor = [requireAuth, requireContentEditor];

function allowStudentOrCourseEditor(req, res, next) {
  if (req.user?.role === 'student') return next();
  if (req.user?.role !== 'admin') return next(httpError(403, 'This action is not allowed for this account.'));
  return requireContentEditor(req, res, next);
}

router.get('/syllabus/assigned', requireAuth, requireRole('student'), getAssignedSyllabus);
router.get('/syllabus/overview', requireAuth, requireRole('instructor', 'admin'), requirePermission('content.view'), getPublishedSyllabusOverview);
router.get('/syllabus-versions', ...editor, listSyllabusVersions);
router.post('/syllabus-versions', ...editor, createSyllabusVersion);
router.get('/syllabus-versions/:id', ...editor, getSyllabusVersion);
router.patch('/syllabus-versions/:id', ...editor, updateSyllabusVersion);
router.post('/syllabus-versions/:id/pdf', ...editor, uploadSyllabusPdf);
router.post('/syllabus-versions/:id/review', ...editor, reviewSyllabusVersion);
router.post('/syllabus-versions/:id/publish', ...editor, publishSyllabusVersion);
router.get('/syllabus-versions/:id/pdf', requireAuth, allowStudentOrCourseEditor, streamAssignedOrEditorSyllabusPdf);
router.put('/terms/:id/syllabus', ...editor, assignSyllabusToTerm);

export default router;
