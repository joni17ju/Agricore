import { GAME_TYPES, missionGameType } from '../constants/gameTypes.js';
import { Lesson, Mission, MissionContent, MissionContentVersion, MissionTerm, Module } from '../models/index.js';
import { applyChanges } from './missionContent.js';

/**
 * Which content a level has right now, and which content one play has.
 *
 * Everything that shows or scores a level goes through these functions:
 *   withContent(missions)          the version students get now
 *   pinnedContent(mission, session)  the version one play started with
 * Both give the mission back with its scenarioData and maxXP replaced, plus
 * contentVersionId (null = the built-in default) and defaultXP.
 */

const plain = (m) => (typeof m?.toObject === 'function' ? m.toObject() : m);

/** Lessons and modules only when a level has changes and no game type of its own. */
async function gameTypes(missions) {
  const out = new Map(missions.filter((m) => m.gameType).map((m) => [String(m._id), m.gameType]));
  const rest = missions.filter((m) => !m.gameType);
  if (!rest.length) return out;
  const lessons = await Lesson.find({ _id: { $in: rest.map((m) => m.lessonId) } }).select('moduleId').lean();
  const modules = await Module.find({ _id: { $in: lessons.map((l) => l.moduleId) } }).select('gameType').lean();
  const moduleOf = new Map(lessons.map((l) => [String(l._id), modules.find((x) => String(x._id) === String(l.moduleId))]));
  for (const m of rest) {
    const module = moduleOf.get(String(m.lessonId));
    out.set(String(m._id), module ? missionGameType(module, m) : null);
  }
  return out;
}

const build = (mission, gameType, version) => ({
  ...mission,
  ...(version.changes?.length && mission.scenarioData !== undefined ? { scenarioData: applyChanges(gameType, mission.scenarioData, version.changes) } : {}),
  maxXP: Number.isInteger(version.maxXP) ? version.maxXP : mission.maxXP,
});

/** The missions as students get them now. Order and all other fields stay the same. */
export async function withContent(missions) {
  const list = missions.map(plain);
  if (!list.length) return list;
  const states = await MissionContent.find({ _id: { $in: list.map((m) => m._id) }, current: { $ne: null } }).select('current').lean();
  const currentOf = new Map(states.map((s) => [String(s._id), s.current]));
  const changed = list.filter((m) => currentOf.get(String(m._id))?.changes?.length);
  const types = changed.length ? await gameTypes(changed) : new Map();
  return list.map((m) => {
    const current = currentOf.get(String(m._id));
    const base = { ...m, contentVersionId: current?.versionId ?? null, defaultXP: m.maxXP };
    return current ? { ...build(base, types.get(String(m._id)), current) } : base;
  });
}

export const withContentOne = async (mission) => (mission ? (await withContent([mission]))[0] : mission);

/**
 * The mission as this play started it. A play from before versions existed,
 * or one started on the built-in default, has no version: it plays the
 * default. Published versions are never deleted, so a pinned one is always there.
 */
export async function pinnedContent(mission, session) {
  const m = plain(mission);
  if (!m) return m;
  const base = { ...m, contentVersionId: session?.contentVersionId ?? null, defaultXP: m.maxXP };
  if (!session?.contentVersionId) return base;
  const version = await MissionContentVersion.findById(session.contentVersionId).select('missionId changes maxXP').lean();
  if (!version || String(version.missionId) !== String(m._id)) return base;
  const types = version.changes?.length ? await gameTypes([m]) : new Map();
  return build(base, types.get(String(m._id)), version);
}

/**
 * The approved symptoms and diseases of the Plant Clinic: everything the
 * built-in Module 2 levels use, plus what an admin added.
 */
export async function approvedTerms() {
  const [levels, extra] = await Promise.all([
    Mission.find({ gameType: GAME_TYPES.PLANT_CLINIC }).sort({ levelNumber: 1 }).select('scenarioData.symptomOptions scenarioData.diseaseOptions').lean(),
    MissionTerm.find().sort({ _id: 1 }).lean(),
  ]);
  const symptoms = new Map();
  const diseases = new Map();
  for (const l of levels) {
    for (const o of l.scenarioData?.symptomOptions ?? []) if (o?.id && !symptoms.has(o.id)) symptoms.set(o.id, o);
    for (const o of l.scenarioData?.diseaseOptions ?? []) if (o?.id && !diseases.has(o.id)) diseases.set(o.id, o);
  }
  for (const t of extra) {
    const into = t.kind === 'symptom' ? symptoms : diseases;
    if (t.term?.id && !into.has(t.term.id)) into.set(t.term.id, t.term);
  }
  return { symptoms: [...symptoms.values()], diseases: [...diseases.values()] };
}
