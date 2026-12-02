/**
 * Installing the Plant Clinic levels on Module 2 (used by
 * scripts/install-plant-clinic.js, the test sandbox and the tests).
 *
 * The module's main-game levels (identification, inspection or plant clinic,
 * not the "Review scenarios" levels of another game type) are taken in play
 * order (topic order, then level number) and level n gets the content's
 * level n. Each mission keeps its _id, lesson, level number and max XP, so
 * attempts, progress and XP stay linked; only gameType and scenarioData
 * change. With fewer main levels than content levels, the rest are added as
 * new missions on the last main-level topic; with more, the extra ones are
 * left as they are. Nothing is ever deleted.
 */
import { GAME_TYPES } from '../../constants/gameTypes.js';

export const MAIN_FAMILY = [GAME_TYPES.IDENTIFICATION, GAME_TYPES.INSPECTION, GAME_TYPES.PLANT_CLINIC];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What would change: one row per content level, plus main levels left over. */
export function planClinicInstall({ module, lessons, missions, levels }) {
  const order = new Map([...lessons].sort((a, b) => (a.lessonNumber ?? 0) - (b.lessonNumber ?? 0)).map((l, i) => [String(l._id), i]));
  const main = missions
    .filter((m) => order.has(String(m.lessonId)) && MAIN_FAMILY.includes(m.gameType ?? module.gameType))
    .sort((a, b) => order.get(String(a.lessonId)) - order.get(String(b.lessonId)) || (a.levelNumber ?? 0) - (b.levelNumber ?? 0));
  const rows = levels.map((content, i) => {
    const m = main[i];
    if (!m) return { position: i + 1, action: 'add', content };
    const installed = m.gameType === GAME_TYPES.PLANT_CLINIC && same(m.scenarioData, content);
    return {
      position: i + 1,
      action: installed ? 'already' : 'convert',
      missionId: m._id,
      lessonId: m.lessonId,
      levelNumber: m.levelNumber,
      maxXP: m.maxXP,
      from: { gameType: m.gameType ?? module.gameType, title: m.scenarioData?.title ?? '' },
      content,
    };
  });
  const lastMain = main[main.length - 1] ?? null;
  const maxLevel = Math.max(0, ...missions.map((m) => m.levelNumber ?? 0));
  let next = maxLevel;
  for (const row of rows) {
    if (row.action !== 'add') continue;
    next += 1;
    row.lessonId = lastMain?.lessonId ?? [...lessons].sort((a, b) => (b.lessonNumber ?? 0) - (a.lessonNumber ?? 0))[0]?._id;
    row.levelNumber = next;
    row.maxXP = lastMain?.maxXP ?? 150;
  }
  return { rows, extra: main.slice(levels.length).map((m) => ({ missionId: m._id, levelNumber: m.levelNumber, title: m.scenarioData?.title })) };
}

/** Writes the plan. Each update only applies if the mission is still what was planned from. */
export async function applyClinicInstall(Mission, plan) {
  const done = [];
  for (const row of plan.rows) {
    if (row.action === 'convert') {
      const r = await Mission.updateOne(
        { _id: row.missionId, 'scenarioData.title': row.from.title },
        { $set: { gameType: GAME_TYPES.PLANT_CLINIC, scenarioData: row.content } },
      );
      done.push({ position: row.position, missionId: row.missionId, result: r.modifiedCount === 1 ? 'converted' : 'changed meanwhile: skipped' });
    } else if (row.action === 'add') {
      const created = await Mission.create({ lessonId: row.lessonId, levelNumber: row.levelNumber, maxXP: row.maxXP, gameType: GAME_TYPES.PLANT_CLINIC, scenarioData: row.content });
      done.push({ position: row.position, missionId: created._id, result: 'added' });
    } else done.push({ position: row.position, missionId: row.missionId, result: 'already installed' });
  }
  return done;
}
