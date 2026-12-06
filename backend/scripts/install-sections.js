/**
 * Makes the BSA sections and gives every section without a section password
 * the school's temporary password, so students can start joining.
 *
 *   node scripts/install-sections.js                         dry run (default): shows what would change
 *   node scripts/install-sections.js --apply                 backs up every section, then writes
 *   node scripts/install-sections.js --restore <backup>      shows what a restore would do
 *   node scripts/install-sections.js --restore <backup> --apply
 *
 * What it does (see scripts/lib/sectionsInstall.js):
 * - makes BSA 1-A, BSA 1-B and BSA 1-C when no section has that name (case is
 *   ignored); a new section has no instructor, so an instructor can claim it;
 * - sets the temporary password on every section that has no password or the
 *   temporary one, marked joinPasswordIsTemporary (the instructor dashboard then
 *   asks the instructor to change it). It skips the 6 character minimum on
 *   purpose;
 * - never overwrites a password an instructor chose, and lists those sections;
 * - running it again changes nothing ("Nothing to change.").
 * Before writing, --apply saves every section (with its password hash) to
 * backups/sections-before-install-<time>.json (git-ignored). The password is
 * never printed.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { Section, User } from '../models/index.js';
import { applySections, planIsEmpty, planSections, restoreSections } from './lib/sectionsInstall.js';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  console.log(`Mode: ${restoreFile ? 'restore' : 'install'}${apply ? '' : ' (dry run, add --apply to write)'}`);
  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    for (const line of await restoreSections({ Section, User }, backup, { apply })) console.log(line);
    if (!apply) console.log('Dry run: nothing was changed.');
  } else {
    const plan = await planSections(Section);
    for (const name of plan.create) console.log(`${apply ? 'Make' : 'Would make'} section ${name} (no instructor yet, temporary password)`);
    for (const row of plan.temporary) console.log(`${apply ? 'Set' : 'Would set'} the temporary password on ${row.sectionName} (${row.reason})`);
    for (const row of plan.already) console.log(`Already has the temporary password: ${row.sectionName}`);
    for (const row of plan.kept) console.log(`Kept (the instructor chose its password): ${row.sectionName}`);
    if (planIsEmpty(plan)) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.resolve('backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `sections-before-install-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      const backup = { savedAt: new Date().toISOString(), sections: plan.sections, created: [] };
      fs.writeFileSync(file, JSON.stringify(backup, null, 2));
      console.log(`Backed up ${plan.sections.length} sections to backups/${path.basename(file)}`);
      backup.created = await applySections(Section, plan);
      fs.writeFileSync(file, JSON.stringify(backup, null, 2));
      console.log(`Done: ${plan.create.length} made, ${plan.temporary.length} given the temporary password. Restore with --restore backups/${path.basename(file)} --apply`);
    }
  }
} finally {
  await mongoose.disconnect();
}
