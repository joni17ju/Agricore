import { Lesson, LessonVersion, Module, ModuleVersion, Term, TermSnapshot } from '../models/index.js';
import { actorOf, baselineIfMissing, logActivity } from './contentHistory.js';
import { httpError } from './http.js';

/** The name the first install gave the first school year, before school year names. */
export const DEFAULT_TERM_NAME = 'Current term';

export const SCHOOL_YEAR_NAME_MIN = 3;
export const SCHOOL_YEAR_NAME_MAX = 40;

/**
 * The school year for a date: from June to December it is this year to the
 * next ("A.Y. 2026-2027"), from January to May the year before to this year.
 * SCHOOL_YEAR_NAME (backend/.env) overrides it.
 */
export function schoolYearName(now = new Date(), env = process.env) {
  const override = String(env.SCHOOL_YEAR_NAME ?? '').trim();
  if (override) return override.slice(0, SCHOOL_YEAR_NAME_MAX);
  const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  return `A.Y. ${start}-${start + 1}`;
}

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A clean school year name of 3 to 40 characters, or a 400. */
export function cleanSchoolYearName(name) {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (clean.length < SCHOOL_YEAR_NAME_MIN || clean.length > SCHOOL_YEAR_NAME_MAX) {
    throw httpError(400, `Give the school year a name of ${SCHOOL_YEAR_NAME_MIN} to ${SCHOOL_YEAR_NAME_MAX} characters.`);
  }
  return clean;
}

async function assertSchoolYearNameFree(name, ignoreId = null) {
  const clash = await Term.exists({ name: new RegExp(`^${escapeRegex(name)}$`, 'i'), ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) });
  if (clash) throw httpError(409, 'A school year with this name already exists. Choose another name.');
}

/** The current school year { _id, name }, or null (before the install). */
export async function currentTerm() {
  return Term.findOne({ isCurrent: true }).select('_id name').lean();
}

/**
 * A sections filter for one school year (the current one by default).
 * Sections made before school years (no termId) count as the first one,
 * which is the current one until a new school year starts.
 */
export async function sectionYearFilter(termId) {
  const id = termId ?? (await currentTermId());
  if (!id) return {};
  const first = await Term.findOne().sort({ startedAt: 1, _id: 1 }).select('_id').lean();
  return first && String(first._id) === String(id) ? { termId: { $in: [id, null] } } : { termId: id };
}

/** The admin renames a school year (logged in the activity log). */
export async function renameTerm({ id, name, user }) {
  const clean = cleanSchoolYearName(name);
  const term = await Term.findById(id);
  if (!term) throw httpError(404, 'School year not found.');
  if (term.name === clean) return term.toObject();
  await assertSchoolYearNameFree(clean, term._id);
  const before = term.name;
  term.name = clean;
  await term.save();
  await logActivity({
    entityType: 'term',
    entityId: term._id,
    entityTitle: clean,
    action: 'rename-term',
    actor: actorOf(user),
    summary: `Renamed the school year "${before}" to "${clean}".`,
    changedFields: ['name'],
  });
  return term.toObject();
}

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
  // No name given: named from today's date ("A.Y. 2027-2028").
  const clean = cleanSchoolYearName(String(name ?? '').trim() || schoolYearName());
  await assertSchoolYearNameFree(clean);
  const current = await Term.findOne({ isCurrent: true }).lean();
  if (!current) throw httpError(409, 'There is no current school year yet. Run the school year install first.');
  if (String(current._id) !== String(expectedCurrentId ?? '')) {
    throw httpError(409, 'The school year has already changed. Reload the page to see the current school year.');
  }
  const now = new Date();
  // The atomic claim: only one request can close this term.
  const closed = await Term.findOneAndUpdate({ _id: current._id, isCurrent: true }, { $set: { isCurrent: false, endedAt: now } }, { returnDocument: 'after' });
  if (!closed) throw httpError(409, 'The school year has already changed. Reload the page to see the current school year.');
  let modules;
  let term;
  try {
    modules = await snapshotTerm(current._id, user);
    term = await Term.create({ name: clean, startedAt: now, isCurrent: true, startedBy: user?._id ?? null });
  } catch (error) {
    // Put the old school year back, so a failed start leaves things as they were.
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
