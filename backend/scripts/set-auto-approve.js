/**
 * Turns on "Approve students automatically" for the sections of the current
 * batch (or the sections named with --sections). It never touches students:
 * older pending requests stay pending for the instructor.
 *
 *   node scripts/set-auto-approve.js                                   dry run, current batch
 *   node scripts/set-auto-approve.js --sections "BSA 1-A,BSA 1-B"      dry run, only these
 *   node scripts/set-auto-approve.js --apply                           backs up, then writes
 *   node scripts/set-auto-approve.js --restore <backup>                dry run of putting a backup back
 *   node scripts/set-auto-approve.js --restore <backup> --apply
 *
 * Safe to run again: a second run says "nothing to change". The backup goes to
 * backups/auto-approve-before-<timestamp>.json (git-ignored). Only runs against
 * host cluster0.yr9hbuy.mongodb.net, database agricore_db, or a local database.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Section } from '../models/index.js';
import { sectionYearFilter } from '../utils/terms.js';
import { logActivity } from '../utils/contentHistory.js';

const FIELDS = '_id sectionName termId autoApproveStudents autoApproveUpdatedAt autoApproveUpdatedBy';

/** The sections to turn on: [{ _id, sectionName, ... }] that are not on yet, plus those already on. */
export async function planAutoApprove({ names = null } = {}) {
  const sections = await Section.find(await sectionYearFilter()).select(FIELDS).sort({ sectionName: 1 }).lean();
  const wanted = names ? sections.filter((s) => names.some((n) => n.toLowerCase() === s.sectionName.toLowerCase())) : sections;
  const missing = names ? names.filter((n) => !sections.some((s) => s.sectionName.toLowerCase() === n.toLowerCase())) : [];
  return { changes: wanted.filter((s) => s.autoApproveStudents !== true), alreadyOn: wanted.filter((s) => s.autoApproveStudents === true), missing };
}

/** What a backup holds: each section's values before the change. */
export const backupOf = (plan, at = new Date()) => ({ kind: 'auto-approve', at: at.toISOString(), sections: plan.changes.map((s) => ({ _id: String(s._id), sectionName: s.sectionName, autoApproveStudents: s.autoApproveStudents ?? false, autoApproveUpdatedAt: s.autoApproveUpdatedAt ?? null, autoApproveUpdatedBy: s.autoApproveUpdatedBy ? String(s.autoApproveUpdatedBy) : null })) });

/** Writes the plan; returns the backup object. */
export async function applyAutoApprove(plan, { at = new Date() } = {}) {
  const backup = backupOf(plan, at);
  for (const s of plan.changes) {
    const result = await Section.updateOne({ _id: s._id, autoApproveStudents: { $ne: true } }, { $set: { autoApproveStudents: true, autoApproveUpdatedAt: at, autoApproveUpdatedBy: null } });
    if (result.modifiedCount === 1) {
      await logActivity({ entityType: 'section', entityId: s._id, entityTitle: s.sectionName, action: 'auto-approve-on', summary: `Turned on "Approve students automatically" for ${s.sectionName} (set-auto-approve script).`, changedFields: ['autoApproveStudents'] });
    }
  }
  return backup;
}

/** Puts the backed up values back. */
export async function restoreAutoApprove(backup) {
  if (backup?.kind !== 'auto-approve') throw new Error('This is not a set-auto-approve backup.');
  for (const s of backup.sections) {
    await Section.updateOne({ _id: s._id }, { $set: { autoApproveStudents: s.autoApproveStudents === true, autoApproveUpdatedAt: s.autoApproveUpdatedAt ? new Date(s.autoApproveUpdatedAt) : null, autoApproveUpdatedBy: s.autoApproveUpdatedBy } });
  }
  return backup.sections.length;
}

async function main() {
  const arg = (name) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > -1 ? process.argv[at + 1] : undefined;
  };
  const apply = process.argv.includes('--apply');
  const restoreFile = arg('restore');
  const names = arg('sections') ? arg('sections').split(',').map((n) => n.trim()).filter(Boolean) : null;
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set.');
  const host = new URL(process.env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  const db = mongoose.connection.name;
  const local = ['localhost', '127.0.0.1'].includes(host);
  console.log(`Database: host ${local ? 'local' : host}, "${db}"`);
  try {
    if (!local && (host !== 'cluster0.yr9hbuy.mongodb.net' || db !== 'agricore_db')) {
      throw new Error('Stopped: this is not the expected live database (cluster0.yr9hbuy.mongodb.net, agricore_db).');
    }
    if (restoreFile) {
      const backup = JSON.parse(fs.readFileSync(path.resolve(restoreFile), 'utf8'));
      console.log(`The backup has ${backup.sections?.length ?? 0} section(s) to put back: ${(backup.sections ?? []).map((s) => s.sectionName).join(', ')}`);
      if (!apply) console.log('Dry run: nothing was changed. Add --apply to restore.');
      else console.log(`Restored ${await restoreAutoApprove(backup)} section(s).`);
      return;
    }
    const plan = await planAutoApprove({ names });
    if (plan.missing.length) console.log(`Not found in the current batch: ${plan.missing.join(', ')}`);
    if (plan.alreadyOn.length) console.log(`Already on: ${plan.alreadyOn.map((s) => s.sectionName).join(', ')}`);
    if (plan.changes.length === 0) {
      console.log('nothing to change');
      return;
    }
    console.log(`To turn on: ${plan.changes.map((s) => s.sectionName).join(', ')}`);
    if (!apply) {
      console.log('Dry run: nothing was changed. Run with --apply to write it.');
      return;
    }
    const dir = path.resolve('backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(dir, `auto-approve-before-${stamp}.json`);
    // The backup is written before anything changes.
    fs.writeFileSync(file, JSON.stringify(backupOf(plan), null, 2));
    console.log(`Backup: ${path.relative(process.cwd(), file)}`);
    await applyAutoApprove(plan);
    console.log(`Turned on for ${plan.changes.length} section(s). Pending requests were not touched.`);
  } finally {
    await mongoose.disconnect();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
