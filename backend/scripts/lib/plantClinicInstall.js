/**
 * Installing the Plant Clinic levels on Module 2 (used by
 * scripts/install-plant-clinic.js, the test sandbox and the tests).
 *
 * Each content level belongs to a lesson (lessonNumbers[n] for level n + 1).
 * It is installed on that lesson's first main-game level (identification,
 * inspection or plant clinic; not the "Review scenarios" levels of another
 * game type). The mission keeps its _id, lesson, level number and max XP, so
 * attempts, progress and XP stay linked; only gameType, scenarioData and
 * isPublished change. A lesson without a main-game level gets a new one.
 *
 * Main-game levels left over (an older version had more levels) are set
 * unpublished: hidden from students and not counted in the level map, module
 * progress or "Next level", with all their attempts, completions and XP kept.
 * Nothing is ever deleted, and max XP is never changed.
 */
import { GAME_TYPES } from '../../constants/gameTypes.js';

export const MAIN_FAMILY = [GAME_TYPES.IDENTIFICATION, GAME_TYPES.INSPECTION, GAME_TYPES.PLANT_CLINIC];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const published = (m) => m.isPublished !== false;

/** What would change: one row per content level, plus the main levels to unpublish. */
export function planClinicInstall({ module, lessons, missions, levels, lessonNumbers }) {
  const byNumber = new Map(lessons.map((l) => [Number(l.lessonNumber), l]));
  const main = missions
    .filter((m) => lessons.some((l) => String(l._id) === String(m.lessonId)) && MAIN_FAMILY.includes(m.gameType ?? module.gameType))
    .sort((a, b) => (a.levelNumber ?? 0) - (b.levelNumber ?? 0));
  const used = new Set();
  let nextLevelNumber = Math.max(0, ...missions.map((m) => m.levelNumber ?? 0));
  const rows = levels.map((content, i) => {
    const lesson = byNumber.get(Number(lessonNumbers?.[i])) ?? null;
    const m = lesson ? main.find((x) => String(x.lessonId) === String(lesson._id) && !used.has(String(x._id))) : main.find((x) => !used.has(String(x._id)));
    if (!m) {
      nextLevelNumber += 1;
      return { position: i + 1, action: 'add', content, lessonId: lesson?._id ?? main[main.length - 1]?.lessonId, levelNumber: nextLevelNumber, maxXP: main[0]?.maxXP ?? 150, lessonNumber: lesson?.lessonNumber ?? null };
    }
    used.add(String(m._id));
    const installed = m.gameType === GAME_TYPES.PLANT_CLINIC && same(m.scenarioData, content) && published(m);
    return {
      position: i + 1,
      action: installed ? 'already' : 'convert',
      missionId: m._id,
      lessonId: m.lessonId,
      lessonNumber: lesson?.lessonNumber ?? null,
      levelNumber: m.levelNumber,
      maxXP: m.maxXP,
      from: { gameType: m.gameType ?? module.gameType, title: m.scenarioData?.title ?? '', published: published(m) },
      content,
    };
  });
  const extra = main.filter((m) => !used.has(String(m._id))).map((m) => ({
    missionId: m._id,
    levelNumber: m.levelNumber,
    title: m.scenarioData?.title,
    action: published(m) ? 'unpublish' : 'already hidden',
  }));
  return { rows, extra };
}

/** Writes the plan. Each update only applies if the mission is still what was planned from. */
export async function applyClinicInstall(Mission, plan) {
  const done = [];
  for (const row of plan.rows) {
    if (row.action === 'convert') {
      const r = await Mission.updateOne(
        { _id: row.missionId, 'scenarioData.title': row.from.title },
        { $set: { gameType: GAME_TYPES.PLANT_CLINIC, scenarioData: row.content, isPublished: true } },
      );
      done.push({ position: row.position, missionId: row.missionId, result: r.modifiedCount === 1 ? 'converted' : 'changed meanwhile: skipped' });
    } else if (row.action === 'add') {
      const created = await Mission.create({ lessonId: row.lessonId, levelNumber: row.levelNumber, maxXP: row.maxXP, gameType: GAME_TYPES.PLANT_CLINIC, scenarioData: row.content, isPublished: true });
      done.push({ position: row.position, missionId: created._id, result: 'added' });
    } else done.push({ position: row.position, missionId: row.missionId, result: 'already installed' });
  }
  for (const x of plan.extra) {
    if (x.action !== 'unpublish') continue;
    await Mission.updateOne({ _id: x.missionId }, { $set: { isPublished: false } });
    done.push({ position: null, missionId: x.missionId, result: `unpublished (level ${x.levelNumber} "${x.title}", its attempts and XP kept)` });
  }
  return done;
}
