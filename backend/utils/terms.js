import { Lesson, LessonVersion, Module, ModuleVersion, Term, TermSnapshot } from '../models/index.js';
import { actorOf, baselineIfMissing, logActivity } from './contentHistory.js';
import { httpError } from './http.js';

export const DEFAULT_TERM_NAME = 'Current term';

/** The current term's id, or null (before the install). New sessions and attempts carry it. */
export async function currentTermId() {
  const term = await Term.findOne({ isCurrent: true }).select('_id').lean();
  return term?._id ?? null;
}

/**
 * The attempts filter for one term. The first term also holds the attempts
 * made before terms existed (they have no termId).
 */
export async function termFilter(termId) {
  const first = await Term.findOne().sort({ startedAt: 1, _id: 1 }).select('_id').lean();
  return first && String(first._id) === String(termId)
    ? { $or: [{ termId }, { termId: { $exists: false } }, { termId: null }] }
    : { termId };
}

const latestNumber = async (Model, key, id) => (await Model.findOne({ [key]: id }).sort({ versionNumber: -1 }).select('versionNumber').lean())?.versionNumber ?? null;

/**
 * Snapshot of every live module and lesson at its latest version, for a term.
 * An item with no history yet gets its version 1 first (from its current
 * content). Live content is never changed. Returns the number of modules.
 */
export async function snapshotTerm(termId, user) {
  const modules = await Module.find().sort({ moduleNumber: 1 }).lean();
  let count = 0;
  for (const module of modules) {
    await baselineIfMissing('module', module);
    const lessons = await Lesson.find({ moduleId: module._id }).sort({ lessonNumber: 1 }).lean();
    const lessonRows = [];
    for (const lesson of lessons) {
      await baselineIfMissing('lesson', lesson);
      lessonRows.push({ lessonId: lesson._id, versionNumber: await latestNumber(LessonVersion, 'lessonId', lesson._id) });
    }
    await TermSnapshot.updateOne(
      { termId, moduleId: module._id },
      { $setOnInsert: { moduleVersionNumber: await latestNumber(ModuleVersion, 'moduleId', module._id), lessons: lessonRows, createdBy: user?._id ?? null, at: new Date() } },
      { upsert: true },
    );
    count += 1;
  }
  return count;
}

/**
 * Starts a new term: snapshots the current term, closes it and makes the new
 * one current. `expectedCurrentId` must be the term the admin saw as current,
 * so a repeated click (or two admins at once) cannot start two terms: only
 * one request can close that term, the other gets 409.
 */
export async function startNewTerm({ name, expectedCurrentId, user }) {
  const clean = String(name ?? '').trim();
  if (clean.length < 2 || clean.length > 80) throw httpError(400, 'Give the new term a name of 2 to 80 characters.');
  if (await Term.exists({ name: clean })) throw httpError(409, 'A term with this name already exists. Choose another name.');
  const current = await Term.findOne({ isCurrent: true }).lean();
  if (!current) throw httpError(409, 'There is no current term yet. Run the terms install first.');
  if (String(current._id) !== String(expectedCurrentId ?? '')) {
    throw httpError(409, 'The term has already changed. Reload the page to see the current term.');
  }
  const now = new Date();
  // The atomic claim: only one request can close this term.
  const closed = await Term.findOneAndUpdate({ _id: current._id, isCurrent: true }, { $set: { isCurrent: false, endedAt: now } }, { returnDocument: 'after' });
  if (!closed) throw httpError(409, 'The term has already changed. Reload the page to see the current term.');
  let modules;
  let term;
  try {
    modules = await snapshotTerm(current._id, user);
    term = await Term.create({ name: clean, startedAt: now, isCurrent: true, startedBy: user?._id ?? null });
  } catch (error) {
    // Put the old term back, so a failed start leaves things as they were.
    await Term.updateOne({ _id: current._id }, { $set: { isCurrent: true, endedAt: null } }).catch(() => {});
    throw error;
  }
  await logActivity({
    entityType: 'term',
    entityId: term._id,
    entityTitle: term.name,
    action: 'start-term',
    actor: actorOf(user),
    summary: `Ended "${current.name}" (snapshot of ${modules} module${modules === 1 ? '' : 's'} saved) and started "${term.name}".`,
  });
  return { term, ended: closed.toObject(), modules };
}
