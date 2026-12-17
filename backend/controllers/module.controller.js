import { moduleReading } from '../utils/missionGate.js';
import { Lesson, LessonVersion, Mission, MissionAttempt, Module, ModuleVersion, SyllabusVersion, GAME_TYPES } from '../models/index.js';
import { csvCell } from './activityLog.controller.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { ARCHIVED_NUMBER_BASE, EDITOR_SELECT, withArchived } from '../models/archivable.js';
import { withActorNames, withEditorNames } from '../utils/editorNames.js';

/** Staff (instructors) see who created and last edited an item; students never do. */
const isStaff = (user) => Boolean(user) && user.role !== 'student';
import { assertMayRestore, actorOf, assertNotOutdated, cleanChangeNote, currentVersionNumber, stampEditor, getVersion, listVersions, logActivity, moduleSnapshot, recordModuleChange } from '../utils/contentHistory.js';
import { studentSyllabusScope } from '../utils/studentSyllabus.js';

/** GET /api/modules */
export async function listModules(req, res) {
  if (!isStaff(req.user)) {
    const syllabus = await studentSyllabusScope(req.user);
    const filter = syllabus ? { _id: { $in: [...syllabus.moduleIds] } } : {};
    return res.json(await Module.find(filter).sort({ moduleNumber: 1 }).lean());
  }
  res.json(await withEditorNames(await Module.find().select(EDITOR_SELECT).sort({ moduleNumber: 1 }).lean()));
}

/** GET /api/modules/:id */
export async function getModule(req, res) {
  if (!isStaff(req.user)) {
    const module = await findOr404(Module, req.params.id, 'Module');
    const syllabus = await studentSyllabusScope(req.user);
    if (syllabus && !syllabus.moduleIds.has(String(module._id))) throw httpError(404, 'Module not found.');
    return res.json(module);
  }
  const module = await Module.findById(toObjectId(req.params.id, 'Module id')).select(EDITOR_SELECT).lean();
  if (!module) throw httpError(404, 'Module not found.');
  res.json({ ...(await withEditorNames(module)), currentVersion: await currentVersionNumber('module', module._id) });
}

/**
 * POST /api/modules — instructor CMS.
 *
 * `moduleNumber` is optional: left out, the module is appended after the
 * highest existing number, which is what the "add module" tile wants and the
 * only ordering the unlock chain can make sense of. Passed explicitly, it is
 * checked for a clash here so the caller gets a 409 instead of a raw duplicate
 * key error from the unique index.
 */
export async function createModule(req, res) {
  const { moduleNumber, title, gameType, coverImage = null } = req.body ?? {};
  if (!title?.trim()) throw httpError(400, 'title is required.');
  if (!GAME_TYPES.includes(gameType)) throw httpError(400, `gameType must be one of: ${GAME_TYPES.join(', ')}`);

  let number = moduleNumber;
  if (number === undefined || number === null || number === '') {
    const last = await Module.findOne().sort({ moduleNumber: -1 }).select('moduleNumber');
    number = (last?.moduleNumber ?? 0) + 1;
  } else {
    number = Number(number);
    if (!Number.isInteger(number) || number < 1) throw httpError(400, 'moduleNumber must be a whole number of 1 or more.');
    if (await Module.exists({ moduleNumber: number })) {
      throw httpError(409, `Module ${number} already exists.`);
    }
  }

  const created = await Module.create({ moduleNumber: number, title: title.trim(), gameType, coverImage });
  await recordModuleChange({ id: created._id, title: created.title, before: null, after: moduleSnapshot(created), actor: actorOf(req.user), changeType: 'created' });
  res.status(201).json(created);
}

/** Renumbers the live modules 1, 2, 3 in order, one at a time (moduleNumber is unique). */
async function renumberModules() {
  const remaining = await Module.find().sort({ moduleNumber: 1 }).select('_id moduleNumber');
  for (const [index, item] of remaining.entries()) {
    if (item.moduleNumber !== index + 1) await Module.updateOne({ _id: item._id }, { $set: { moduleNumber: index + 1 } });
  }
  return remaining.length;
}

async function findAnyModule(id) {
  const module = await Module.findOne({ _id: toObjectId(id, 'module id') }).setOptions(withArchived);
  if (!module) throw httpError(404, 'Module not found.');
  return module;
}

/**
 * DELETE /api/modules/:id archives the module (nothing is deleted). Only a
 * module with no live lessons can be archived. It keeps its versions and
 * data, is hidden from students and counts, and can be brought back.
 */
export async function deleteModule(req, res) {
  const module = await findOr404(Module, req.params.id, 'Module');
  if (await SyllabusVersion.exists({ status: { $in: ['current', 'archived'] }, 'mapping.moduleId': module._id })) {
    throw httpError(409, 'This module belongs to a published syllabus and must stay available to its assigned batches. Revise the curriculum in a new syllabus version.');
  }
  const lessonCount = await Lesson.countDocuments({ moduleId: module._id });
  if (lessonCount > 0) {
    throw httpError(409, `This module still has ${lessonCount} lesson${lessonCount === 1 ? '' : 's'}. Archive its lessons first.`);
  }
  const parked = await Module.findOne().setOptions(withArchived).sort({ moduleNumber: -1 }).select('moduleNumber').lean();
  await Module.updateOne({ _id: module._id }, {
    $set: {
      isArchived: true,
      archivedBy: req.user?._id ?? null,
      archivedAt: new Date(),
      archivedNumber: module.moduleNumber,
      moduleNumber: Math.max(ARCHIVED_NUMBER_BASE, parked?.moduleNumber ?? 0) + 1,
    },
  });
  const renumbered = await renumberModules();
  await logActivity({ entityType: 'module', entityId: module._id, entityTitle: module.title, action: 'archive', actor: actorOf(req.user), summary: `Archived the module "${module.title}". Its versions are kept.` });
  res.json({ archived: true, renumbered });
}

/**
 * DELETE /api/modules/:id/permanent (admin only). Removes an archived module
 * and its saved versions for good. Refused while it still has lessons.
 */
export async function deleteModulePermanently(req, res) {
  const module = await findAnyModule(req.params.id);
  if (!module.isArchived) throw httpError(409, 'Archive the module first. Only an archived module can be deleted for good.');
  const lessons = await Lesson.countDocuments({ moduleId: module._id }).setOptions(withArchived);
  if (lessons > 0) throw httpError(409, `This module still has ${lessons} lesson${lessons === 1 ? '' : 's'} (some may be archived). Delete those first.`);
  await ModuleVersion.deleteMany({ moduleId: module._id });
  await Module.deleteOne({ _id: module._id });
  await logActivity({ entityType: 'module', entityId: module._id, entityTitle: module.title, action: 'delete', actor: actorOf(req.user), summary: `Permanently deleted the module "${module.title}".` });
  res.json({ deleted: true });
}

/** POST /api/modules/:id/unarchive: back as the last module. */
export async function unarchiveModule(req, res) {
  const module = await findAnyModule(req.params.id);
  if (!module.isArchived) throw httpError(400, 'This module is not archived.');
  const last = await Module.findOne().sort({ moduleNumber: -1 }).select('moduleNumber').lean();
  await Module.updateOne({ _id: module._id }, { $set: { isArchived: false, moduleNumber: (last?.moduleNumber ?? 0) + 1, archivedBy: null, archivedAt: null, archivedNumber: null } });
  await logActivity({ entityType: 'module', entityId: module._id, entityTitle: module.title, action: 'unarchive', actor: actorOf(req.user), summary: `Brought back the module "${module.title}".` });
  res.json(await Module.findById(module._id));
}

/** GET /api/modules/archived (content editors). */
export async function listArchivedModules(req, res) {
  res.json(await Module.find({ isArchived: true }).select('title gameType archivedAt archivedNumber').sort({ archivedAt: -1 }).lean());
}

export async function listModuleVersions(req, res) {
  const module = await findAnyModule(req.params.id);
  res.json({ module: { _id: module._id, title: module.title, isArchived: Boolean(module.isArchived) }, versions: await withActorNames(await listVersions('module', module._id), { idKey: 'editedBy', nameKey: 'editorName' }) });
}

const MANILA_CSV = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * GET /api/modules/:id/versions/export (Course access): every version of the
 * module and of its lessons (archived ones too) as CSV: item, version,
 * editor, date (Philippine time), note. Never the content itself.
 */
export async function exportModuleVersions(req, res) {
  const module = await findAnyModule(req.params.id);
  const lessons = await Lesson.find({ moduleId: module._id }).setOptions(withArchived).select('title lessonNumber').sort({ lessonNumber: 1 }).lean();
  const titles = new Map(lessons.map((l) => [String(l._id), l.title]));
  const [moduleRows, lessonRows] = await Promise.all([
    ModuleVersion.find({ moduleId: module._id }).select('versionNumber editorName editedAt changeNote isOriginal').sort({ versionNumber: -1 }).lean(),
    LessonVersion.find({ lessonId: { $in: lessons.map((l) => l._id) } }).select('lessonId versionNumber editorName editedAt changeNote isOriginal').sort({ editedAt: -1 }).lean(),
  ]);
  const line = (item, v) => [item, v.versionNumber + (v.isOriginal ? ' (Original)' : ''), v.editorName, MANILA_CSV.format(new Date(v.editedAt)).replace(',', ''), v.changeNote ?? ''].map(csvCell).join(',');
  const rows = [
    ['Item', 'Version', 'Editor', 'Date (Asia/Manila)', 'Note'].map(csvCell).join(','),
    ...moduleRows.map((v) => line(`Module: ${module.title}`, v)),
    ...lessonRows.map((v) => line(`Lesson: ${titles.get(String(v.lessonId)) ?? 'Lesson'}`, v)),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="module-history.csv"');
  res.send(`\ufeff${rows.join('\r\n')}\r\n`);
}

export async function getModuleVersion(req, res) {
  const module = await findAnyModule(req.params.id);
  const version = await getVersion('module', module._id, Number(req.params.number));
  if (!version) throw httpError(404, 'Version not found.');
  res.json(version);
}

/** Restores the saved module details as a new version. */
export async function restoreModuleVersion(req, res) {
  const module = await findAnyModule(req.params.id);
  const number = Number(req.params.number);
  const version = await getVersion('module', module._id, number);
  if (!version) throw httpError(404, 'Version not found.');
  assertMayRestore(req.user, version);
  const before = moduleSnapshot(module);
  module.title = version.title || module.title;
  module.coverImage = version.coverImage ?? null;
  if (version.description !== undefined) module.description = version.description;
  await module.save();
  const result = await recordModuleChange({ id: module._id, title: module.title, before, after: moduleSnapshot(module), actor: actorOf(req.user), changeType: 'restored', changeNote: cleanChangeNote(req.body?.changeNote) || `Restored version ${number}` });
  res.json({ module, version: result?.version ?? null });
}

/** Message for a game change on a module that already has levels or student results. */
export const GAME_LOCKED = 'This game cannot be changed because the module already has levels or student results.';

/**
 * Whether a module's mission game is fixed. Once the module has a mission
 * level, or any student attempt, changing the game would break those levels
 * and results, so the choice is locked.
 */
export async function moduleGameLock(moduleId) {
  // Archived lessons count too: their levels and results are kept.
  const lessonIds = await Lesson.find({ moduleId }).setOptions(withArchived).distinct('_id');
  const missionIds = lessonIds.length ? await Mission.find({ lessonId: { $in: lessonIds } }).distinct('_id') : [];
  const hasAttempts = missionIds.length ? Boolean(await MissionAttempt.exists({ missionId: { $in: missionIds } })) : false;
  return { missionCount: missionIds.length, hasAttempts, locked: missionIds.length > 0 || hasAttempts };
}

/** GET /api/modules/:id/game-lock: whether the instructor may still change the module's game. */
export async function getModuleGameLock(req, res) {
  const module = await findOr404(Module, req.params.id, 'Module');
  res.json(await moduleGameLock(module._id));
}

/** PATCH /api/modules/:id: learning content and unlocked game settings from the instructor CMS. */
export async function updateModule(req, res) {
  const module = await findOr404(Module, req.params.id, 'Module');
  const before = moduleSnapshot(module);
  const oldGame = module.gameType;
  const { title, description, gameType, coverImage, changeNote, baseVersion } = req.body ?? {};
  await assertNotOutdated('module', module._id, baseVersion, req.user);
  if (title !== undefined) {
    if (!String(title).trim()) throw httpError(400, 'title cannot be empty.');
    module.title = String(title).trim();
  }
  if (description !== undefined) {
    if (typeof description !== 'string' || description.trim().length > 600) {
      throw httpError(400, 'Description must be text up to 600 characters.');
    }
    module.description = description.trim() || null;
  }
  if (gameType !== undefined) {
    if (!GAME_TYPES.includes(gameType)) throw httpError(400, `gameType must be one of: ${GAME_TYPES.join(', ')}`);
    if (gameType !== module.gameType && (await moduleGameLock(module._id)).locked) {
      const error = httpError(409, GAME_LOCKED);
      error.code = 'module_game_locked';
      throw error;
    }
    module.gameType = gameType;
  }
  // null clears the cover and returns the module to its static/gradient image.
  if (coverImage !== undefined) module.coverImage = coverImage;
  await module.save();
  const actor = actorOf(req.user);
  await recordModuleChange({ id: module._id, title: module.title, before, after: moduleSnapshot(module), actor, changeType: 'edited', changeNote: cleanChangeNote(changeNote) });
  if (module.gameType !== oldGame) {
    await logActivity({ entityType: 'module', entityId: module._id, entityTitle: module.title, action: 'edit', actor, summary: `Changed the game of "${module.title}".`, changedFields: ['game'] });
    await stampEditor('module', module._id, actor);
  }
  res.json({ ...module.toObject(), currentVersion: await currentVersionNumber('module', module._id) });
}

/**
 * GET /api/modules/:id/reading: how much of this module the signed in student
 * has read, for the mission lock. Staff are never gated.
 */
export async function getModuleReading(req, res) {
  const id = toObjectId(req.params.id, 'id');
  if (req.user.role !== 'student') return res.json({ read: 0, total: 0, nextLessonId: null, unlocked: true });
  res.json(await moduleReading(req.user, id));
}
