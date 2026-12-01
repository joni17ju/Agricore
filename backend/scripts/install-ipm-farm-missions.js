/**
 * Turn the four Module 5 strategy missions into the IPM Farm Manager game,
 * one level per lesson, from the content files in content/ipm-farm/.
 *
 *   node scripts/install-ipm-farm-missions.js            dry run (default): shows what would change
 *   node scripts/install-ipm-farm-missions.js --apply    backs up the four missions, then writes them
 *
 *   Level 1  Pest Problem Diagnosis           "Tunnels in the Tomato Leaves"   → Scout and Diagnose
 *   Level 2  Pest Management Concepts         "Hopperburn in the Rice Field"   → Thresholds and Resurgence
 *   Level 3  Pest Management Strategies       "Wilted Eggplant Shoots"         → The Tactics Pyramid
 *   Level 4  Planning Pest Management Programs "Season Plan for the Cornfield" → The Full Season
 *
 * Safety
 * - Each mission is found by Module 5 + level number, and its current title
 *   must be the old one above (or already the new one, so a rerun only
 *   refreshes it). Anything else is skipped: the script cannot overwrite a
 *   mission an instructor has since replaced.
 * - Only gameType and scenarioData are written. _id, lesson, level number and
 *   max XP stay, so every saved attempt, the lesson progress and the XP
 *   already earned stay linked to the mission. No attempt, progress or user
 *   is touched; students who completed the old mission keep it completed.
 * - The content is validated with the same rules the mission editor uses; any
 *   error stops the script before it connects.
 * - --apply first writes the four missions as they are now to
 *   backend/backups/module5-before-ipm-farm-<timestamp>.json (git-ignored).
 *   Restore with: node scripts/install-ipm-farm-missions.js --restore <that file> [--apply]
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
const apply = process.argv.includes('--apply');
const restoreAt = process.argv.indexOf('--restore');
const restoreFile = restoreAt > -1 ? process.argv[restoreAt + 1] : null;
const MODULE_NUMBER = 5;
const LEVELS = [
  { level: 1, oldTitle: 'Tunnels in the Tomato Leaves', file: 'm5-lv1-scout-and-diagnose.json' },
  { level: 2, oldTitle: 'Hopperburn in the Rice Field', file: 'm5-lv2-thresholds.json' },
  { level: 3, oldTitle: 'Wilted Eggplant Shoots', file: 'm5-lv3-tactics-pyramid.json' },
  { level: 4, oldTitle: 'Season Plan for the Cornfield', file: 'm5-lv4-full-season.json' },
];

for (const l of LEVELS) {
  l.content = JSON.parse(fs.readFileSync(path.join(backendDir, 'content/ipm-farm', l.file), 'utf8'));
  const { errors, warnings } = validateScenario(GAME_TYPES.IPM_FARM, l.content);
  for (const w of warnings) console.log(`warning ${l.file} ${w.path}: ${w.message}`);
  if (errors.length) {
    for (const e of errors) console.log(`error ${l.file} ${e.path}: ${e.message}`);
    console.log('A content file has errors; nothing was changed.');
    process.exit(1);
  }
}

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to write)');

const describe = (m, attempts, passed) =>
  `id ${m._id}, level ${m.levelNumber}, max XP ${m.maxXP}, game ${m.gameType ?? '(module default)'}, title "${m.scenarioData?.title}", ${attempts} attempt(s), ${passed} passed`;

try {
  const module = await Module.findOne({ moduleNumber: MODULE_NUMBER }).lean();
  if (!module) throw new Error(`Module ${MODULE_NUMBER} not found.`);
  const lessonIds = (await Lesson.find({ moduleId: module._id }).select('_id').lean()).map((l) => l._id);

  if (restoreFile) {
    // Put the backed-up gameType and scenarioData back, mission by mission (same ids).
    const saved = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    for (const m of saved.missions) {
      const now = await Mission.findById(m._id).lean();
      if (!now) {
        console.log(`Mission ${m._id} no longer exists: skipped.`);
        continue;
      }
      console.log(`${apply ? 'Restoring' : 'Would restore'} level ${m.levelNumber}: "${now.scenarioData?.title}" → "${m.scenarioData?.title}" (${m.gameType ?? 'module default'})`);
      if (apply) await Mission.updateOne({ _id: m._id }, { $set: { gameType: m.gameType ?? null, scenarioData: m.scenarioData } });
    }
    if (!apply) console.log('Dry run: nothing was changed.');
  } else {
    const found = [];
    for (const l of LEVELS) {
      const matches = await Mission.find({ lessonId: { $in: lessonIds }, levelNumber: l.level }).lean();
      if (matches.length !== 1) throw new Error(`Expected one mission at Module 5 level ${l.level}, found ${matches.length}. Nothing was changed.`);
      const m = matches[0];
      const attempts = await MissionAttempt.countDocuments({ missionId: m._id });
      const passed = await MissionAttempt.countDocuments({ missionId: m._id, isPassed: true });
      found.push({ ...l, mission: m, attempts, passed });
      console.log(`Level ${l.level} found: ${describe(m, attempts, passed)}`);
    }

    const todo = [];
    for (const f of found) {
      const title = f.mission.scenarioData?.title;
      if (title !== f.oldTitle && title !== f.content.title) {
        console.log(`Level ${f.level}: expected "${f.oldTitle}" (or "${f.content.title}"), found "${title}": skipped.`);
      } else if (f.mission.gameType === GAME_TYPES.IPM_FARM && JSON.stringify(f.mission.scenarioData) === JSON.stringify(f.content)) {
        console.log(`Level ${f.level}: already installed.`);
      } else {
        todo.push(f);
        console.log(`Level ${f.level}: ${apply ? 'will change' : 'would change'} gameType ${f.mission.gameType ?? '(module default)'} → ${GAME_TYPES.IPM_FARM}, scenarioData → "${f.content.title}" (${f.content.farm.weeks} weeks, ${f.content.farm.plots.length} plots). Kept: id, lesson, level, max XP ${f.mission.maxXP}, ${f.attempts} attempt(s).`);
      }
    }

    if (!todo.length) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.join(backendDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `module5-before-ipm-farm-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ savedAt: new Date().toISOString(), module: MODULE_NUMBER, missions: found.map((f) => f.mission) }, null, 2));
      console.log(`Backed up the four missions to backups/${path.basename(file)}`);
      for (const f of todo) {
        const result = await Mission.updateOne(
          { _id: f.mission._id, levelNumber: f.level, 'scenarioData.title': f.mission.scenarioData?.title },
          { $set: { gameType: GAME_TYPES.IPM_FARM, scenarioData: f.content } },
        );
        if (result.modifiedCount !== 1) {
          console.log(`Level ${f.level}: the mission changed meanwhile; nothing was written for it.`);
          continue;
        }
        const after = await Mission.findById(f.mission._id).lean();
        const attempts = await MissionAttempt.countDocuments({ missionId: f.mission._id });
        const passed = await MissionAttempt.countDocuments({ missionId: f.mission._id, isPassed: true });
        const same = String(after.lessonId) === String(f.mission.lessonId) && after.maxXP === f.mission.maxXP && attempts === f.attempts && passed === f.passed;
        console.log(`Level ${f.level} installed: ${describe(after, attempts, passed)}${same ? '' : '  WARNING: something other than the game changed; restore from the backup.'}`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
