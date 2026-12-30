/**
 * Makes version 1 ("Default content") of every mission level students can play,
 * from the level as it is now. Students see no difference: a level on version 1
 * still plays its built-in content. The history of the mission editor then
 * starts with this version.
 *
 *   node scripts/seed-mission-content.js                      dry run
 *   node scripts/seed-mission-content.js --apply              backs up to backups/, then writes
 *   node scripts/seed-mission-content.js --restore <backup> [--apply]
 *
 * A second run says "Nothing to change." Only new collections are written.
 * No index is added (the new collections are read by _id).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { databaseAllowed } from './lib/instructorPermissionsPlan.js';
import { applyMissionContentSeed, applyMissionContentUnseed, planMissionContentSeed, planMissionContentUnseed } from './lib/missionContentSeed.js';

const apply = process.argv.includes('--apply');
const at = process.argv.indexOf('--restore');
const restoreFile = at > -1 ? process.argv[at + 1] : null;

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, autoIndex: false });
try {
  if (!databaseAllowed(process.env.MONGODB_URI, mongoose.connection.name)) {
    console.log('This is not the AgriCore database (or a local one). Stopped; nothing was changed.');
    process.exitCode = 1;
  } else {
    console.log(`Database: "${mongoose.connection.name}"`);
    if (restoreFile) {
      const plan = await planMissionContentUnseed(JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8')));
      console.log(`Default versions to take out: ${plan.remove.length}. Kept because the level was edited since: ${plan.keep.length}.`);
      if (!plan.remove.length) console.log('Nothing to change.');
      else if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
      else {
        await applyMissionContentUnseed(plan);
        console.log(`Took out ${plan.remove.length} version(s).`);
      }
    } else {
      const plan = await planMissionContentSeed();
      console.log(`Levels students can play: ${plan.total}. Without a version 1: ${plan.rows.length}.`);
      for (const r of plan.rows) console.log(`- Module ${r.module.moduleNumber}, level ${r.levelNumber}: ${r.title} (${r.mission.maxXP} XP)`);
      if (!plan.rows.length) console.log('Nothing to change.');
      else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        const dir = path.resolve('backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `seed-mission-content-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        const created = plan.rows.map((r) => `${r.mission._id}:v1`);
        fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), created, levels: plan.rows.map((r) => r.mission) }, null, 2));
        console.log(`Backup: ${path.relative(process.cwd(), file)}`);
        await applyMissionContentSeed(plan);
        console.log(`Made ${created.length} version(s). Run again to confirm: it should say "Nothing to change."`);
        console.log(`To undo: node scripts/seed-mission-content.js --restore ${path.relative(process.cwd(), file)} --apply`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
