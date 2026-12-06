/**
 * Checks that every module shows one level count everywhere:
 *
 *   npm run check:mission-counts             (from backend/)
 *   npm run check:mission-counts -- --no-db  (seed data only)
 *
 * For each module, in the seed data and (unless --no-db) in the database:
 * - the Course Modules card count (buildStudentCurriculum totalLevels),
 * - the levels screen count (orderModuleMissionLevels),
 * - and the playable missions count (published, the server rule in
 *   utils/playableMissions.js)
 * must be the same number, and no leftover decision-making review level may
 * still be published in a module that plays another game (the rule of
 * scripts/sync-playable-missions.js). Read only. Exit code 1 if anything differs.
 */
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { planPlayableSync } from './lib/playableSync.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const frontend = (rel) => import(pathToFileURL(path.resolve(HERE, '../../frontend/src', rel)).href);
const { buildStudentCurriculum, orderModuleMissionLevels, getModuleLessons, isPlayableMission } = await frontend('utils/curriculum.js');

const id = (x) => (x == null ? x : String(x));
/** Plain ids, as the browser sees them from the API. */
const plain = ({ modules, lessons, missions }) => ({
  modules: modules.map((m) => ({ ...m, _id: id(m._id) })),
  lessons: lessons.map((l) => ({ ...l, _id: id(l._id), moduleId: id(l.moduleId) })),
  missions: missions.map((m) => ({ ...m, _id: id(m._id), lessonId: id(m.lessonId) })),
});

export function countProblems(source, data) {
  const { modules, lessons, missions } = plain(data);
  const problems = [];
  const rows = [];
  // The browser keeps only playable missions (services/serviceContext.js), so do the same here.
  const shown = missions.filter(isPlayableMission);
  const curriculum = buildStudentCurriculum({ modules, lessons, missions: shown, attempts: [], progress: [] });
  for (const entry of curriculum) {
    const { module } = entry;
    const moduleLessons = getModuleLessons(lessons, module._id);
    const lessonIds = new Set(moduleLessons.map((l) => l._id));
    const card = entry.totalLevels;
    const screen = orderModuleMissionLevels(module, moduleLessons, shown).length;
    const playable = missions.filter((m) => lessonIds.has(m.lessonId) && m.isPublished !== false).length;
    rows.push({ moduleNumber: module.moduleNumber, card, screen, playable });
    if (card !== screen || card !== playable) problems.push(`${source}: Module ${module.moduleNumber} card ${card}, levels screen ${screen}, playable ${playable}`);
  }
  const plan = planPlayableSync({ modules, lessons, missions });
  for (const m of plan.toHide) problems.push(`${source}: Module ${m.moduleNumber} still publishes the review level ${m._id} (stored level ${m.levelNumber}); run scripts/sync-playable-missions.js`);
  return { rows, problems };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [{ default: modules }, { default: lessons }, { default: missions }] = await Promise.all([frontend('data/modules.js'), frontend('data/lessons.js'), frontend('data/missions.js')]);
  const results = [countProblems('seed data', { modules, lessons, missions })];

  if (!process.argv.includes('--no-db') && process.env.MONGODB_URI) {
    const { default: mongoose } = await import('mongoose');
    const { Lesson, Mission, Module } = await import('../models/index.js');
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
    try {
      results.push(countProblems('database', {
        modules: await Module.find().lean(),
        lessons: await Lesson.find({}, { _id: 1, moduleId: 1, lessonNumber: 1, title: 1 }).lean(),
        missions: await Mission.find({}, { _id: 1, lessonId: 1, levelNumber: 1, gameType: 1, isPublished: 1, maxXP: 1, 'scenarioData.title': 1 }).lean(),
      }));
    } finally {
      await mongoose.disconnect();
    }
  }

  const sources = ['seed data', 'database'];
  results.forEach((r, i) => console.log(`${sources[i]}: ${r.rows.map((x) => `M${x.moduleNumber} ${x.card}/${x.screen}/${x.playable}`).join(', ')} (card/levels screen/playable)`));
  const problems = results.flatMap((r) => r.problems);
  if (problems.length) {
    for (const p of problems) console.log(`PROBLEM ${p}`);
    process.exit(1);
  }
  console.log('Every module shows the same level count on its card, its levels screen and in its playable missions.');
}
