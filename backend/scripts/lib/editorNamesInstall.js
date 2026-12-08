import { Lesson, LessonVersion, Module, ModuleVersion } from '../../models/index.js';
import { EDITOR_SELECT, withArchived } from '../../models/archivable.js';

const FIELDS = ['createdBy', 'createdByName', 'updatedBy', 'updatedByName'];
const KINDS = [
  { kind: 'module', Model: Module, Version: ModuleVersion, key: 'moduleId' },
  { kind: 'lesson', Model: Lesson, Version: LessonVersion, key: 'lessonId' },
];
const idOrNull = (v) => (v ? String(v) : null);

/**
 * What the editor-names backfill would write: for every lesson and module
 * (archived ones too), "created by" from its original version (version 1)
 * and "last edited by" from its latest version. No history means "System".
 * Content, versions and timestamps are never touched.
 */
export async function planEditorNames() {
  const changes = [];
  let total = 0;
  for (const { kind, Model, Version, key } of KINDS) {
    const items = await Model.find().setOptions(withArchived).select(`_id title ${EDITOR_SELECT}`).lean();
    total += items.length;
    for (const item of items) {
      const first = await Version.findOne({ [key]: item._id }).sort({ versionNumber: 1 }).select('editedBy editorName').lean();
      const last = await Version.findOne({ [key]: item._id }).sort({ versionNumber: -1 }).select('editedBy editorName').lean();
      const want = {
        createdBy: idOrNull(first?.editedBy),
        createdByName: first?.editorName || 'System',
        updatedBy: idOrNull(last?.editedBy),
        updatedByName: last?.editorName || 'System',
      };
      const have = { createdBy: idOrNull(item.createdBy), createdByName: item.createdByName ?? null, updatedBy: idOrNull(item.updatedBy), updatedByName: item.updatedByName ?? null };
      // Only items never filled in are written: a name saved by the app is never overwritten.
      if (have.createdByName && have.updatedByName) continue;
      const set = {};
      if (!have.createdByName) Object.assign(set, { createdBy: want.createdBy, createdByName: want.createdByName });
      if (!have.updatedByName) Object.assign(set, { updatedBy: want.updatedBy, updatedByName: want.updatedByName });
      changes.push({ kind, id: String(item._id), title: item.title, before: Object.fromEntries(FIELDS.map((f) => [f, item[f] === undefined ? '__absent__' : idOrNull(item[f]) ?? item[f]])), set });
    }
  }
  return { total, changes };
}

const modelOf = (kind) => (kind === 'module' ? Module : Lesson);
const asId = (v, mongoose) => (v ? new mongoose.Types.ObjectId(v) : null);

/** Writes the plan. Timestamps are left as they are. */
export async function applyEditorNames(plan, mongoose) {
  for (const c of plan.changes) {
    const $set = { ...c.set };
    for (const f of ['createdBy', 'updatedBy']) if (f in $set) $set[f] = asId($set[f], mongoose);
    await modelOf(c.kind).collection.updateOne({ _id: new mongoose.Types.ObjectId(c.id) }, { $set });
  }
  return plan.changes.length;
}

/** Puts the four fields back exactly as the backup saw them (absent fields are removed again). */
export async function restoreEditorNames(backup, mongoose) {
  for (const c of backup.changes ?? []) {
    const $set = {};
    const $unset = {};
    for (const f of FIELDS) {
      const v = c.before?.[f];
      if (v === '__absent__') $unset[f] = '';
      else $set[f] = ['createdBy', 'updatedBy'].includes(f) ? asId(v, mongoose) : v;
    }
    await modelOf(c.kind).collection.updateOne({ _id: new mongoose.Types.ObjectId(c.id) }, { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) });
  }
  return (backup.changes ?? []).length;
}
