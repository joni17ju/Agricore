import { Lesson, Mission, MissionAttempt, Module } from '../models/index.js';
import { GAME_TYPES, missionGameType } from '../constants/gameTypes.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { validateMaxXP, validateScenario } from '../utils/missionValidation.js';
import { missionForViewer } from '../utils/missionView.js';
import { withContent, withContentOne } from '../utils/missionVersions.js';
import { PLAYABLE as PUBLISHED, isPlayable as isPublished } from '../utils/playableMissions.js';
import { forStudentSection } from '../utils/gameSettings.js';
import { ARCHIVED_NUMBER_BASE } from '../models/archivable.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { studentSyllabusScope } from '../utils/studentSyllabus.js';

const NOT_ARCHIVED = { isArchived: { $ne: true } };
const missionTitle = (m) => String(m?.scenarioData?.title ?? '') || `Level ${m?.levelNumber ?? ''}`;

/** GET /api/missions?lessonId=... */
export async function listMissions(req, res) {
  const filter = {};
  if (req.query.lessonId) filter.lessonId = toObjectId(req.query.lessonId, 'lessonId');
  // Students see published levels only; instructors see every level (unpublished ones are marked).
  const found = await Mission.find(req.user?.role === 'student' ? { ...filter, ...PUBLISHED, ...NOT_ARCHIVED } : { ...filter, ...NOT_ARCHIVED }).sort({ lessonId: 1, levelNumber: 1 }).lean();
  // Students: levels hidden for their section are left out, and each carries its section's game settings.
  // Everyone gets the content students play now (the published version, or the built-in default).
  let missions = await withContent(req.user?.role === 'student' ? await forStudentSection(found, req.user.sectionId) : found);
  if (req.user?.role === 'student') {
    const syllabus = await studentSyllabusScope(req.user);
    const lessons = await Lesson.find({ _id: { $in: missions.map((mission) => mission.lessonId) } }).select('moduleId lessonNumber title isPublished').lean();
    const lessonOf = new Map(lessons.map((lesson) => [String(lesson._id), lesson]));
    missions = missions
      .filter((mission) => {
        const lesson = lessonOf.get(String(mission.lessonId));
        return lesson && lesson.isPublished !== false && (!syllabus || syllabus.moduleIds.has(String(lesson.moduleId)));
      })
      .map((mission) => {
        const lesson = lessonOf.get(String(mission.lessonId));
        return { ...mission, moduleId: lesson.moduleId, lessonNumber: lesson.lessonNumber, lessonTitle: lesson.title };
      });
  }
  // Students never receive a photo-labelling answer key.
  res.json(missions.map((m) => missionForViewer(m, req.user)));
}

/** GET /api/missions/:id */
export async function getMission(req, res) {
  const mission = await withContentOne(await findOr404(Mission, req.params.id, 'Mission'));
  if (req.user?.role !== 'student') return res.json(mission);
  if (!isPublished(mission) || mission.isArchived) throw httpError(404, 'Mission not found.');
  const [shown] = await forStudentSection([mission], req.user.sectionId);
  if (!shown) throw httpError(404, 'Mission not found.');
  const lesson = await Lesson.findById(shown.lessonId).select('moduleId lessonNumber title isPublished').lean();
  const syllabus = await studentSyllabusScope(req.user);
  if (!lesson || lesson.isPublished === false || (syllabus && !syllabus.moduleIds.has(String(lesson.moduleId)))) throw httpError(404, 'Mission not found.');
  res.json(missionForViewer({ ...shown, moduleId: lesson.moduleId, lessonNumber: lesson.lessonNumber, lessonTitle: lesson.title }, req.user));
}

/**
 * The game type a mission is played as: its own when it names one (see
 * missionGameType), otherwise its module's.
 */
async function gameTypeFor(lessonId, mission = null) {
  const lesson = await findOr404(Lesson, lessonId, 'Lesson');
  const module = await findOr404(Module, lesson.moduleId, 'Module');
  return { lesson, gameType: missionGameType(module, mission) };
}

/** An optional per-mission game type must be one of the five, or null for the module's. */
function readGameType(value) {
  if (value === undefined || value === null || value === '') return null;
  if (!Object.values(GAME_TYPES).includes(value)) {
    throw httpError(400, `gameType must be one of: ${Object.values(GAME_TYPES).join(', ')}`);
  }
  return value;
}

/**
 * Refuse content the game or the scorer could not handle, in the same plain
 * words the mission editor shows. The full list goes back as `problems` so a
 * client can show every one; the first is the message.
 */
function assertValid({ gameType, maxXP, scenarioData }) {
  if (maxXP !== undefined) {
    const problem = validateMaxXP(maxXP);
    if (problem) throw httpError(400, problem);
  }
  if (scenarioData !== undefined) {
    const { errors } = validateScenario(gameType, scenarioData);
    if (errors.length > 0) {
      const error = httpError(400, errors[0].message);
      error.problems = errors;
      throw error;
    }
  }
}

/** POST /api/missions — instructor CMS. Level numbers continue within the lesson. */
export async function createMission(req, res) {
  const { lessonId, maxXP = 100, scenarioData } = req.body ?? {};
  const ownGameType = readGameType(req.body?.gameType);
  const { lesson, gameType } = await gameTypeFor(lessonId, { gameType: ownGameType });
  if (!scenarioData || typeof scenarioData !== 'object') throw httpError(400, 'scenarioData is required.');
  assertValid({ gameType, maxXP, scenarioData });
  const last = await Mission.findOne({ lessonId: lesson._id, ...NOT_ARCHIVED }).sort({ levelNumber: -1 });
  const mission = await Mission.create({
    lessonId: lesson._id,
    levelNumber: (last?.levelNumber ?? 0) + 1,
    maxXP,
    scenarioData,
    gameType: ownGameType,
  });
  await logActivity({ entityType: 'mission', entityId: mission._id, entityTitle: missionTitle(mission), action: 'create', actor: actorOf(req.user), summary: `Created the level "${missionTitle(mission)}".` });
  res.status(201).json(mission);
}

/** PATCH /api/missions/:id */
export async function updateMission(req, res) {
  const mission = await findOr404(Mission, req.params.id, 'Mission');
  const { maxXP, scenarioData } = req.body ?? {};
  const { gameType } = await gameTypeFor(mission.lessonId, mission);
  assertValid({ gameType, maxXP, scenarioData });
  if (maxXP !== undefined) mission.maxXP = maxXP;
  if (scenarioData !== undefined) mission.scenarioData = scenarioData;
  await mission.save();
  const changed = [maxXP !== undefined && 'maxXP', scenarioData !== undefined && 'scenarioData'].filter(Boolean);
  if (changed.length) await logActivity({ entityType: 'mission', entityId: mission._id, entityTitle: missionTitle(mission), action: 'edit', actor: actorOf(req.user), summary: `Edited the level "${missionTitle(mission)}".`, changedFields: changed });
  res.json(mission);
}

/** Gives a lesson's levels (archived ones left out) the numbers 1..n again. */
async function renumber(lessonId) {
  const remaining = await Mission.find({ lessonId, ...NOT_ARCHIVED }).sort({ levelNumber: 1 });
  await Promise.all(remaining.map((item, index) => (item.levelNumber === index + 1 ? null : Mission.updateOne({ _id: item._id }, { levelNumber: index + 1 }))));
  return remaining.length;
}

/**
 * DELETE /api/missions/:id archives the level; nothing is deleted.
 *
 * It is hidden from students and from the level lists, its number moves out
 * of the way, and every student attempt stays on record. The remaining levels
 * are renumbered. POST /api/missions/:id/unarchive brings it back.
 */
export async function deleteMission(req, res) {
  const mission = await findOr404(Mission, req.params.id, 'Mission');
  if (mission.isArchived) return res.json({ archived: true, already: true });
  const keptAttempts = await MissionAttempt.countDocuments({ missionId: mission._id });
  const parked = await Mission.findOne({ lessonId: mission.lessonId }).sort({ levelNumber: -1 }).select('levelNumber').lean();
  await Mission.updateOne({ _id: mission._id }, {
    $set: {
      isArchived: true,
      archivedBy: req.user?._id ?? null,
      archivedAt: new Date(),
      archivedNumber: mission.levelNumber,
      archivedWasPublished: mission.isPublished !== false,
      isPublished: false,
      levelNumber: Math.max(ARCHIVED_NUMBER_BASE, (parked?.levelNumber ?? 0)) + 1,
    },
  });
  const renumbered = await renumber(mission.lessonId);
  await logActivity({ entityType: 'mission', entityId: mission._id, entityTitle: missionTitle(mission), action: 'archive', actor: actorOf(req.user), summary: `Archived the level "${missionTitle(mission)}" (${keptAttempts} attempts kept).` });
  res.json({ archived: true, keptAttempts, renumbered });
}

/** GET /api/missions/archived?lessonId=... (course content editors) */
export async function listArchivedMissions(req, res) {
  const filter = { isArchived: true };
  if (req.query.lessonId) filter.lessonId = toObjectId(req.query.lessonId, 'lessonId');
  const found = await Mission.find(filter).sort({ archivedAt: -1 }).select('lessonId levelNumber archivedNumber archivedAt archivedBy scenarioData.title gameType').lean();
  res.json(found);
}

/** POST /api/missions/:id/unarchive puts the level back at the end of its lesson. */
export async function unarchiveMission(req, res) {
  const mission = await findOr404(Mission, req.params.id, 'Mission');
  if (!mission.isArchived) return res.json(mission);
  const last = await Mission.findOne({ lessonId: mission.lessonId, ...NOT_ARCHIVED }).sort({ levelNumber: -1 }).select('levelNumber').lean();
  mission.set({ isArchived: false, archivedBy: null, archivedAt: null, archivedNumber: null, isPublished: mission.archivedWasPublished !== false, archivedWasPublished: null, levelNumber: (last?.levelNumber ?? 0) + 1 });
  await mission.save();
  await logActivity({ entityType: 'mission', entityId: mission._id, entityTitle: missionTitle(mission), action: 'restore', actor: actorOf(req.user), summary: `Restored the archived level "${missionTitle(mission)}".` });
  res.json(mission);
}
