import { LessonVersion, Module, ModuleVersion, Term, TermSnapshot } from '../models/index.js';
import { withArchived } from '../models/archivable.js';
import { httpError, toObjectId } from '../utils/http.js';
import { startNewTerm } from '../utils/terms.js';

/**
 * Terms and their read-only snapshots (docs/terms-and-snapshots.md).
 *   GET  /api/terms                                 every term, newest first
 *   POST /api/terms/start   { name, currentTermId } the admin only
 *   GET  /api/terms/:id/snapshot                    modules and lessons with their version numbers
 *   GET  /api/terms/:id/snapshot/lessons/:lessonId  that lesson as it was (read only)
 *   GET  /api/terms/:id/snapshot/modules/:moduleId  that module as it was (read only)
 * Viewing: the admin and instructors who can edit course content.
 */

export async function listTerms(req, res) {
  const terms = await Term.find().sort({ startedAt: -1 }).lean();
  const counts = await TermSnapshot.aggregate([{ $group: { _id: '$termId', modules: { $sum: 1 }, lessons: { $sum: { $size: '$lessons' } } } }]);
  const countOf = new Map(counts.map((c) => [String(c._id), c]));
  res.json(terms.map((t) => ({
    _id: t._id,
    name: t.name,
    startedAt: t.startedAt,
    endedAt: t.endedAt,
    isCurrent: t.isCurrent,
    snapshot: countOf.has(String(t._id)) ? { modules: countOf.get(String(t._id)).modules, lessons: countOf.get(String(t._id)).lessons } : null,
  })));
}

export async function listTermNames(req, res) {
  res.json(await Term.find().sort({ startedAt: -1 }).select('name startedAt endedAt isCurrent').lean());
}

export async function startTerm(req, res) {
  if (req.body?.confirm !== true) throw httpError(400, 'Confirm that you want to start a new term.');
  const result = await startNewTerm({ name: req.body?.name, expectedCurrentId: req.body?.currentTermId, user: req.user });
  res.status(201).json({ term: result.term, ended: { _id: result.ended._id, name: result.ended.name }, modules: result.modules });
}

async function termWithSnapshot(id) {
  const term = await Term.findById(toObjectId(id, 'termId')).lean();
  if (!term) throw httpError(404, 'Term not found.');
  const rows = await TermSnapshot.find({ termId: term._id }).lean();
  if (!rows.length) throw httpError(404, 'This term has no snapshot yet. A snapshot is saved when the term ends.');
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

