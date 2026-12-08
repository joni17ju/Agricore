import { MissionSetting } from '../models/index.js';
import { GAME_SETTINGS, settingsForGame } from '../constants/gameSettings.js';
import { PASSING_SCORE } from '../constants/rules.js';
import { labellingRules } from './photoLabelling.js';
import { timeLimitOf } from './speedBonus.js';
import { httpError } from './http.js';

/**
 * Game settings per section (constants/gameSettings.js).
 *
 *   levelDefaults      the level's own values (what it played with before settings existed)
 *   effectiveSettings  those defaults merged with the section's override
 *   applySettings      a copy of the scenario with the snapshot applied (tries, clock)
 *   isPassedWith       the pass decision from the snapshot
 *
 * A session stores the effective values at start (settingsUsed), and the
 * scoring, pass decision, tries and clock read only that snapshot, so a change
 * never touches a game already started or a past result.
 */

const specimenCount = (data) => Math.max(1, Array.isArray(data?.specimens) ? data.specimens.length : 0);

/** The level's own values: exactly what the game used before settings existed. */
export function levelDefaults(gameType, data) {
  const out = {};
  for (const key of settingsForGame(gameType)) {
    if (key === 'passMark') out.passMark = PASSING_SCORE;
    else if (key === 'maxTries') out.maxTries = labellingRules(data).triesPerRound;
    else if (key === 'timePerSpecimenSeconds') out.timePerSpecimenSeconds = Math.round(timeLimitOf(data) / specimenCount(data));
    else if (key === 'published') out.published = true;
  }
  return out;
}

/** Keeps only the keys this game honours. */
const pick = (gameType, values) => Object.fromEntries(
  settingsForGame(gameType).filter((k) => values && values[k] !== undefined).map((k) => [k, values[k]]),
);

/** { values, overrides, defaults } for one level in one section (no section = the defaults). */
export async function effectiveSettings(mission, gameType, sectionId) {
  const defaults = levelDefaults(gameType, mission.scenarioData);
  const row = sectionId ? await MissionSetting.findOne({ missionId: mission._id, sectionId }).lean() : null;
  const overrides = pick(gameType, row?.values ?? {});
  return { values: { ...defaults, ...overrides }, overrides, defaults };
}

/** The scenario as this play sees it: tries and the clock from the snapshot. */
export function applySettings(gameType, data, used) {
  if (!used || !data) return data;
  const out = { ...data };
  if (Number.isInteger(used.maxTries) && settingsForGame(gameType).includes('maxTries')) out.triesPerRound = used.maxTries;
  if (Number.isInteger(used.timePerSpecimenSeconds) && settingsForGame(gameType).includes('timePerSpecimenSeconds')) {
    out.timeLimitSeconds = used.timePerSpecimenSeconds * specimenCount(data);
  }
  return out;
}

/** The pass decision: the snapshot's pass mark, or the standard 70 when there is none (older sessions). */
export const isPassedWith = (score, used) => score >= (Number.isFinite(used?.passMark) ? used.passMark : PASSING_SCORE);

/** The mission ids hidden for a section (published switched off). */
export async function hiddenMissionIds(sectionId) {
  if (!sectionId) return new Set();
  const rows = await MissionSetting.find({ sectionId, 'values.published': false }, { missionId: 1 }).lean();
  return new Set(rows.map((r) => String(r.missionId)));
}

/**
 * Checks a settings form strictly. Returns the clean override values (only
 * those that differ from the level's defaults). Unknown keys, wrong types,
 * values off the step or out of range give a clear 400.
 */
export function validateSettingValues(gameType, values, defaults) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw httpError(400, 'Send the settings as an object.');
  const allowed = settingsForGame(gameType);
  const problems = [];
  const clean = {};
  for (const [key, value] of Object.entries(values)) {
    const def = GAME_SETTINGS[key];
    if (!def || !allowed.includes(key)) {
      problems.push({ field: key, message: def ? `${def.label} is not used by this game.` : `${key} is not a game setting.` });
      continue;
    }
    if (def.type === 'boolean') {
      if (typeof value !== 'boolean') problems.push({ field: key, message: `${def.label} must be on or off.` });
      else if (value !== defaults[key]) clean[key] = value;
      continue;
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      problems.push({ field: key, message: `${def.label} must be a whole number.` });
    } else if (value < def.min || value > def.max) {
      problems.push({ field: key, message: `${def.label} must be from ${def.min} to ${def.max}.` });
    } else if ((value - def.min) % def.step !== 0) {
      problems.push({ field: key, message: `${def.label} must go up in steps of ${def.step}.` });
    } else if (value !== defaults[key]) {
      clean[key] = value;
    }
  }
  if (problems.length) {
    const error = httpError(400, problems.map((p) => p.message).join(' '));
    error.details = problems;
    throw error;
  }
  return clean;
}

/**
 * Missions as a student of `sectionId` plays them: levels hidden for the
 * section are left out, and each keeps the effective settings (`settings`,
 * shown in the game intro) with its tries and clock applied to the scenario.
 */
export async function forStudentSection(missions, sectionId) {
  if (!missions.length) return missions;
  const { Lesson, Module } = await import('../models/index.js');
  const { missionGameType } = await import('../constants/gameTypes.js');
  const rows = sectionId ? await MissionSetting.find({ sectionId, missionId: { $in: missions.map((m) => m._id) } }).lean() : [];
  const rowOf = new Map(rows.map((r) => [String(r.missionId), r.values ?? {}]));
  const lessons = await Lesson.find({ _id: { $in: [...new Set(missions.map((m) => String(m.lessonId)))] } }).select('moduleId').lean();
  const modules = await Module.find({ _id: { $in: lessons.map((l) => l.moduleId) } }).select('gameType').lean();
  const moduleOfLesson = new Map(lessons.map((l) => [String(l._id), modules.find((m) => String(m._id) === String(l.moduleId))]));
  return missions
    .filter((m) => rowOf.get(String(m._id))?.published !== false)
    .map((m) => {
      const plain = typeof m.toObject === 'function' ? m.toObject() : m;
      const module = moduleOfLesson.get(String(plain.lessonId));
      const gameType = module ? missionGameType(module, plain) : plain.gameType;
      const values = { ...levelDefaults(gameType, plain.scenarioData), ...pick(gameType, rowOf.get(String(plain._id)) ?? {}) };
      return { ...plain, scenarioData: applySettings(gameType, plain.scenarioData, values), settings: values };
    });
}
