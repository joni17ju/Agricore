/**
 * School years ("batches"). Safe to run again: a second run says "Nothing to change."
 *
 * - The current school year still named "Current term" is renamed from today's
 *   date ("A.Y. 2026-2027"; SCHOOL_YEAR_NAME in backend/.env overrides it).
 * - Sections with no school year get the current one.
 * - Active students with no enrolment date get their account's creation date.
 * - A unique index on the section name alone, if there is one, is dropped, so
 *   the same name can be used again in a new school year.
 * Nothing else is changed: no attempts, scores, XP or progress.
 *
 *   node scripts/install-school-year.js                       dry run
 *   node scripts/install-school-year.js --apply               backup, then write
 *   node scripts/install-school-year.js --restore <backup>    dry run of the undo
 *   node scripts/install-school-year.js --restore <backup> --apply
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { applySchoolYear, hasChanges, planSchoolYear, restoreSchoolYear } from './lib/schoolYearInstall.js';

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

const ids = (list) => list.map((x) => ({ ...x, _id: new mongoose.Types.ObjectId(String(x._id)) }));

try {
  if (restoreFile) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const backup = {
      ...raw,
      termId: raw.termId ? new mongoose.Types.ObjectId(raw.termId) : null,
      sections: ids(raw.sections ?? []),
      students: ids(raw.students ?? []).map((s) => ({ ...s, enrolledAt: new Date(s.enrolledAt) })),
    };
    console.log(`Backup from ${raw.createdAt}: ${backup.rename ? `rename "${backup.rename.from}" to "${backup.rename.to}", ` : ''}${backup.sections.length} section(s), ${backup.students.length} student(s), ${(backup.dropIndexes ?? []).length} index(es).`);
    if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
    else {
      const done = await restoreSchoolYear(backup);
      console.log(`Restored: name ${done.renamed ? 'changed back' : 'unchanged'}, ${done.sections} section(s), ${done.students} student(s), ${done.indexes} index(es).`);
    }
  } else {
    const plan = await planSchoolYear();
    if (!plan.current) {
      console.log('There is no current school year yet. Run scripts/install-terms.js first. Nothing was changed.');
    } else if (!hasChanges(plan)) {
      console.log(`Current school year: "${plan.current.name}".`);
      console.log('Nothing to change.');
    } else {
      console.log(`Current school year: "${plan.current.name}".`);
      if (plan.rename) console.log(`Rename it to "${plan.rename.to}".`);
      console.log(`Sections to put in it: ${plan.sections.length}. Active students to give an enrolment date: ${plan.students.length}.`);
      if (plan.dropIndexes.length) console.log(`Unique section name index(es) to drop: ${plan.dropIndexes.map((ix) => ix.name).join(', ')}.`);
      if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
      else {
        const dir = path.resolve('backups');
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `school-year-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
        fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), termId: String(plan.current._id), rename: plan.rename, sections: plan.sections, students: plan.students, dropIndexes: plan.dropIndexes }, null, 2));
        console.log(`Backup: ${path.relative(process.cwd(), file)}`);
        const done = await applySchoolYear(plan);
        console.log(`Done: ${done.renamed ? `renamed to "${plan.rename.to}"` : 'name unchanged'}, ${done.sections} section(s), ${done.students} student(s)${done.droppedIndexes.length ? `, dropped ${done.droppedIndexes.join(', ')}` : ''}.`);
        console.log('Run again to confirm: it should say "Nothing to change."');
      }
    }
  }
} finally {
  await mongoose.disconnect();
}
