import { GAME_TYPES } from '../constants/gameTypes.js';
import { isDragDropScenario, publicScenario } from './photoLabelling.js';
import { publicClinic } from './plantClinic.js';
import { publicPest } from './pestId.js';
import { isDecisionScenario, publicDecision } from './decisionCards.js';

/**
 * Whether a mission carries a labelling answer key (by its game type or its
 * shape): photo labelling, and the Module 4 drag-and-drop levels, which are
 * played as labelling rounds (their targets name the right label).
 */
const isLabelling = (mission) =>
  mission?.gameType === GAME_TYPES.PHOTO_LABELLING
  || (Array.isArray(mission?.scenarioData?.rounds) && mission.scenarioData.rounds.some((r) => Array.isArray(r?.labels)))
  || isDragDropScenario(mission?.scenarioData);

/**
 * A mission as a student may see it. Labelling missions (photo labelling and
 * drag-and-drop) lose their
 * answer key (label texts, which label goes in which box, the facts): the
 * cards arrive when an attempt starts, and the facts after each check (see
 * missionAttempt.controller.js). A decision level loses the points and the
 * feedback of its cards: they arrive when a card is confirmed. Every other
 * game is returned unchanged.
 */
export function missionForStudent(mission) {
  if (!mission) return mission;
  const plain = typeof mission.toObject === 'function' ? mission.toObject() : mission;
  // Plant Clinic: the plants and requests only; diagnoses, symptoms and clues stay on the server (utils/plantClinic.js).
  if (plain.gameType === GAME_TYPES.PLANT_CLINIC) return { ...plain, scenarioData: publicClinic(plain.scenarioData) };
  // Pest Identification: photos, clue names and choices only; answers, clue texts and the Pest Dex stay on the server (utils/pestId.js).
  if (plain.gameType === GAME_TYPES.PEST_ID) return { ...plain, scenarioData: publicPest(plain.scenarioData) };
  // A Module 1 level often has no game type of its own: its shape tells.
  if (isDecisionScenario(plain.scenarioData)) return { ...plain, scenarioData: publicDecision(plain.scenarioData) };
  if (!isLabelling(mission)) return mission;
  return { ...plain, scenarioData: publicScenario(plain.scenarioData) };
}

/** Missions students can see and that count (an unpublished level is hidden, its data kept). */
export const PUBLISHED = Object.freeze({ isPublished: { $ne: false } });
export const isPublished = (mission) => mission?.isPublished !== false;

/** Applies missionForStudent when the viewer is a student. */
export const missionForViewer = (mission, user) => (user?.role === 'student' ? missionForStudent(mission) : mission);
