/**
 * Make every module's level count match the levels a student can really play.
 *
 *   node scripts/sync-playable-missions.js                       dry run (default): shows what would change
 *   node scripts/sync-playable-missions.js --apply               backs up the affected missions, then writes
 *   node scripts/sync-playable-missions.js --restore <backup>    dry run of putting isPublished back from a backup
 *   node scripts/sync-playable-missions.js --restore <backup> --apply
 *
 * The rule (scripts/lib/playableSync.js): in a module whose own game is not
 * decision-making (Modules 2, 3 and 4), a decision-making "review" level is
 * set unpublished, so each of those modules shows only its own game's levels
 * (Module 4: the 5 photo labelling levels). Module 1 plays decision-making, so
 * nothing there changes, and neither does Module 5.
 *
 * Safety
 * - Only isPublished changes. Nothing is ever deleted; every attempt, score,
 *   XP total and progress record stays exactly as it is.
 * - Running it again changes nothing ("Nothing to change").
 * - --apply first writes the affected missions as they are now to
 *   backups/playable-missions-before-sync-<timestamp>.json (git-ignored).
 * - The report says, as numbers only, how many students were "cleared" in a
 *   module before and after, and how many would go from cleared to not
 *   cleared. No progress record is changed for anyone.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { Lesson, Mission, MissionAttempt, Module } from '../models/index.js';
import { clearedCounts, planPlayableSync } from './lib/playableSync.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore', null);

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  const modules = await Module.find().sort({ moduleNumber: 1 }).lean();
  const lessons = await Lesson.find({}, { _id: 1, moduleId: 1, lessonNumber: 1 }).lean();
  const missions = await Mission.find({}, { _id: 1, lessonId: 1, levelNumber: 1, gameType: 1, isPublished: 1, 'scenarioData.title': 1 }).lean();

  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const now = new Map(missions.map((m) => [String(m._id), m]));
    let changes = 0;
    for (const m of backup.missions ?? []) {
      const current = now.get(String(m._id));
      if (!current) {
        console.log(`skip ${m._id}: not found any more`);
        continue;
      }
      const want = m.isPublished !== false;
      if ((current.isPublished !== false) === want) continue;
      changes += 1;
      if (!apply) console.log(`would set ${m._id} (stored level ${m.levelNumber}) back to ${want ? 'published' : 'unpublished'}`);
      else {
        await Mission.updateOne({ _id: m._id }, { $set: { isPublished: want } });
        console.log(`restored ${m._id} (stored level ${m.levelNumber}) to ${want ? 'published' : 'unpublished'}`);
      }
    }
    if (changes === 0) console.log('Nothing to restore: every mission already matches the backup.');
    else if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
  } else {
    const plan = planPlayableSync({ modules, lessons, missions });
    for (const row of plan.modules) {
      console.log(`Module ${row.moduleNumber}: ${row.publishedBefore} published now, ${row.publishedAfter} after (${row.toHide.length} to unpublish)`);
    }
    for (const m of plan.toHide) console.log(`  Will unpublish (hidden, data kept): ${m._id} Module ${m.moduleNumber} stored level ${m.levelNumber} decision-making "${m.title}"`);

    if (plan.toHide.length === 0) console.log('Nothing to change: every module already shows only its playable levels.');
    else {
      const attempts = await MissionAttempt.find({ isPassed: true }, { studentId: 1, missionId: 1 }).lean();
      const counts = clearedCounts({ plan, attempts });
      for (const c of counts) {
        console.log(`  Module ${c.moduleNumber}: ${c.before} students cleared now, ${c.after} after; ${c.lost} would go from cleared to not cleared; ${c.passedOnlyHidden} passed only levels that will be hidden (no progress record is changed).`);
      }
      if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        const dir = path.resolve('backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `playable-missions-before-sync-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        const full = await Mission.find({ _id: { $in: plan.toHide.map((m) => m._id) } }).lean();
        fs.writeFileSync(file, JSON.stringify({ missions: full }, null, 2));
        console.log(`Backed up ${full.length} missions to ${file}`);
        // Only a level that is still published and still decision-making is changed.
        const result = await Mission.updateMany(
          { _id: { $in: plan.toHide.map((m) => m._id) }, gameType: 'decision-making', isPublished: { $ne: false } },
          { $set: { isPublished: false } },
        );
        console.log(`Unpublished ${result.modifiedCount} missions.`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
