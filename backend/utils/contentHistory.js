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
 *   - the same editor saving again within 10 minutes, with no restore in
 *     between, updates their latest "edited" version instead of adding one
 *     (the original is never touched);
 *   - the log holds field names only (title, content, theme, media, cover),
 *     never the content itself.
 */

export const MERGE_WINDOW_MS = 10 * 60 * 1000;
export const BASELINE_NOTE = 'Original version at the time history was added';
export const OUTSIDE_NOTE = 'Changed outside the editor (for example by an install script)';
export const SYSTEM = Object.freeze({ _id: null, name: 'System', role: 'system' });

/** The person doing the change, as stored in versions and the log. */
export function actorOf(user) {
  if (!user) return SYSTEM;
  const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Unknown user';
  return { _id: user._id ?? null, name, role: user.isAdmin ? 'admin' : user.role ?? 'user' };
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
    theme: normalizeLessonTheme(lesson.theme),
    mediaAssets: cleanMedia(lesson.mediaAssets),
  };
}

export function moduleSnapshot(module) {
  return { title: module.title ?? '', coverImage: module.coverImage ?? null };
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Field names that differ between two lesson snapshots. */
export function lessonChangedFields(before, after) {
  const fields = [];
  if (before.title !== after.title) fields.push('title');
  if (before.contentBody !== after.contentBody) fields.push('content');
  if (before.theme !== after.theme) fields.push('theme');
  if (!sameJson(before.mediaAssets, after.mediaAssets)) fields.push('media');
  return fields;
}

export function moduleChangedFields(before, after) {
  const fields = [];
  if (before.title !== after.title) fields.push('title');
  if ((before.coverImage ?? null) !== (after.coverImage ?? null)) fields.push('cover');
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
async function recordChange(kind, { id, title, before, after, actor, changeType, changeNote = '' }) {
  const { Model, key, changed } = KINDS[kind];
  if (changeType === 'created') {
    const version = await addVersion(kind, id, after, { actor, changeType: 'created', changeNote: changeNote || 'First version', isOriginal: true });
    await logActivity({ entityType: kind, entityId: id, entityTitle: title, action: 'create', actor, summary: `Created the ${kind} "${title}".`, changedFields: [] });
    await stampEditor(kind, id, actor, { created: true });
    return { version, merged: false };
  }

  const fields = changed(before, after);
  if (changeType === 'edited' && fields.length === 0) return null;
  await ensureBaseline(kind, id, before);

  // The 10 minute rule: same editor, latest version is their own edit (not a restore, never the original).
  if (changeType === 'edited' && actor._id) {
    const latest = await latestOf(kind, id);
    const recent = latest && !latest.isOriginal && latest.changeType === 'edited'
      && String(latest.editedBy) === String(actor._id)
      && Date.now() - new Date(latest.editedAt).getTime() < MERGE_WINDOW_MS;
    if (recent) {
      await Model.updateOne({ _id: latest._id, isOriginal: false }, { $set: { ...after, editedAt: new Date() } });
      const log = await ActivityLog.findOne({ entityType: kind, entityId: id, action: 'edit', actorId: actor._id }).sort({ at: -1 });
      if (log && Date.now() - log.at.getTime() < MERGE_WINDOW_MS) {
        log.changedFields = [...new Set([...log.changedFields, ...fields])];
        log.at = new Date();
        log.entityTitle = title;
        log.summary = `Edited the ${kind} "${title}" (version ${latest.versionNumber}).`;
        await log.save();
      } else {
        await logActivity({ entityType: kind, entityId: id, entityTitle: title, action: 'edit', actor, summary: `Edited the ${kind} "${title}" (version ${latest.versionNumber}).`, changedFields: fields });
      }
      await stampEditor(kind, id, actor);
      return { version: { ...latest, ...after }, merged: true };
    }
  }

  const version = await addVersion(kind, id, after, { actor, changeType, changeNote });
  const action = changeType === 'restored' ? 'restore' : 'edit';
  const summary = changeType === 'restored'
    ? `Restored the ${kind} "${title}" (${changeNote}), saved as version ${version.versionNumber}.`
    : `Edited the ${kind} "${title}" (version ${version.versionNumber}).`;
  await logActivity({ entityType: kind, entityId: id, entityTitle: title, action, actor, summary, changedFields: fields });
  await stampEditor(kind, id, actor);
  void key;
  return { version, merged: false };
}

export const recordLessonChange = (args) => recordChange('lesson', args);
export const recordModuleChange = (args) => recordChange('module', args);

/** A version list without the heavy content, newest first. */
export function listVersions(kind, id) {
  const { Model, key } = KINDS[kind];
  const light = kind === 'lesson' ? '-contentBody -mediaAssets' : '-coverImage';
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
