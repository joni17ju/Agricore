/**
 * Helpers for the browser checks that need the app as it is on the live site.
 * They work only on the in-memory database of startApp (check-responsive.js).
 */
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function localUri() {
  const uri = process.env.MONGODB_URI ?? '';
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)/.test(uri)) throw new Error('These helpers only work on the in-memory database.');
  return uri;
}

/** The Module 4 labelling levels and the Module 5 farm, which the seed does not have. */
export async function installLiveMissions() {
  const env = { ...process.env, MONGODB_URI: localUri(), DOTENV_CONFIG_PATH: path.join(os.tmpdir(), 'agricore-no-env') };
  await Promise.all(['install-photo-labelling.js', 'install-ipm-farm-missions.js'].map((file) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [`scripts/${file}`, '--apply'], { cwd: BACKEND, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${file}: ${out.slice(-300)}`))));
  })));
}

/**
 * A copy of a student with the same progress and attempts, so every level is
 * open. A student may start 40 missions in 5 minutes; a check with more pages
 * uses more students.
 */
export async function copyStudent(User, student, n) {
  localUri();
  const { _id, ...rest } = student;
  const copy = await User.create({ ...rest, email: `copy${n}@example.test`, studentNumber: `2026-${8800 + n}`, schoolId: `2026-${8800 + n}` });
  const { db } = mongoose.connection;
  for (const { name } of await db.listCollections().toArray()) {
    const docs = await db.collection(name).find({ studentId: _id }).toArray();
    if (docs.length) await db.collection(name).insertMany(docs.map(({ _id: old, ...doc }) => ({ ...doc, studentId: copy._id })), { ordered: false }).catch(() => {});
  }
  return copy;
}
