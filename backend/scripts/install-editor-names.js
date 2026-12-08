/**
 * Fills in who created and who last edited every existing lesson and module
 * (createdBy, createdByName, updatedBy, updatedByName), from the version
 * history: "created by" from version 1 (shown as "System" where the original
 * was added by the history install), "last edited by" from the latest
 * version. Content, versions and timestamps are not changed.
 *
 *   node scripts/install-editor-names.js                      dry run
 *   node scripts/install-editor-names.js --apply              backup, then write
 *   node scripts/install-editor-names.js --restore <backup>   dry run of putting the fields back
 *   node scripts/install-editor-names.js --restore <backup> --apply
 *
 * Safe to run again: a second run says "Nothing to change." The backup in
 * backups/ (git-ignored) holds the four fields of every item it changes.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { applyEditorNames, planEditorNames, restoreEditorNames } from './lib/editorNamesInstall.js';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 ? process.argv[at + 1] : undefined;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');

if (!process.env.MONGODB_URI) {
  console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
console.log(`Database: ${/mongodb\.net$/.test(host) ? 'MongoDB Atlas cluster' : 'not Atlas (local or other)'}, "${mongoose.connection.name}"`);

try {
  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    console.log(`Would put back the editor fields of ${(backup.changes ?? []).length} item(s).`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else console.log(`Restored ${await restoreEditorNames(backup, mongoose)} item(s).`);
  } else {
    const plan = await planEditorNames();
    const lessons = plan.changes.filter((c) => c.kind === 'lesson').length;
    console.log(`Lessons and modules: ${plan.total}. Need names: ${plan.changes.length - lessons} modules, ${lessons} lessons.`);
    if (!plan.changes.length) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `editor-names-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), changes: plan.changes }, null, 2));
      console.log(`Backup: ${path.relative(process.cwd(), file)}`);
      console.log(`Filled in ${await applyEditorNames(plan, mongoose)} item(s). Run again to confirm: it should say "Nothing to change."`);
    }
  }
} finally {
  await mongoose.disconnect();
}
