/**
 * Turn one existing mission level into a population-simulator mission, from a content file.
 *
 *   node scripts/install-population-mission.js            dry run (default): shows what would change
 *   node scripts/install-population-mission.js --apply    backs up the mission, then writes it
 *
 * Options (the defaults install Module 1 Level 4, "Spray or Wait"):
 *   --module 1  --level 4  --title "Spray or Wait?"  --content content/population/m1-lv4-spray-or-wait.json
 *
 * Safety
 * - The mission is found by module number + level number, and its current
 *   title must match --title (or already be the content file's title, so a
 *   rerun only refreshes it). Anything else is skipped, so the script cannot
 *   overwrite a mission an instructor has since replaced.
 * - Only that one mission is written, and only its gameType and scenarioData.
 *   Its _id, lesson, level number and max XP stay, so saved attempts,
 *   progress and XP stay linked to it. No attempt, progress or user is touched.
 * - The content is validated with the same rules the mission editor uses;
 *   any error stops the script before it connects.
 * - --apply first writes the mission as it is now to
 *   backend/backups/mission-before-population-<timestamp>.json (git-ignored).
 *   Restore by writing that document's gameType and scenarioData back.
 * - Running it twice is safe: the second run reports "already installed".
 * - The database address is never printed.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Mission, MissionAttempt, Module } from '../models/index.js';
import { GAME_TYPES } from '../constants/gameTypes.js';
import { validateScenario } from '../utils/missionValidation.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const apply = process.argv.includes('--apply');
const moduleNumber = Number(arg('module', 1));
const levelNumber = Number(arg('level', 4));
const expectedTitle = arg('title', 'Spray or Wait?');
const contentFile = path.resolve(backendDir, arg('content', 'content/population/m1-lv4-spray-or-wait.json'));

const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
const { errors, warnings } = validateScenario(GAME_TYPES.POPULATION_SIM, content);
for (const w of warnings) console.log(`warning ${w.path}: ${w.message}`);
if (errors.length) {
  for (const e of errors) console.log(`error ${e.path}: ${e.message}`);
  console.log('The content file has errors; nothing was changed.');
  process.exit(1);
}

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);

const describe = (m, attempts) =>
  `id ${m._id}, level ${m.levelNumber}, max XP ${m.maxXP}, lesson ${m.lessonId}, game ${m.gameType ?? '(module default)'}, title "${m.scenarioData?.title}", ${attempts} attempt(s)`;

try {
  const module = await Module.findOne({ moduleNumber }).lean();
  if (!module) throw new Error(`Module ${moduleNumber} not found.`);
  const lessonIds = (await Lesson.find({ moduleId: module._id }).select('_id').lean()).map((l) => l._id);
  const matches = await Mission.find({ lessonId: { $in: lessonIds }, levelNumber }).lean();
  if (matches.length !== 1) throw new Error(`Expected exactly one mission at Module ${moduleNumber} level ${levelNumber}, found ${matches.length}. Nothing was changed.`);
  const mission = matches[0];
  const attempts = await MissionAttempt.countDocuments({ missionId: mission._id });
  const currentTitle = mission.scenarioData?.title;
  console.log(`Found: ${describe(mission, attempts)}`);

  if (currentTitle !== expectedTitle && currentTitle !== content.title) {
    console.log(`Expected the title "${expectedTitle}" (or "${content.title}"), found "${currentTitle}": skipped, nothing was changed.`);
  } else if (mission.gameType === GAME_TYPES.POPULATION_SIM && JSON.stringify(mission.scenarioData) === JSON.stringify(content)) {
    console.log('Already installed: nothing to change.');
  } else if (!apply) {
    console.log(`Would change ONLY this mission: gameType ${mission.gameType ?? '(module default)'} → ${GAME_TYPES.POPULATION_SIM}, scenarioData → "${content.title}" (${content.sim.days}-day season, ET ${content.sim.et}, EIL ${content.sim.eil}).`);
    console.log(`Kept: id, lesson, level ${mission.levelNumber}, max XP ${mission.maxXP}, and its ${attempts} attempt(s).`);
    console.log('Dry run: nothing was changed. Run with --apply to write it.');
  } else {
    const dir = path.join(backendDir, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `mission-before-population-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(file, JSON.stringify(mission, null, 2));
    console.log(`Backed up the mission to backups/${path.basename(file)}`);
    const result = await Mission.updateOne(
      { _id: mission._id, levelNumber: mission.levelNumber, 'scenarioData.title': currentTitle },
      { $set: { gameType: GAME_TYPES.POPULATION_SIM, scenarioData: content } },
    );
    if (result.modifiedCount !== 1) {
      console.log('The mission changed meanwhile; nothing was written.');
    } else {
      const after = await Mission.findById(mission._id).lean();
      const attemptsAfter = await MissionAttempt.countDocuments({ missionId: mission._id });
      console.log(`Installed. Now: ${describe(after, attemptsAfter)}`);
      const same = String(after.lessonId) === String(mission.lessonId) && after.levelNumber === mission.levelNumber && after.maxXP === mission.maxXP && attemptsAfter === attempts;
      console.log(same ? 'Check: id, lesson, level, max XP and attempt count are unchanged.' : 'WARNING: something other than the game changed; restore from the backup.');
    }
  }
} finally {
  await mongoose.disconnect();
}
