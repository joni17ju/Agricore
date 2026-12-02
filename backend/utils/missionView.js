import { GAME_TYPES } from '../constants/gameTypes.js';
import { publicScenario } from './photoLabelling.js';

/** Whether a mission carries a photo-labelling answer key (by its game type or its shape). */
const isLabelling = (mission) =>
  mission?.gameType === GAME_TYPES.PHOTO_LABELLING
  || (Array.isArray(mission?.scenarioData?.rounds) && mission.scenarioData.rounds.some((r) => Array.isArray(r?.labels)));

/**
 * A mission as a student may see it. Photo-labelling missions lose their
 * answer key (label texts, which label goes in which box, the facts): the
 * cards arrive when an attempt starts, and the facts after each check (see
 * missionAttempt.controller.js). Every other game is returned unchanged.
 */
export function missionForStudent(mission) {
  if (!mission || !isLabelling(mission)) return mission;
  const plain = typeof mission.toObject === 'function' ? mission.toObject() : mission;
  return { ...plain, scenarioData: publicScenario(plain.scenarioData) };
}

/** Applies missionForStudent when the viewer is a student. */
export const missionForViewer = (mission, user) => (user?.role === 'student' ? missionForStudent(mission) : mission);
