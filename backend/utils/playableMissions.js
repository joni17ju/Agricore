import { Lesson, Mission } from '../models/index.js';
import { PUBLISHED, isPublished } from './missionView.js';

/**
 * The one rule for which mission levels a student can play, and so which
 * levels count anywhere (module cards, the levels screen, lesson and module
 * clearing, unlocks, dashboards, reports, XP totals and previews).
 *
 * A level is playable when it is published. An unpublished level keeps its
 * data, attempts and XP, but students cannot open it and nothing counts it.
 * The frontend uses the same rule (utils/curriculum.js, isPlayableMission),
 * and `npm run check:mission-counts` checks that they agree.
 */
export const PLAYABLE = PUBLISHED;
export const isPlayable = isPublished;

/** The playable missions of one module, in lesson then level order. */
export async function playableModuleMissions(moduleId, projection = null) {
  const lessons = await Lesson.find({ moduleId }, { _id: 1, lessonNumber: 1 }).sort({ lessonNumber: 1 }).lean();
  if (lessons.length === 0) return [];
  const order = new Map(lessons.map((l, i) => [String(l._id), i]));
  const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) }, ...PLAYABLE }, projection).lean();
  return missions.sort((a, b) => order.get(String(a.lessonId)) - order.get(String(b.lessonId)) || a.levelNumber - b.levelNumber);
}

/** The playable missions of one lesson, in level order. */
export function playableLessonMissions(lessonId, projection = null) {
  return Mission.find({ lessonId, ...PLAYABLE }, projection).sort({ levelNumber: 1 }).lean();
}
