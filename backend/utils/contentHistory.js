import { ActivityLog, Lesson, LessonVersion, Module, ModuleVersion } from '../models/index.js';
import { normalizeLessonTheme } from '../constants/lessonThemes.js';

/**
 * The one place that writes version history and the activity log for lessons
 * and modules. Every route that changes a lesson or module calls
 * recordLessonChange / recordModuleChange / logActivity, so none can skip it.
 *
 * Rules:
 *   - version 1 is the original (isOriginal) and is never changed or deleted;
 *   - versions are never deleted;
 *   - every save adds a new version, nothing is overwritten;
 *   - the log holds field names only (title, content, theme, media, cover),
 *     never the content itself.
 */

export const MERGE_WINDOW_MS = 10 * 60 * 1000; // kept for old imports, no longer merges
export const BASELINE_NOTE = 'Original version at the time history was added';
export const OUTSIDE_NOTE = 'Changed outside the editor (for example by an install script)';
export const SYSTEM = Object.freeze({ _id: null, name: 'System', role: 'system' });

/** The person doing the change, as stored in versions and the log. */
export function actorOf(user) {
  if (!user) return SYSTEM;
  const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Unknown user';
  return { _id: user._id ?? null, name, role: user.role ?? 'user' };
}

/* ── What a version holds ── */

const cleanMedia = (list) => (list ?? []).map((m) => {
  const plain = typeof m?.toObject === 'function' ? m.toObject() : { ...m };
  delete plain._id;
  return plain;
});

export function lessonSnapshot(lesson) {
  return {
    title: lesson.title ?? '',
    contentBody: lesson.contentBody ?? '',
    contentFormat: lesson.contentFormat ?? 'legacy',
    fourAs: lesson.fourAs ? (typeof lesson.fourAs.toObject === 'function' ? lesson.fourAs.toObject() : lesson.fourAs) : null,
    theme: normalizeLessonTheme(lesson.theme),
    mediaAssets: cleanMedia(lesson.mediaAssets),
  };
}

export function moduleSnapshot(module) {
  return { title: module.title ?? '', coverImage: module.coverImage ?? null, description: module.description ?? null };
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Field names that differ between two lesson snapshots. */
export function lessonChangedFields(before, after) {
  const fields = [];
  if (before.title !== after.title) fields.push('title');
  if (before.contentBody !== after.contentBody) fields.push('content');
  if ((before.contentFormat ?? 'legacy') !== (after.contentFormat ?? 'legacy') || !sameJson(before.fourAs ?? null, after.fourAs ?? null)) fields.push('fourAs');
  if (before.theme !== after.theme) fields.push('theme');
  if (!sameJson(before.mediaAssets, after.mediaAssets)) fields.push('media');
  return fields;
}

const STAGE_NAMES = [['activity', 'Activity'], ['analysis', 'Analysis'], ['abstraction', 'Abstraction'], ['application', 'Application']];
const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * The short line a lesson version gets instead of a typed note, from what
 * changed: "Edited Activity and Abstraction", "Edited the title and the theme".
 */
export function autoLessonSummary(before, after) {
  if (!before) return 'First version';
  const names = [];
  if (before.title !== after.title) names.push('the title');
  const stagesBefore = before.fourAs ?? {};
  const stagesAfter = after.fourAs ?? {};
  for (const [key, label] of STAGE_NAMES) {
    if (!sameJson(stagesBefore[key] ?? null, stagesAfter[key] ?? null)) names.push(label);
  }
  if ((before.contentFormat ?? 'legacy') !== (after.contentFormat ?? 'legacy') && after.contentFormat === 'four-a') names.unshift('the 4 A’s format');
  if (before.contentBody !== after.contentBody && after.contentFormat !== 'four-a') names.push('the lesson text');
  if (before.theme !== after.theme) names.push('the theme');
  if (!sameJson(before.mediaAssets, after.mediaAssets)) names.push('the pictures and videos');
  if (!names.length) return 'Saved without changes';
  const line = `Edited ${joinNames(names)}`;
  return line.length > 140 ? `${line.slice(0, 137)}...` : line;
}

export function moduleChangedFields(before, after) {
  const fields = [];
  if (before.title !== after.title) fields.push('title');
  if ((before.coverImage ?? null) !== (after.coverImage ?? null)) fields.push('cover');
  if ((before.description ?? null) !== (after.description ?? null)) fields.push('description');
  return fields;
}

/* ── Who created and last edited the item itself ── */

/**
 * Writes createdBy/createdByName (on create) and updatedBy/updatedByName on
 * the lesson or module, with the name as it is now. Only this service calls
 * it, so no route can skip it. The item's own timestamps are left alone.
 */
export async function stampEditor(kind, id, actor, { created = false } = {}) {
  const Model = kind === 'module' ? Module : Lesson;
  const who = { id: actor?._id ?? null, name: actor?.name ?? SYSTEM.name };
  const $set = { updatedBy: who.id, updatedByName: who.name };
  if (created) Object.assign($set, { createdBy: who.id, createdByName: who.name });
  await Model.updateOne({ _id: id }, { $set }, { timestamps: false });
}

/* ── The log ── */

export async function logActivity({ entityType, entityId = null, entityTitle = '', action, actor = SYSTEM, summary = '', changedFields = [], details }) {
  return ActivityLog.create({
    entityType,
    entityId,
    entityTitle: String(entityTitle ?? '').slice(0, 200),
    action,
    actorId: actor._id ?? null,
    actorName: actor.name,
    actorRole: actor.role,
    at: new Date(),
    summary: String(summary ?? '').slice(0, 300),
    changedFields,
    ...(details ? { details } : {}),
  });
}

/* ── Versions (shared by lessons and modules) ── */

const KINDS = {
  lesson: { Model: LessonVersion, key: 'lessonId', snapshot: lessonSnapshot, changed: lessonChangedFields, label: 'lesson' },
  module: { Model: ModuleVersion, key: 'moduleId', snapshot: moduleSnapshot, changed: moduleChangedFields, label: 'module' },
};

const latestOf = (kind, id) => KINDS[kind].Model.findOne({ [KINDS[kind].key]: id }).sort({ versionNumber: -1 }).lean();

async function addVersion(kind, id, snapshot, { actor, changeType, changeNote = '', isOriginal = false }) {
  const { Model, key } = KINDS[kind];
  // Retried on a clash, so two saves at the same moment both get a number.
  for (let tries = 0; tries < 5; tries += 1) {
    const latest = await latestOf(kind, id);
    const versionNumber = (latest?.versionNumber ?? 0) + 1;
    try {
      return (await Model.create({
        [key]: id,
        versionNumber,
        ...snapshot,
        editedBy: actor._id ?? null,
        editorName: actor.name,
        editedAt: new Date(),
        changeType,
        changeNote,
        isOriginal: isOriginal || versionNumber === 1,
      })).toObject();
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  throw new Error('Could not save the version. Please try again.');
}

/**
 * Makes sure the history starts with the original: when an item has no
 * versions yet (made before history existed), its state BEFORE this change
 * becomes version 1. Also, when the live item differs from its latest version
 * (changed by a script outside the editor), that state is saved first so the
 * history never loses it.
 */
async function ensureBaseline(kind, id, before) {
  const latest = await latestOf(kind, id);
  if (!latest) {
    await addVersion(kind, id, before, { actor: SYSTEM, changeType: 'baseline', changeNote: BASELINE_NOTE, isOriginal: true });
    return;
  }
  const { snapshot } = KINDS[kind];
  if (KINDS[kind].changed(snapshot(latest), before).length) {
    await addVersion(kind, id, before, { actor: SYSTEM, changeType: 'baseline', changeNote: OUTSIDE_NOTE });
  }
}

/**
 * Records one change. `before` is the snapshot before the change (null for a
 * new item), `after` the item as saved. Returns { version, merged } or null
 * when nothing changed.
 */
async function recordChange(kind, { id, title, before, after, actor, changeType, changeNote = '', stampCreator = true }) {
  const { changed } = KINDS[kind];
  if (changeType === 'created') {
    const version = await addVersion(kind, id, after, { actor, changeType: 'created', changeNote: changeNote || 'First version', isOriginal: true });
    await logActivity({ entityType: kind, entityId: id, entityTitle: title, action: 'create', actor, summary: `Created the ${kind} "${title}".`, changedFields: [] });
    await stampEditor(kind, id, actor, { created: stampCreator });
    return { version, merged: false };
  }

  const fields = changed(before, after);
  if (changeType === 'edited' && fields.length === 0) return null;
  await ensureBaseline(kind, id, before);

  // Lessons no longer ask "What did you change?": the version gets a short summary of the changed parts.
  const note = changeNote || (kind === 'lesson' && changeType === 'edited' ? autoLessonSummary(before, after) : '');
  const version = await addVersion(kind, id, after, { actor, changeType, changeNote: note });
  const action = changeType === 'restored' ? 'restore' : 'edit';
  const summary = changeType === 'restored'
    ? `Restored the ${kind} "${title}" (${changeNote}), saved as version ${version.versionNumber}.`
    : `Edited the ${kind} "${title}" (version ${version.versionNumber}).`;
  await logActivity({ entityType: kind, entityId: id, entityTitle: title, action, actor, summary, changedFields: fields });
  await stampEditor(kind, id, actor);
  return { version, merged: false };
}

export const recordLessonChange = (args) => recordChange('lesson', args);
export const recordModuleChange = (args) => recordChange('module', args);

/** A version list without the heavy content, newest first. */
export function listVersions(kind, id) {
  const { Model, key } = KINDS[kind];
  const light = kind === 'lesson' ? '-contentBody -mediaAssets -fourAs' : '-coverImage';
  return Model.find({ [key]: id }).select(light).sort({ versionNumber: -1 }).lean();
}

export function getVersion(kind, id, versionNumber) {
  const { Model, key } = KINDS[kind];
  return Model.findOne({ [key]: id, versionNumber }).lean();
}

/** For the baseline install: adds version 1 and one log entry when an item has none. */
export async function baselineIfMissing(kind, item) {
  if (await latestOf(kind, item._id)) return false;
  await addVersion(kind, item._id, KINDS[kind].snapshot(item), { actor: SYSTEM, changeType: 'baseline', changeNote: BASELINE_NOTE, isOriginal: true });
  await logActivity({ entityType: kind, entityId: item._id, entityTitle: item.title, action: 'baseline', actor: SYSTEM, summary: `${BASELINE_NOTE}: version 1 of "${item.title}".` });
  return true;
}

/** The newest version number of a lesson or module (0 when it has no history yet). */
export async function currentVersionNumber(kind, id) {
  return (await latestOf(kind, id))?.versionNumber ?? 0;
}

const MANILA_TIME = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/**
 * The edit conflict guard. The editor sends the version number it loaded
 * (baseVersion). When someone saved a newer version since, the save is refused
 * with 409 so nothing is overwritten. Only other people's saves count (the
 * editor's own saves from other tabs, like media, and script baselines do
 * not). Saves without baseVersion (older clients, scripts) are not checked.
 */
export async function assertNotOutdated(kind, id, baseVersion, actor = null) {
  if (baseVersion === undefined || baseVersion === null || baseVersion === '') return;
  const { Model, key } = KINDS[kind];
  const filter = { [key]: id, versionNumber: { $gt: Number(baseVersion) || 0 }, editedBy: { $ne: null } };
  if (actor?._id) filter.editedBy = { $nin: [null, actor._id] };
  const latest = await Model.findOne(filter).sort({ versionNumber: -1 }).lean();
  if (!latest) return;
  const error = new Error(`This ${kind} was changed by ${latest.editorName || 'someone'} at ${MANILA_TIME.format(new Date(latest.editedAt))}. Reload to see it.`);
  error.status = 409;
  error.code = 'edit_conflict';
  error.details = { currentVersion: latest.versionNumber };
  throw error;
}

/** The optional "What did you change?" note: one line, at most 140 characters. */
export const cleanChangeNote = (note) => String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);

/** An instructor may restore only a version they saved. An admin may restore any. */
export function assertMayRestore(user, version) {
  if (user?.role === 'admin') return;
  if (version?.editedBy && String(version.editedBy) === String(user?._id)) return;
  const error = new Error('You can restore only versions you saved yourself. Ask the administrator to restore this one.');
  error.status = 403;
  throw error;
}
