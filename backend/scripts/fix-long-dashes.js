/**
 * Remove long dashes from course content stored in the database (modules,
 * lessons, missions, sections, notifications). Rules: scripts/lib/longDashes.js.
 *
 *   node scripts/fix-long-dashes.js                          dry run (default): every change, before and after
 *   node scripts/fix-long-dashes.js --apply                  backs up the changed values, then writes
 *   node scripts/fix-long-dashes.js --restore <backup>       dry run of a restore
 *   node scripts/fix-long-dashes.js --restore <backup> --apply
 *
 * Safety
 * - Only the text fields listed in the plan are written, one field at a time
 *   ($set on its path). Ids, numbers, scores, XP, levels and progress are
 *   never touched; accounts, attempts, sessions and progress are not read.
 * - Lesson HTML is changed in its text nodes only; reference entries stay as cited.
 * - A dash no rule covers is listed as "needs a rule" and left unchanged.
 * - Running it again changes nothing ("Nothing to change.").
 * - --apply first writes every planned value (before and after) to
 *   backups/long-dashes-before-<timestamp>.json (git-ignored).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { COLLECTIONS, planDashFix, planDashRestore } from './lib/longDashes.js';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
};
const apply = process.argv.includes('--apply');
const restoreFile = arg('restore');
if (process.argv.includes('--restore') && !restoreFile) {
  console.log('Give the backup file: --restore backups/long-dashes-before-<timestamp>.json');
  process.exit(1);
}

/** Only the changed lines of a long value, each cut to the text around the change. */
function excerpts(before, after) {
  if (before.length < 240) return [[before, after]];
  const b = before.split('\n');
  const a = after.split('\n');
  if (b.length !== a.length) return [[`${before.slice(0, 200)}…`, `${after.slice(0, 200)}…`]];
  const out = [];
  b.forEach((line, i) => {
    if (line === a[i]) return;
    let s = 0;
    while (s < line.length && line[s] === a[i][s]) s++;
    const from = Math.max(0, s - 70);
    out.push([`…${line.slice(from, s + 80).trim()}…`, `…${a[i].slice(from, s + 80).trim()}…`]);
  });
  return out;
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 60000 });
try {
  const db = mongoose.connection.db;

  if (restoreFile) {
    const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
    const current = [];
    for (const e of backup.changes ?? []) {
      const doc = await db.collection(e.collection).findOne({ _id: new mongoose.Types.ObjectId(String(e._id)) });
      if (doc) current.push({ collection: e.collection, _id: doc._id, doc });
    }
    const rows = planDashRestore(current, backup);
    for (const r of rows.filter((x) => x.action !== 'already')) console.log(`${r.collection} ${r._id} ${r.path}: ${r.action === 'restore' ? 'restore' : r.action === 'gone' ? 'document gone, skipped' : 'changed since the fix, left alone'}`);
    const todo = rows.filter((r) => r.action === 'restore');
    if (!todo.length) console.log('Nothing to restore: every value is as in the backup.');
    else if (!apply) console.log(`Dry run: ${todo.length} value(s) would be restored. Add --apply to restore.`);
    else {
      for (const r of todo) await db.collection(r.collection).updateOne({ _id: new mongoose.Types.ObjectId(String(r._id)) }, { $set: { [r.path]: r.before } });
      console.log(`Restored ${todo.length} value(s).`);
    }
  } else {
    const plan = [];
    for (const name of COLLECTIONS) plan.push(...planDashFix(name, await db.collection(name).find().toArray()));
    let changes = 0;
    let unresolved = 0;
    for (const name of COLLECTIONS) {
      const rows = plan.filter((r) => r.collection === name);
      if (!rows.length) continue;
      console.log(`\n== ${name} ==`);
      for (const r of rows) {
        for (const c of r.changes) {
          console.log(`- ${r.label} · ${c.path}`);
          for (const [b, a] of excerpts(c.before, c.after)) console.log(`    before: ${b}\n    after:  ${a}`);
          changes++;
        }
        for (const u of r.unresolved) {
          console.log(`! ${r.label} · ${u.path}: needs a rule, left unchanged: ${u.text.trim().slice(0, 160)}`);
          unresolved++;
        }
      }
    }
    console.log(`\n${changes} change(s); ${unresolved} dash(es) with no rule.`);
    if (!changes) console.log('Nothing to change.');
    else if (!apply) console.log('Dry run: nothing was changed. Run with --apply to write it.');
    else {
      const dir = path.join(BACKEND, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `long-dashes-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      const saved = plan.filter((r) => r.changes.length).map(({ collection, _id, label, changes: c }) => ({ collection, _id, label, changes: c }));
      fs.writeFileSync(file, JSON.stringify({ changes: saved }, null, 2));
      console.log(`Backed up ${changes} value(s) to ${path.relative(BACKEND, file)}`);
      let written = 0;
      for (const r of saved) {
        const set = Object.fromEntries(r.changes.map((c) => [c.path, c.after]));
        const res = await db.collection(r.collection).updateOne({ _id: r._id }, { $set: set });
        written += res.modifiedCount;
      }
      console.log(`Updated ${written} document(s).`);
    }
  }
} finally {
  await mongoose.disconnect();
}
