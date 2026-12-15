import { LessonVersion, Module, ModuleVersion, Section, SyllabusVersion, Term, TermSnapshot, User } from '../models/index.js';
import { withArchived } from '../models/archivable.js';
import { httpError, toObjectId } from '../utils/http.js';
import { createBatch, renameTerm, startNewTerm } from '../utils/terms.js';

/**
 * Terms and their read-only snapshots (docs/terms-and-snapshots.md).
 *   GET  /api/terms                                 every term, newest first
 *   POST /api/terms/start   { name, currentTermId } Course access required
 *   POST /api/terms         { name }                create a batch ahead (not current)
 *   POST /api/terms/:id/current { currentTermId }   make a created batch current
 *   GET  /api/terms/:id/sections                    sections of one batch
 *   GET  /api/terms/:id/snapshot                    modules and lessons with their version numbers
 *   GET  /api/terms/:id/snapshot/lessons/:lessonId  that lesson as it was (read only)
 *   GET  /api/terms/:id/snapshot/modules/:moduleId  that module as it was (read only)
 * Viewing: instructors with Course access.
 */

export async function listTerms(req, res) {
  const terms = await Term.find().sort({ startedAt: -1 }).lean();
  const syllabusIds = terms.map((term) => term.syllabusVersionId).filter(Boolean);
  const syllabuses = await SyllabusVersion.find({ _id: { $in: syllabusIds } }).select('versionNumber title status').lean();
  const counts = await TermSnapshot.aggregate([{ $group: { _id: '$termId', modules: { $sum: 1 }, lessons: { $sum: { $size: '$lessons' } } } }]);
  const countOf = new Map(counts.map((c) => [String(c._id), c]));
  const first = [...terms].sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))[0];
  const sectionCounts = await Section.aggregate([{ $group: { _id: '$termId', n: { $sum: 1 } } }]);
  const sectionsOf = (t) => sectionCounts.filter((c) => String(c._id) === String(t._id) || (!c._id && first && String(first._id) === String(t._id))).reduce((sum, c) => sum + c.n, 0);
  res.json(terms.map((t) => ({
    _id: t._id,
    name: t.name,
    startedAt: t.startedAt,
    endedAt: t.endedAt,
    isCurrent: t.isCurrent,
    syllabus: syllabuses.find((version) => String(version._id) === String(t.syllabusVersionId)) ?? null,
    sections: sectionsOf(t),
    snapshot: countOf.has(String(t._id)) ? { modules: countOf.get(String(t._id)).modules, lessons: countOf.get(String(t._id)).lessons } : null,
  })));
}

export async function listTermNames(req, res) {
  res.json(await Term.find().sort({ startedAt: -1 }).select('name startedAt endedAt isCurrent').lean());
}

export async function startTerm(req, res) {
  if (req.body?.confirm !== true) throw httpError(400, 'Confirm that you want to start a new school year.');
  const result = await startNewTerm({ name: req.body?.name, expectedCurrentId: req.body?.currentTermId, user: req.user });
  res.status(201).json({ term: result.term, ended: { _id: result.ended._id, name: result.ended.name }, modules: result.modules });
}

/** POST /api/terms { name } creates the next batch (validated "A.Y. 2027-2028"). */
export async function createSchoolYear(req, res) {
  const term = await createBatch({ name: req.body?.name, user: req.user });
  res.status(201).json({ _id: term._id, name: term.name, isCurrent: false, syllabusVersionId: term.syllabusVersionId ?? null });
}

/** POST /api/terms/:id/current { currentTermId, confirm } ends the current batch (with its snapshot) and makes this one current. */
export async function makeSchoolYearCurrent(req, res) {
  if (req.body?.confirm !== true) throw httpError(400, 'Confirm that you want to change the current batch.');
  const result = await startNewTerm({ existingId: toObjectId(req.params.id, 'termId'), expectedCurrentId: req.body?.currentTermId, user: req.user });
  res.json({ term: result.term, ended: { _id: result.ended._id, name: result.ended.name }, modules: result.modules });
}

/** GET /api/terms/:id/sections the sections in one batch, with their instructor and number of students. */
export async function listSchoolYearSections(req, res) {
  const term = await Term.findById(toObjectId(req.params.id, 'termId')).lean();
  if (!term) throw httpError(404, 'School year not found.');
  const first = await Term.findOne().sort({ startedAt: 1, _id: 1 }).select('_id').lean();
  const filter = first && String(first._id) === String(term._id) ? { termId: { $in: [term._id, null] } } : { termId: term._id };
  const sections = await Section.find(filter).sort({ sectionName: 1 }).select('sectionName instructorId').lean();
  const ids = sections.map((s) => s._id);
  const counts = await User.aggregate([{ $match: { role: 'student', status: 'active', sectionId: { $in: ids } } }, { $group: { _id: '$sectionId', n: { $sum: 1 } } }]);
  const teachers = await User.find({ _id: { $in: sections.map((s) => s.instructorId).filter(Boolean) } }).select('firstName lastName').lean();
  res.json({
    term: { _id: term._id, name: term.name },
    sections: sections.map((s) => {
      const t = teachers.find((u) => String(u._id) === String(s.instructorId));
      return { _id: s._id, sectionName: s.sectionName, schoolYear: term.name, instructorName: t ? `${t.firstName} ${t.lastName}` : null, students: counts.find((c) => String(c._id) === String(s._id))?.n ?? 0 };
    }),
  });
}

/** PATCH /api/terms/:id { name } renames a school year. */
export async function renameSchoolYear(req, res) {
  const term = await renameTerm({ id: toObjectId(req.params.id, 'termId'), name: req.body?.name, user: req.user });
  res.json({ _id: term._id, name: term.name });
}

async function termWithSnapshot(id) {
  const term = await Term.findById(toObjectId(id, 'termId')).lean();
  if (!term) throw httpError(404, 'School year not found.');
  const rows = await TermSnapshot.find({ termId: term._id }).lean();
  if (!rows.length) throw httpError(404, 'This school year has no snapshot yet. A snapshot is saved when the school year ends.');
  return { term, rows };
}

export async function getSnapshot(req, res) {
  const { term, rows } = await termWithSnapshot(req.params.id);
  // Titles come from the saved versions, so they read as they were in that term.
  const modules = [];
  for (const row of rows) {
    const mv = await ModuleVersion.findOne({ moduleId: row.moduleId, versionNumber: row.moduleVersionNumber }).select('title').lean();
    const module = await Module.findById(row.moduleId).setOptions(withArchived).select('moduleNumber').lean();
    const lessons = [];
    for (const l of row.lessons) {
      const lv = await LessonVersion.findOne({ lessonId: l.lessonId, versionNumber: l.versionNumber }).select('title').lean();
      lessons.push({ lessonId: l.lessonId, versionNumber: l.versionNumber, title: lv?.title ?? 'Lesson' });
    }
    modules.push({ moduleId: row.moduleId, moduleNumber: module?.moduleNumber ?? null, versionNumber: row.moduleVersionNumber, title: mv?.title ?? 'Module', lessons });
  }
  modules.sort((a, b) => (a.moduleNumber ?? 999) - (b.moduleNumber ?? 999));
  res.json({ term: { _id: term._id, name: term.name, startedAt: term.startedAt, endedAt: term.endedAt }, label: `Snapshot of ${term.name}, read only`, modules });
}

export async function getSnapshotLesson(req, res) {
  const { term, rows } = await termWithSnapshot(req.params.id);
  const lessonId = String(toObjectId(req.params.lessonId, 'lessonId'));
  const entry = rows.flatMap((r) => r.lessons).find((l) => String(l.lessonId) === lessonId);
  if (!entry) throw httpError(404, 'This lesson is not in the snapshot.');
  const version = await LessonVersion.findOne({ lessonId: entry.lessonId, versionNumber: entry.versionNumber }).lean();
  if (!version) throw httpError(404, 'This version was not found.');
  res.json({ label: `Snapshot of ${term.name}, read only`, version });
}

export async function getSnapshotModule(req, res) {
  const { term, rows } = await termWithSnapshot(req.params.id);
  const row = rows.find((r) => String(r.moduleId) === String(toObjectId(req.params.moduleId, 'moduleId')));
  if (!row) throw httpError(404, 'This module is not in the snapshot.');
  const version = await ModuleVersion.findOne({ moduleId: row.moduleId, versionNumber: row.moduleVersionNumber }).lean();
  res.json({ label: `Snapshot of ${term.name}, read only`, version });
}

