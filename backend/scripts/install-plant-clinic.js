/**
 * Set the Module 2 main-game levels to the Plant Clinic (5 levels, one per lesson topic), from a content file.
 *
 *   node scripts/install-plant-clinic.js                       dry run (default): shows what would change
 *   node scripts/install-plant-clinic.js --apply               backs up every Module 2 mission, then writes
 *   node scripts/install-plant-clinic.js --restore <backup>    puts back gameType and scenarioData from a backup
 *
 * Options: --module 2  --content content/plant-clinic/module-2.json
 *
 * Safety
 * - Level n of the content goes on the main-game level of its lesson
 *   (lessonNumbers in the content file; see scripts/lib/plantClinicInstall.js).
 *   Each mission keeps its _id, lesson, level number and max XP, so attempts,
 *   progress and XP stay linked. Main-game levels left over are set
 *   unpublished (hidden from students, not counted), never deleted.
 * - Running it again changes nothing (levels already installed are skipped).
 * - Every level is validated with the same rules as the mission editor; any
 *   error stops the script before anything is written.
 * - --apply first writes all of the module's missions as they are now to
 *   backups/module2-before-plant-clinic-<timestamp>.json (git-ignored).
 * - Other modules are never read for writing; nothing is ever deleted.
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
const moduleNumber = Number(arg('module', 2));
const contentFile = path.resolve(arg('content', 'content/plant-clinic/module-2.json'));

const { levels, lessonNumbers } = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
let bad = false;
levels.forEach((level, i) => {
  const { errors } = validateScenario('plant-clinic', level);
  for (const e of errors) {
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
  const module = await Module.findOne({ moduleNumber }).lean();
  if (!module) throw new Error(`Module ${moduleNumber} not found.`);
  const lessons = await Lesson.find({ moduleId: module._id }).lean();
  const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) } }).lean();

  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const ids = new Set(missions.map((m) => String(m._id)));
    for (const m of backup.missions ?? []) {
      if (!ids.has(String(m._id))) {
        console.log(`skip ${m._id}: not a Module ${moduleNumber} mission any more`);
        continue;
      }
      if (!apply) {
        console.log(`would restore ${m._id} (level ${m.levelNumber}) to ${m.gameType ?? 'the module game'} "${m.scenarioData?.title}"`);
        continue;
      }
      await Mission.updateOne({ _id: m._id }, { $set: { gameType: m.gameType ?? null, scenarioData: m.scenarioData, isPublished: m.isPublished !== false, maxXP: m.maxXP } });
      console.log(`restored ${m._id} (level ${m.levelNumber})`);
    }
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
  } else {
    const plan = planClinicInstall({ module, lessons, missions, levels, lessonNumbers });
    for (const row of plan.rows) {
      const where = row.action === 'add' ? `new mission on lesson ${row.lessonNumber}, stored level ${row.levelNumber}` : `${row.missionId} (lesson ${row.lessonNumber}, stored level ${row.levelNumber}, ${row.from.gameType} "${row.from.title}")`;
      console.log(`Level ${row.position}: ${row.action} ${where} → "${row.content.title}", ${row.content.plants.length} plants, ${row.content.requests.length} requests, max XP ${row.maxXP}`);
    }
    for (const x of plan.extra) console.log(`${x.action === 'unpublish' ? 'Will unpublish (hidden, data kept)' : 'Already hidden'}: ${x.missionId} stored level ${x.levelNumber} "${x.title}"`);
    const others = missions.filter((m) => !plan.rows.some((r) => String(r.missionId) === String(m._id)) && !plan.extra.some((x) => String(x.missionId) === String(m._id)));
    for (const m of others) console.log(`Not touched (review level): ${m._id} level ${m.levelNumber} ${m.gameType ?? module.gameType} "${m.scenarioData?.title}"`);
    if (!plan.rows.some((r) => r.action !== 'already') && !plan.extra.some((x) => x.action === 'unpublish')) console.log('Everything is already installed.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `module2-before-plant-clinic-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ module, lessons: lessons.map((l) => ({ _id: l._id, title: l.title, lessonNumber: l.lessonNumber })), missions }, null, 2));
      console.log(`Backed up ${missions.length} Module ${moduleNumber} missions to ${file}`);
      for (const d of await applyClinicInstall(Mission, plan)) console.log(`${d.position == null ? 'Extra level' : `Level ${d.position}`}: ${d.result} (${d.missionId})`);
    }
  }
} finally {
  await mongoose.disconnect();
}
