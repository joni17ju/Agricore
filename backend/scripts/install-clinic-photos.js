/**
 * Put the real plant photos into the Module 2 Plant Clinic levels (and the
 * four clients that changed to match the photos), from the content file.
 *
 *   node scripts/install-clinic-photos.js                       dry run (default): shows what would change
 *   node scripts/install-clinic-photos.js --apply               backs up every Module 2 mission, then writes
 *   node scripts/install-clinic-photos.js --restore <backup>    dry run of a restore; add --apply to restore
 *
 * Safety
 * - Only levels that are already Plant Clinic levels are updated: the same
 *   mission _id, lesson, level number, max XP and publish state, so attempts,
 *   scores, XP and progress stay linked. Plant ids stay the same.
 * - If the Plant Clinic is not installed yet (a level would be added or
 *   hidden), it stops: run install-plant-clinic.js instead.
 * - Running it again changes nothing ("Everything is already installed: nothing to change.").
 * - Every level is validated first (the mission editor's rules); any error
 *   stops the script before anything is written.
 * - --apply first writes all Module 2 missions as they are now to
 *   backups/module2-before-clinic-photos-<timestamp>.json (git-ignored).
 * - A play started before the update and finished after it is restarted
 *   with a clear message (never a server error).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { Lesson, Mission, Module } from '../models/index.js';
import { validateScenario } from '../utils/missionValidation.js';
import { applyClinicInstall, planClinicInstall } from './lib/plantClinicInstall.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore', null);
const contentFile = path.resolve(arg('content', 'content/plant-clinic/module-2.json'));

const { levels, lessonNumbers } = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
let bad = false;
levels.forEach((level, i) => {
  for (const e of validateScenario('plant-clinic', level).errors) {
    bad = true;
    console.log(`level ${i + 1} error ${e.path}: ${e.message}`);
  }
});
if (bad) {
  console.log('The content file has errors; nothing was changed.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  const module = await Module.findOne({ moduleNumber: 2 }).lean();
  if (!module) throw new Error('Module 2 not found.');
  const lessons = await Lesson.find({ moduleId: module._id }).lean();
  const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) } }).lean();

  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const byId = new Map(missions.map((m) => [String(m._id), m]));
    for (const m of backup.missions ?? []) {
      const now = byId.get(String(m._id));
      if (!now) {
        console.log(`skip ${m._id}: not a Module 2 mission any more`);
        continue;
      }
      if (JSON.stringify(now.scenarioData) === JSON.stringify(m.scenarioData)) continue;
      if (!apply) {
        console.log(`would restore ${m._id} (level ${m.levelNumber}) "${m.scenarioData?.title}"`);
        continue;
      }
      // Only the level content goes back; ids, XP, publish state and attempts are untouched.
      await Mission.updateOne({ _id: m._id }, { $set: { scenarioData: m.scenarioData } });
      console.log(`restored ${m._id} (level ${m.levelNumber})`);
    }
    console.log(apply ? 'Restore finished.' : 'Dry run: nothing was changed. Add --apply to restore.');
  } else {
    const plan = planClinicInstall({ module, lessons, missions, levels, lessonNumbers });
    const notClinic = plan.rows.filter((r) => r.action === 'add' || (r.action === 'convert' && (r.from.gameType !== 'plant-clinic' || !r.from.published)));
    if (notClinic.length || plan.extra.some((x) => x.action === 'unpublish')) {
      console.log('The Plant Clinic is not installed on every level yet. Run scripts/install-plant-clinic.js first. Nothing was changed.');
      process.exitCode = 1;
    } else {
      for (const row of plan.rows) {
        const n = row.content.plants.filter((p) => p.photos?.plant || p.photos?.leaf || p.photos?.stem).length;
        console.log(`Level ${row.position}: ${row.action === 'already' ? 'already installed' : 'update'} ${row.missionId} "${row.content.title}", ${n} of ${row.content.plants.length} plants with photos, max XP ${row.maxXP} (unchanged)`);
      }
      if (!plan.rows.some((r) => r.action !== 'already')) console.log('Everything is already installed: nothing to change.');
      else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        const dir = path.resolve('backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `module2-before-clinic-photos-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        fs.writeFileSync(file, JSON.stringify({ module, lessons: lessons.map((l) => ({ _id: l._id, title: l.title, lessonNumber: l.lessonNumber })), missions }, null, 2));
        console.log(`Backed up ${missions.length} Module 2 missions to ${file}`);
        for (const d of await applyClinicInstall(Mission, plan)) console.log(`Level ${d.position}: ${d.result} (${d.missionId})`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
