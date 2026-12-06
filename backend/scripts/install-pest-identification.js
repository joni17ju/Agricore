/**
 * Set the Module 3 main-game levels to Pest Identification (6 levels), from a content file.
 *
 *   node scripts/install-pest-identification.js                       dry run (default): shows what would change
 *   node scripts/install-pest-identification.js --apply               backs up every Module 3 mission, then writes
 *   node scripts/install-pest-identification.js --restore <backup>    puts back gameType and scenarioData from a backup
 *
 * Options: --module 3  --content content/pest-id/module-3.json
 *
 * Safety
 * - Level n of the content goes on the main-game level of its lesson
 *   (lessonNumbers in the content file; see scripts/lib/pestIdInstall.js (and gameInstall.js)).
 *   Each mission keeps its _id, lesson, level number and max XP, so attempts,
 *   progress and XP stay linked. Main-game levels left over are set
 *   unpublished (hidden from students, not counted), never deleted.
 * - Running it again changes nothing (levels already installed are skipped).
 * - Every level is validated with the same rules as the mission editor; any
 *   error stops the script before anything is written.
 * - --apply first writes all of the module's missions as they are now to
 *   backups/module3-before-pest-identification-<timestamp>.json (git-ignored).
 * - The module card's description is set to MODULE3_DESCRIPTION (a restore
 *   puts the old one back).
 * - Other modules are never read for writing; nothing is ever deleted.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { Lesson, Mission, Module } from '../models/index.js';
import { validateScenario } from '../utils/missionValidation.js';
import { PHOTO_DIR } from './lib/entomologyPhotos.js';
import { applyPestInstall, planPestInstall, prepareLevels } from './lib/pestIdInstall.js';
import { pestRules } from '../utils/pestId.js';

/** The Module 3 card line (also in frontend/src/data/modules.js). */
export const MODULE3_DESCRIPTION = "Find the pest's body parts with the hand lens, use the key to name it, and beat the clock for bonus XP.";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore', null);
const moduleNumber = Number(arg('module', 3));
const contentFile = path.resolve(arg('content', 'content/pest-id/module-3.json'));

const raw = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
const creditsFile = path.join(PHOTO_DIR, 'credits.json');
const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, 'utf8')).photos ?? [] : [];
const { levels, missing } = prepareLevels(raw.levels, { photoDir: PHOTO_DIR, credits });
const { lessonNumbers } = raw;
if (missing.length) console.log(`Photos still missing (installed as labelled illustrations): ${missing.join(', ')}`);
let bad = false;
levels.forEach((level, i) => {
  const { errors } = validateScenario('pest-identification', level);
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
    if (backup.module && (backup.module.description ?? null) !== (module.description ?? null)) {
      if (!apply) console.log(`would restore the module description to ${JSON.stringify(backup.module.description ?? null)}`);
      else {
        await Module.updateOne({ _id: module._id }, { $set: { description: backup.module.description ?? null } });
        console.log('restored the module description');
      }
    }
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
  } else {
    const plan = planPestInstall({ module, lessons, missions, levels, lessonNumbers });
    for (const row of plan.rows) {
      const where = row.action === 'add' ? `new mission on lesson ${row.lessonNumber}, stored level ${row.levelNumber}` : `${row.missionId} (lesson ${row.lessonNumber}, stored level ${row.levelNumber}, ${row.from.gameType} "${row.from.title}")`;
      console.log(`Level ${row.position}: ${row.action} ${where} → "${row.content.title}", ${row.content.specimens.length} specimens, steps: ${pestRules(row.content).steps.join(' → ')}${row.content.species ? ' (with species)' : ''}, max XP ${row.maxXP}`);
    }
    for (const x of plan.extra) console.log(`${x.action === 'unpublish' ? 'Will unpublish (hidden, data kept)' : 'Already hidden'}: ${x.missionId} stored level ${x.levelNumber} "${x.title}"`);
    const others = missions.filter((m) => !plan.rows.some((r) => String(r.missionId) === String(m._id)) && !plan.extra.some((x) => String(x.missionId) === String(m._id)));
    for (const m of others) console.log(`Not touched (review level): ${m._id} level ${m.levelNumber} ${m.gameType ?? module.gameType} "${m.scenarioData?.title}"`);
    const describe = (module.description ?? null) !== MODULE3_DESCRIPTION;
    console.log(describe ? `Module description: will change ${JSON.stringify(module.description ?? null)} to ${JSON.stringify(MODULE3_DESCRIPTION)}` : 'Module description: already up to date.');
    if (!plan.rows.some((r) => r.action !== 'already') && !plan.extra.some((x) => x.action === 'unpublish') && !describe) console.log('Everything is already installed.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `module3-before-pest-identification-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ module, lessons: lessons.map((l) => ({ _id: l._id, title: l.title, lessonNumber: l.lessonNumber })), missions }, null, 2));
      console.log(`Backed up ${missions.length} Module ${moduleNumber} missions to ${file}`);
      for (const d of await applyPestInstall(Mission, plan)) console.log(`${d.position == null ? 'Extra level' : `Level ${d.position}`}: ${d.result} (${d.missionId})`);
      if (describe) {
        await Module.updateOne({ _id: module._id }, { $set: { description: MODULE3_DESCRIPTION } });
        console.log('Module description updated.');
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
