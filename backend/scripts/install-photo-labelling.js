/**
 * Switches Module 4's drag-and-drop missions to the photo labelling game,
 * from the photos and round files in frontend/public/images/labelling/module-4/.
 *
 *   node scripts/install-photo-labelling.js                  dry run (default): what would change
 *   node scripts/install-photo-labelling.js --apply          back up, then switch every mission that is ready
 *   node scripts/install-photo-labelling.js --restore backups/module4-before-photo-labelling-<time>.json [--apply]
 *
 * Safety
 * - A mission switches only when at least 3 of its rounds are ready (photo
 *   present, "status": "ready", valid). Otherwise it is left exactly as it is
 *   and reported as "waiting for photos": never half-built.
 * - Missions are found by Module 4 + level (from missions.json) and their
 *   current title must be the old one (or already the new one, so a rerun
 *   only refreshes). Anything else is skipped.
 * - Only gameType and scenarioData change. _id, lesson, level and max XP stay,
 *   so attempts, completions, progress and XP stay linked. Nothing else in
 *   the database is touched.
 * - --apply first writes the missions as they are now to
 *   backend/backups/module4-before-photo-labelling-<time>.json (git-ignored).
 * - Running it twice is safe; the database address is never printed.
 * - The photos must be deployed with the frontend (committed and pushed)
 *   before or together with --apply, or students would see missing images.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Mission, MissionAttempt, Module } from '../models/index.js';
import { GAME_TYPES } from '../constants/gameTypes.js';
import { buildLabellingMission, loadLabellingModule } from '../utils/labellingContent.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const restoreAt = process.argv.indexOf('--restore');
const restoreFile = restoreAt > -1 ? process.argv[restoreAt + 1] : null;
const MODULE_NUMBER = 4;
const SLUG = 'module-4';

const mod = loadLabellingModule(SLUG);
if (!restoreFile && (!mod.manifest || mod.problems.length)) {
  for (const p of mod.problems) console.log(`error: ${p}`);
  console.log('The labelling folder has problems; nothing was changed. Run: cd frontend && npm run check:labelling');
  process.exit(1);
}

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to write)');

try {
  const module = await Module.findOne({ moduleNumber: MODULE_NUMBER }).lean();
  if (!module) throw new Error(`Module ${MODULE_NUMBER} not found.`);
  const lessonIds = (await Lesson.find({ moduleId: module._id }).select('_id').lean()).map((l) => l._id);

  if (restoreFile) {
    const saved = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    for (const m of saved.missions) {
      const now = await Mission.findById(m._id).lean();
      if (!now) {
        console.log(`Mission ${m._id} no longer exists: skipped.`);
        continue;
      }
      console.log(`${apply ? 'Restoring' : 'Would restore'} level ${m.levelNumber}: "${now.scenarioData?.title}" (${now.gameType ?? 'module game'}) → "${m.scenarioData?.title}" (${m.gameType ?? 'module game'})`);
      if (apply) await Mission.updateOne({ _id: m._id }, { $set: { gameType: m.gameType ?? null, scenarioData: m.scenarioData } });
    }
    if (!apply) console.log('Dry run: nothing was changed.');
  } else {
    const plan = [];
    for (const entry of mod.manifest.missions) {
      const matches = await Mission.find({ lessonId: { $in: lessonIds }, levelNumber: entry.level }).lean();
      if (matches.length !== 1) {
        console.log(`Level ${entry.level}: expected one mission, found ${matches.length}: skipped.`);
        continue;
      }
      const mission = matches[0];
      const built = buildLabellingMission(mod, entry);
      const title = mission.scenarioData?.title;
      const attempts = await MissionAttempt.countDocuments({ missionId: mission._id });
      const label = `Level ${entry.level} "${title}" (${attempts} attempt(s))`;
      if (title !== entry.currentTitle && title !== entry.title && !(entry.previousTitles ?? []).includes(title)) {
        console.log(`${label}: expected the title "${entry.currentTitle}": skipped, nothing changed.`);
      } else if (!built.scenarioData) {
        console.log(`${label}: waiting for photos — ${built.ready.length} of ${entry.rounds.length} rounds ready (needs 3). Left as it is.`);
        for (const w of built.waiting) console.log(`    ${w.id}: ${w.state}`);
        for (const e of built.errors ?? []) console.log(`    error: ${e.message}`);
      } else if (mission.gameType === GAME_TYPES.PHOTO_LABELLING && JSON.stringify(mission.scenarioData) === JSON.stringify(built.scenarioData)) {
        console.log(`${label}: already installed (${built.ready.length} rounds).`);
      } else {
        plan.push({ mission, scenarioData: built.scenarioData, attempts });
        console.log(`${label}: ${apply ? 'will switch' : 'would switch'} to photo labelling with ${built.ready.length} rounds (${built.ready.join(', ')}). Kept: id, lesson, level, max XP ${mission.maxXP}, attempts.`);
      }
    }
    if (!plan.length) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const all = await Mission.find({ lessonId: { $in: lessonIds }, levelNumber: { $in: mod.manifest.missions.map((e) => e.level) } }).lean();
      const dir = path.join(backendDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `module4-before-photo-labelling-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ savedAt: new Date().toISOString(), module: MODULE_NUMBER, missions: all }, null, 2));
      console.log(`Backed up ${all.length} missions to backups/${path.basename(file)}`);
      for (const { mission, scenarioData, attempts } of plan) {
        const r = await Mission.updateOne(
          { _id: mission._id, 'scenarioData.title': mission.scenarioData?.title },
          { $set: { gameType: GAME_TYPES.PHOTO_LABELLING, scenarioData } },
        );
        const after = await MissionAttempt.countDocuments({ missionId: mission._id });
        console.log(r.modifiedCount === 1
          ? `Level ${mission.levelNumber} switched (${scenarioData.rounds.length} rounds); attempts ${attempts} → ${after}.`
          : `Level ${mission.levelNumber}: the mission changed meanwhile; nothing written.`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
