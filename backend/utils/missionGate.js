/**
 * Mission gate: a student plays a module's mission only after reading the
 * whole module. A lesson counts as read when its Abstraction is marked read
 * (the "read to the end" step that gives Abstraction XP), or, for an old format
 * lesson with no 4 A's sections, when the student finished it (scrolled to its
 * end, which saves the lesson as completed). Only published lessons count;
 * archived lessons are hidden by the model. Instructors are never gated.
 */
import { Lesson, Progress } from '../models/index.js';
import { httpError } from './http.js';
import { studentSyllabusScope } from './studentSyllabus.js';

export const GATE_MESSAGE = 'Read the whole module to unlock this mission.';

/** Whether one lesson counts as read (the rule above). Also used by the student detail panel. */
export const isLessonRead = (lesson, row) => {
  if (!row) return false;
  // A lesson finished before (for example before it moved to the 4 A's) stays read.
  if (row.status === 'completed') return true;
  return lesson.contentFormat === 'four-a' && (row.fourAStages ?? []).includes('abstraction');
};

/** { read, total, nextLessonId, unlocked } for one module and one student. */
export async function moduleReading(student, moduleId) {
  const [all, syllabus] = await Promise.all([
    Lesson.find({ moduleId, isPublished: { $ne: false } }).select('_id lessonNumber contentFormat moduleId').sort({ lessonNumber: 1 }).lean(),
    studentSyllabusScope(student),
  ]);
  const lessons = syllabus ? all.filter((lesson) => syllabus.lessonIds.has(String(lesson._id))) : all;
  const rows = await Progress.find({ studentId: student._id, lessonId: { $in: lessons.map((l) => l._id) } }).select('lessonId status fourAStages').lean();
  const byLesson = new Map(rows.map((row) => [String(row.lessonId), row]));
  const unread = lessons.filter((lesson) => !isLessonRead(lesson, byLesson.get(String(lesson._id))));
  return {
    read: lessons.length - unread.length,
    total: lessons.length,
    nextLessonId: unread[0] ? String(unread[0]._id) : null,
    unlocked: lessons.length > 0 && unread.length === 0,
  };
}

/** Throws 403 when a student has not read the whole module of this mission. */
export async function assertModuleRead(user, mission) {
  if (user.role !== 'student') return null;
  const lesson = await Lesson.findById(mission.lessonId).select('moduleId').lean();
  if (!lesson) return null;
  const reading = await moduleReading(user, lesson.moduleId);
  if (!reading.unlocked) {
    const error = httpError(403, `${GATE_MESSAGE} You have read ${reading.read} of ${reading.total} lessons.`);
    error.code = 'module_not_read';
    throw error;
  }
  return reading;
}
