/**
 * Removes the drawn animation cards (mediaAssets items with an animationId)
 * from the lessons. Video cards and all lesson text stay. Each lesson gets a
 * NEW version with the note "Removed drawn animation"; older versions stay.
 *
 * Dry run by default. Before --apply, the lessons that will change are saved
 * to backend/backups/<timestamp>-remove-drawn-animations.json.
 *
 *   node --env-file=.env scripts/remove-drawn-animations.js                    # dry run
 *   node --env-file=.env scripts/remove-drawn-animations.js --apply            # for real
 *   node --env-file=.env scripts/remove-drawn-animations.js --restore backups/<file>.json [--apply]
 *
 * Idempotent: a second run prints "nothing to change".
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Lesson } from '../models/index.js';
import { lessonSnapshot, recordLessonChange, SYSTEM } from '../utils/contentHistory.js';

export const REMOVE_NOTE = 'Removed drawn animation';
export const RESTORE_NOTE = 'Restored from the backup made before removing the drawn animation';
const BACKUP_DIR = path.resolve(import.meta.dirname, '..', 'backups');
const isDrawn = (item) => Boolean(item?.animationId);
const plain = (item) => (typeof item?.toObject === 'function' ? item.toObject() : item);

export async function planRemoval() {
  const lessons = await Lesson.find({ mediaAssets: { $elemMatch: { animationId: { $type: 'string', $ne: '' } } } }).sort({ moduleId: 1, lessonNumber: 1 });
  return lessons.map((lesson) => ({ lesson, removed: lesson.mediaAssets.filter(isDrawn).map(plain) }));
}

async function save(lesson, change, changeType, changeNote) {
  const before = lessonSnapshot(lesson);
  change();
  await lesson.save();
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType, changeNote });
}

export async function applyRemoval(plan, { log = console.log, backupDir = BACKUP_DIR } = {}) {
  if (!plan.length) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-remove-drawn-animations.json`);
  fs.writeFileSync(file, JSON.stringify(plan.map(({ lesson, removed }) => ({ lessonId: String(lesson._id), removed, lesson: lesson.toObject() })), null, 2));
  log(`Backup: ${file}`);
  for (const { lesson } of plan) await save(lesson, () => { lesson.mediaAssets = lesson.mediaAssets.filter((item) => !isDrawn(item)); }, 'edited', REMOVE_NOTE);
  return file;
}

/** Puts the removed cards back (only those still missing), each as a new version. */
export async function restoreRemoval(file, { apply = false, log = console.log } = {}) {
  let count = 0;
  for (const { lessonId, removed } of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    const lesson = await Lesson.findById(lessonId);
    const missing = removed.filter((item) => lesson && !lesson.mediaAssets.some((m) => m.assetId === item.assetId));
    if (!missing.length) continue;
    count += 1;
    log(`  put back: ${lesson.title}`);
    if (apply) await save(lesson, () => { lesson.mediaAssets.push(...missing); }, 'restored', RESTORE_NOTE);
  }
  if (!count) log('Restore: nothing to change.');
  return count;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const at = process.argv.indexOf('--restore');
  if (!process.env.MONGODB_URI) return console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  console.log(`Database "${mongoose.connection.name}" on ${mongoose.connection.host}. ${apply ? 'APPLY' : 'Dry run (add --apply to change)'}.`);
  try {
    if (at > -1) return void await restoreRemoval(path.resolve(process.argv[at + 1] ?? ''), { apply });
    const plan = await planRemoval();
    for (const { lesson, removed } of plan) console.log(`  remove: ${lesson.title}: ${removed.map((m) => m.animationId).join(', ')}`);
    if (!plan.length) console.log('Nothing to change.');
    if (apply) await applyRemoval(plan);
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exit(1); });
}
