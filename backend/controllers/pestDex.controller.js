import { GAME_TYPES } from '../constants/gameTypes.js';
import { Lesson, Mission, MissionAttempt, Module } from '../models/index.js';
import { withContent } from '../utils/missionVersions.js';
import { PLAYABLE } from '../utils/playableMissions.js';
import { hiddenMissionIds } from '../utils/gameSettings.js';
import { dexEntries, retiredDexEntries } from '../utils/pestId.js';

/**
 * GET /api/pestDex
 *
 * The signed-in student's Pest Dex: every card of the published Pest
 * Identification levels, in level order. A card is filled in (names, order,
 * key clues, damage, natural enemies, tactics, photo) once the student has
 * identified that specimen correctly in a submitted attempt; until then it
 * is a silhouette with only its level and kind. Progress is the server's
 * record of the student's attempts, so it follows them to any device.
 *
 * Cards of specimens taken out of a level (scenarioData.retiredDex) stay for
 * a student who earned them, and are left out for everyone else: they can no
 * longer be earned, so they never show as a silhouette.
 */
export async function getPestDex(req, res) {
  // Levels hidden for the student's section are left out (game settings).
  const hidden = req.user.role === 'student' ? await hiddenMissionIds(req.user.sectionId) : new Set();
  const missions = await withContent((await Mission.find({ gameType: GAME_TYPES.PEST_ID, ...PLAYABLE }).sort({ levelNumber: 1 }).lean()).filter((m) => !hidden.has(String(m._id))));
  const lessons = await Lesson.find({ _id: { $in: missions.map((m) => m.lessonId) } }).lean();
  const modules = await Module.find({ _id: { $in: lessons.map((l) => l.moduleId) } }).lean();
  const moduleOf = (m) => modules.find((x) => String(x._id) === String(lessons.find((l) => String(l._id) === String(m.lessonId))?.moduleId));
  const attempts = await MissionAttempt.find({ studentId: req.user._id, missionId: { $in: missions.map((m) => m._id) } }, { discovered: 1 }).lean();
  const found = new Set(attempts.flatMap((a) => (Array.isArray(a.discovered) ? a.discovered : [])));
  const seen = new Set();
  const cards = [];
  missions.forEach((m, i) => {
    for (const entry of dexEntries(m.scenarioData)) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      const kind = entry.illustration?.kind ?? (/rodent|rat|mouse/i.test(entry.group) ? 'rodent' : /bird|aves/i.test(entry.group) ? 'bird' : 'insect');
      cards.push(found.has(entry.id)
        ? { ...entry, discovered: true, level: i + 1, missionId: m._id }
        : { id: entry.id, discovered: false, level: i + 1, missionId: m._id, role: entry.role, kind });
    }
  });
  missions.forEach((m, i) => {
    for (const entry of retiredDexEntries(m.scenarioData)) {
      if (seen.has(entry.id) || !found.has(entry.id)) continue;
      seen.add(entry.id);
      cards.push({ ...entry, discovered: true, level: i + 1, missionId: m._id, retired: true });
    }
  });
  res.json({ moduleNumber: moduleOf(missions[0] ?? {})?.moduleNumber ?? null, total: cards.length, discovered: cards.filter((c) => c.discovered).length, cards });
}
