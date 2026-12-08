/**
 * Creates the first term, marked current, so new games and attempts carry a
 * term id. Its name comes from TERM_NAME (backend/.env) or "Current term".
 * Nothing else is changed: old attempts keep no term id (they count as the
 * first term on the records pages).
 *
 *   node scripts/install-terms.js                      dry run
 *   node scripts/install-terms.js --apply              backup, then create the first term
 *   node scripts/install-terms.js --restore <backup>   dry run of removing it
 *   node scripts/install-terms.js --restore <backup> --apply
 *
 * Safe to run again: a second run says "Nothing to change." --restore removes
 * the term only while no snapshot, game or attempt uses it.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { MissionAttempt, MissionSession, Term, TermSnapshot } from '../models/index.js';
import { applyTerms, planTerms } from './lib/termsInstall.js';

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
  await Term.syncIndexes();
  await TermSnapshot.syncIndexes();
  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const id = backup.termId ? new mongoose.Types.ObjectId(backup.termId) : null;
    const term = id ? await Term.findById(id).lean() : null;
    if (!term) console.log('The term from this backup is not there. Nothing to change.');
    else {
      const used = (await TermSnapshot.countDocuments({ termId: id })) + (await MissionSession.countDocuments({ termId: id })) + (await MissionAttempt.countDocuments({ termId: id }));
      if (used) console.log(`The term "${term.name}" is already used by ${used} record(s); it is kept. Nothing was changed.`);
      else if (!apply) console.log(`Would remove the term "${term.name}". Dry run: nothing was changed. Add --apply to restore.`);
      else {
        await Term.deleteOne({ _id: id });
        console.log(`Restored: the term "${term.name}" was removed.`);
      }
    }
  } else {
    const plan = await planTerms();
    if (!plan.needed) {
      console.log(`Terms: ${plan.count}. Current: ${plan.current ? `"${plan.current.name}"` : 'none'}.`);
      console.log('Nothing to change.');
    } else if (!apply) {
      console.log(`No terms yet. Would create the first term "${plan.name}", marked current.`);
      console.log('Dry run: nothing was changed. Run with --apply to write it.');
    } else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `terms-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      // The backup is written first (no terms before), then completed with the new term id for --restore.
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), termsBefore: 0, termId: null }, null, 2));
      const term = await applyTerms(plan);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), termsBefore: 0, termId: term ? String(term._id) : null }, null, 2));
      console.log(`Backup: ${path.relative(process.cwd(), file)}`);
      console.log(`Created the first term "${plan.name}", marked current. Run again to confirm: it should say "Nothing to change."`);
    }
  }
} finally {
  await mongoose.disconnect();
}
