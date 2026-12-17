/**
 * Turns off "Require a section password" for the sections of the current
 * batch (or the sections named with --sections), so students can join without
 * it for now. It never changes or deletes a password hash: turning the switch
 * on again (or --restore) brings the same password back.
 *
 *   node scripts/set-require-password.js                                   dry run, current batch
 *   node scripts/set-require-password.js --sections "BSA 1-A,BSA 1-B"      dry run, only these
 *   node scripts/set-require-password.js --apply                           backs up, then writes
 *   node scripts/set-require-password.js --restore <backup>                dry run of putting a backup back
 *   node scripts/set-require-password.js --restore <backup> --apply
 *
 * Safe to run again: a second run says "nothing to change". The backup goes to
 * backups/require-password-before-<timestamp>.json (git-ignored). Only runs against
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

const FIELDS = '_id sectionName termId requireSectionPassword requirePasswordUpdatedAt requirePasswordUpdatedBy';

/** The sections to turn off: those that still need the password, plus those already off. */
export async function planRequirePassword({ names = null } = {}) {
  const sections = await Section.find(await sectionYearFilter()).select(FIELDS).sort({ sectionName: 1 }).lean();
  const wanted = names ? sections.filter((s) => names.some((n) => n.toLowerCase() === s.sectionName.toLowerCase())) : sections;
  const missing = names ? names.filter((n) => !sections.some((s) => s.sectionName.toLowerCase() === n.toLowerCase())) : [];
  return { changes: wanted.filter((s) => s.requireSectionPassword !== false), alreadyOn: wanted.filter((s) => s.requireSectionPassword === false), missing };
}

/** What a backup holds: each section's values before the change. */
export const backupOf = (plan, at = new Date()) => ({ kind: 'require-password', at: at.toISOString(), sections: plan.changes.map((s) => ({ _id: String(s._id), sectionName: s.sectionName, requireSectionPassword: s.requireSectionPassword !== false, requirePasswordUpdatedAt: s.requirePasswordUpdatedAt ?? null, requirePasswordUpdatedBy: s.requirePasswordUpdatedBy ? String(s.requirePasswordUpdatedBy) : null })) });

/** Writes the plan; returns the backup object. */
export async function applyRequirePassword(plan, { at = new Date() } = {}) {
  const backup = backupOf(plan, at);
  for (const s of plan.changes) {
    // Only the switch: the password hash and its settings are never written.
    const result = await Section.updateOne({ _id: s._id, requireSectionPassword: { $ne: false } }, { $set: { requireSectionPassword: false, requirePasswordUpdatedAt: at, requirePasswordUpdatedBy: null } });
    if (result.modifiedCount === 1) {
      await logActivity({ entityType: 'section', entityId: s._id, entityTitle: s.sectionName, action: 'require-password-off', summary: `Turned off "Require a section password" for ${s.sectionName} (set-require-password script).`, changedFields: ['requireSectionPassword'] });
    }
  }
  return backup;
}

/** Puts the backed up values back. */
export async function restoreRequirePassword(backup) {
  if (backup?.kind !== 'require-password') throw new Error('This is not a set-require-password backup.');
  for (const s of backup.sections) {
    await Section.updateOne({ _id: s._id }, { $set: { requireSectionPassword: s.requireSectionPassword !== false, requirePasswordUpdatedAt: s.requirePasswordUpdatedAt ? new Date(s.requirePasswordUpdatedAt) : null, requirePasswordUpdatedBy: s.requirePasswordUpdatedBy } });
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
      else console.log(`Restored ${await restoreRequirePassword(backup)} section(s).`);
      return;
    }
    const plan = await planRequirePassword({ names });
    if (plan.missing.length) console.log(`Not found in the current batch: ${plan.missing.join(', ')}`);
    if (plan.alreadyOn.length) console.log(`Already off: ${plan.alreadyOn.map((s) => s.sectionName).join(', ')}`);
    if (plan.changes.length === 0) {
      console.log('nothing to change');
      return;
    }
    console.log(`To turn off: ${plan.changes.map((s) => s.sectionName).join(', ')}`);
    if (!apply) {
      console.log('Dry run: nothing was changed. Run with --apply to write it.');
      return;
    }
    const dir = path.resolve('backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(dir, `require-password-before-${stamp}.json`);
    // The backup is written before anything changes.
    fs.writeFileSync(file, JSON.stringify(backupOf(plan), null, 2));
    console.log(`Backup: ${path.relative(process.cwd(), file)}`);
    await applyRequirePassword(plan);
    console.log(`Turned off for ${plan.changes.length} section(s). Password hashes were not touched.`);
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
