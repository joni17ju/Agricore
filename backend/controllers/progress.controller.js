import { PROGRESS_STATUSES, Progress, User } from '../models/index.js';
import { httpError, toObjectId } from '../utils/http.js';
import { assertStudentLessonAccessible } from '../utils/studentCurriculum.js';
import { studentSyllabusScope } from '../utils/studentSyllabus.js';

/** GET /api/progress?studentId=...&lessonId=... */
export async function listProgress(req, res) {
  const filter = {};
  if (req.query.studentId) filter.studentId = toObjectId(req.query.studentId, 'studentId');
  if (req.query.lessonId) filter.lessonId = toObjectId(req.query.lessonId, 'lessonId');
  // Records kept from an account that is no longer a student are not listed.
  if (!req.query.studentId && req.user?.role !== 'student') filter.studentId = { $in: (await User.find({ role: 'student' }).select('_id').lean()).map((u) => u._id) };
  if (req.user?.role === 'student') {
    const syllabus = await studentSyllabusScope(req.user);
    if (syllabus) filter.lessonId = { $in: [...syllabus.lessonIds] };
  }
  res.json(await Progress.find(filter).lean());
}

/**
 * PATCH /api/progress
 * Body: { studentId, lessonId, status }
 *
 * Upserts the one row per student per lesson. Callers may send any of the four
 * lifecycle values; the app writes in-progress and completed, while
 * locked/unlocked stay derived on the client for now.
 */
export async function upsertProgress(req, res) {
  const { studentId, lessonId, status } = req.body ?? {};
  if (!PROGRESS_STATUSES.includes(status)) {
    throw httpError(400, `status must be one of: ${PROGRESS_STATUSES.join(', ')}`);
  }

  /*
   * A student records that they opened a topic (in-progress) or finished
   * reading it (completed). Missions are per module now: finishing every
   * topic unlocks the module's mission, and the next module still needs every
   * level of that mission passed, so finishing a topic cannot skip any play.
   * A row is never demoted (completed stays completed).
   */
  if (req.user?.role === 'student') {
    if (status !== 'in-progress' && status !== 'completed') throw httpError(403, 'A student can only open or finish a topic.');
    const filter = { studentId: toObjectId(studentId, 'studentId'), lessonId: toObjectId(lessonId, 'lessonId') };
    if (String(req.user._id) !== String(filter.studentId)) throw httpError(403, 'Students may only update their own progress.');
    await assertStudentLessonAccessible(req.user, filter.lessonId);
    const row = status === 'completed'
      ? await Progress.findOneAndUpdate(filter, { $set: { status } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true })
      : await Progress.findOneAndUpdate(filter, { $setOnInsert: { status } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
    return res.json(row);
  }
  const row = await Progress.findOneAndUpdate(
    { studentId: toObjectId(studentId, 'studentId'), lessonId: toObjectId(lessonId, 'lessonId') },
    { $set: { status } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  res.json(row);
}
