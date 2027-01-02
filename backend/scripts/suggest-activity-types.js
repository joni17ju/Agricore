/**
 * Suggests the Activity practice type that fits each lesson (the table in
 * docs/improve-2027-01.md) as a DRAFT for an instructor to review and publish.
 * Students keep the published lesson until then. A lesson with an open draft,
 * another title or a changed text is skipped and listed.
 *
 *   node scripts/suggest-activity-types.js                       dry run
 *   node scripts/suggest-activity-types.js --apply               backs up to backups/, then writes
 *   node scripts/suggest-activity-types.js --restore <backup> [--apply]
 *
 * A second run says "Nothing to change."
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { applyActivityTypes, applyRestore, planActivityTypes, planRestore } from './lib/activityTypes.js';
import { databaseAllowed } from './lib/instructorPermissionsPlan.js';

const apply = process.argv.includes('--apply');
const at = process.argv.indexOf('--restore');
const restoreFile = at > -1 ? process.argv[at + 1] : null;

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
try {
  if (!databaseAllowed(process.env.MONGODB_URI, mongoose.connection.name)) {
    console.log('This is not the AgriCore database (or a local one). Stopped; nothing was changed.');
    process.exitCode = 1;
  } else {
    console.log(`Database: "${mongoose.connection.name}"`);
    if (at > -1) {
      const plan = await planRestore(JSON.parse(fs.readFileSync(path.resolve(restoreFile ?? ''), 'utf8')));
      console.log(`Suggested drafts to take out: ${plan.remove.length}. Kept because an instructor worked on them: ${plan.keep.length}.`);
      for (const row of plan.keep) console.log(`- kept: ${row.where}`);
      if (!plan.remove.length) console.log('Nothing to change.');
      else if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
      else console.log(`Took out ${await applyRestore(plan)} draft(s).`);
    } else {
      const plan = await planActivityTypes();
      console.log(`New drafts: ${plan.rows.length}. Already suggested or published: ${plan.done.length}. Skipped: ${plan.skipped.length}.`);
      for (const row of plan.rows) console.log(`- ${row.where}: ${row.type}`);
      for (const row of plan.skipped) console.log(`- skipped: ${row.where}: ${row.reason}`);
      if (!plan.rows.length) console.log('Nothing to change.');
      else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        const dir = path.resolve('backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `suggest-activity-types-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        // No lesson here had a draft, so the lesson ids are all a restore needs.
        fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), created: plan.rows.map(({ lessonId, where }) => ({ lessonId, where, fourAsDraft: null })) }, null, 2));
        console.log(`Backup: ${path.relative(process.cwd(), file)}`);
        console.log(`Made ${await applyActivityTypes(plan)} draft(s). Run again to confirm: it should say "Nothing to change."`);
        console.log(`To undo: node scripts/suggest-activity-types.js --restore ${path.relative(process.cwd(), file)} --apply`);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
