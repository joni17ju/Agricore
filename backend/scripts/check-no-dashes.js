/**
 * Checks that no long dash is left in text people read (docs/writing-style.md):
 *
 *   npm run check:no-dashes             (from backend/)
 *   npm run check:no-dashes -- --no-db  (source and seed data only)
 *
 * - every string literal, template text and JSX text in frontend/src and
 *   backend (not comments, regular expressions or console output), the seed
 *   and content JSON, index.html and the web manifest;
 * - the course content in the database (modules, lessons, missions,
 *   sections, notifications), unless --no-db is given.
 * Looks for an em dash, an en dash, "word--word" and "word - word". The small
 * allow list (character lists, Commons file names, reference entries in
 * lesson text) is in scripts/lib/dashScan.js. Exit code 1 if anything is found.
 */
import 'dotenv/config';
import { scanProject } from './lib/dashScan.js';
import { COLLECTIONS, planDashFix } from './lib/longDashes.js';

const { hits, errors } = scanProject();
for (const e of errors) console.log(`  CANNOT READ ${e}`);
for (const h of hits) console.log(`  ${h.file}${h.line ? `:${h.line}` : ''}${h.path ? ` (${h.path})` : ''} ${h.kind}: ${h.text.slice(0, 140)}`);
console.log(`Source and seed data: ${hits.length} long dash(es).`);

let inDb = 0;
if (!process.argv.includes('--no-db')) {
  const { default: mongoose } = await import('mongoose');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 60000 });
  try {
    for (const name of COLLECTIONS) {
      for (const row of planDashFix(name, await mongoose.connection.db.collection(name).find().toArray())) {
        for (const c of row.changes) console.log(`  database ${name} "${row.label}" ${c.path}: can be fixed with scripts/fix-long-dashes.js`);
        for (const u of row.unresolved) console.log(`  database ${name} "${row.label}" ${u.path}: ${u.text.trim().slice(0, 140)}`);
        inDb += row.changes.length + row.unresolved.length;
      }
    }
  } finally {
    await mongoose.disconnect();
  }
  console.log(`Database: ${inDb} field(s) with a long dash.`);
} else console.log('Database not checked (--no-db).');

const total = hits.length + inDb + errors.length;
console.log(total ? `\n${total} problem(s). Use a comma, a full stop or a colon instead (docs/writing-style.md).` : '\nNo long dashes in user-visible text.');
process.exit(total ? 1 : 0);
