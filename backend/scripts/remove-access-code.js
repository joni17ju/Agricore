/**
 * Removes the old instructor access code from the database and makes sure the
 * "approve instructor accounts" setting exists (ON).
 *
 *   node scripts/remove-access-code.js                          dry run
 *   node scripts/remove-access-code.js --apply                  does it (backup first)
 *   node scripts/remove-access-code.js --restore <backup.json> --apply
 *
 * - Only the stored code record is removed, and requireInstructorApproval is set to true
 *   when it is missing. No account, password, section or other setting is touched.
 * - A second run prints "Nothing to change."
 * - The backup (backend/backups/, never committed) holds the old code record (its hash) and the old settings row.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { BACKUP_DIR, describeDatabase } from './lib/rolesMigration.js';

const apply = process.argv.includes('--apply');
const restoreIndex = process.argv.indexOf('--restore');
const CODE_COLLECTION = 'instructorAccessCode';

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Nothing was changed.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const { host, name } = describeDatabase(process.env.MONGODB_URI, mongoose.connection.name);
console.log(`Database: ${host} / ${name}`);
console.log(apply ? 'Mode: APPLY' : 'Mode: dry run (add --apply to write)');
const db = mongoose.connection.db;
const settings = db.collection('systemSettings');
const codes = db.collection(CODE_COLLECTION);

try {
  if (restoreIndex >= 0) {
    const file = process.argv[restoreIndex + 1];
    if (!file) throw new Error('Usage: node scripts/remove-access-code.js --restore <backup.json> --apply');
    const backup = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
    console.log(`Restore plan: ${backup.codeRecord ? 'the old code record comes back' : 'no code record to bring back'}; the settings row goes back as it was.`);
    if (!apply) {
      console.log('Dry run: nothing was changed. Add --apply to restore.');
    } else {
      const revive = (doc) => JSON.parse(JSON.stringify(doc), (key, value) => (typeof value === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value) ? new Date(value) : value));
      if (backup.codeRecord) {
        const record = revive(backup.codeRecord);
        if (record.createdBy && /^[a-f\d]{24}$/i.test(String(record.createdBy))) record.createdBy = new mongoose.Types.ObjectId(record.createdBy);
        await codes.replaceOne({ _id: record._id }, record, { upsert: true });
      }
      if (backup.settingsBefore) await settings.replaceOne({ _id: 'system' }, revive(backup.settingsBefore), { upsert: true });
      else await settings.updateOne({ _id: 'system' }, { $unset: { requireInstructorApproval: '' } });
      console.log('Restored.');
    }
  } else {
    const codeRecord = await codes.findOne({});
    const row = await settings.findOne({ _id: 'system' });
    const needSetting = !row || row.requireInstructorApproval === undefined;
    console.log(`Stored access code record: ${codeRecord ? 'yes (it will be removed)' : 'none'}. Approval setting: ${needSetting ? 'missing (will be set to ON)' : `already ${row.requireInstructorApproval ? 'ON' : 'OFF'}`}.`);
    if (!codeRecord && !needSetting) {
      console.log('Nothing to change.');
    } else if (!apply) {
      console.log('Dry run: nothing was changed. Add --apply to write.');
    } else {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      const file = path.join(BACKUP_DIR, `remove-access-code-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(file, JSON.stringify({ createdAt: new Date().toISOString(), codeRecord, settingsBefore: row }, null, 2));
      console.log(`Backup written: ${path.basename(file)}`);
      if (codeRecord) await codes.deleteMany({});
      if (needSetting) await settings.updateOne({ _id: 'system' }, { $set: { requireInstructorApproval: true } }, { upsert: true });
      console.log('Done.');
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
