/**
 * Adds the "Watch and learn" cards of backend/content/animations.js to the
 * lessons. Only the card is added: the lesson text and the 4 A's are not
 * changed. Each lesson gets a NEW version with the note "Added animation".
 *
 * Skipped, and reported: lessons that already have a card, lessons with an
 * open 4 A's draft, and lessons whose title does not match.
 *
 * --module N limits the run to one module.
 *
 * Dry run by default. Before --apply, the lessons that will change are saved
 * to backend/backups/<timestamp>-lesson-animations.json.
 *
 *   node --env-file=.env scripts/migrate-lesson-animations.js                              # dry run
 *   node --env-file=.env scripts/migrate-lesson-animations.js --apply                      # for real
 *   node --env-file=.env scripts/migrate-lesson-animations.js --restore backups/<file>.json          # dry run
 *   node --env-file=.env scripts/migrate-lesson-animations.js --restore backups/<file>.json --apply
 *
 * Idempotent: a second run prints "nothing to change".
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Module } from '../models/index.js';
import cards from '../content/animations.js';
import { cleanMediaAssets } from '../utils/lessonMedia.js';
import { lessonSnapshot, recordLessonChange, SYSTEM } from '../utils/contentHistory.js';

export const ADD_NOTE = 'Added animation';
export const REMOVE_NOTE = 'Restored from the backup made before adding the animation';
const BACKUP_DIR = path.resolve(import.meta.dirname, '..', 'backups');
const hasCard = (lesson) => (lesson.mediaAssets ?? []).some((item) => item.placement === 'watch');

/** What would change, without writing anything. */
export async function planAnimations({ module: only = null } = {}) {
  const plan = { changes: [], skipped: [] };
  for (const entry of cards.filter((card) => only === null || card.moduleNumber === only)) {
    const where = `Module ${entry.moduleNumber}, Lesson ${entry.lessonNumber} "${entry.title}"`;
    const module = await Module.findOne({ moduleNumber: entry.moduleNumber }).lean();
    const lesson = module && await Lesson.findOne({ moduleId: module._id, lessonNumber: entry.lessonNumber });
    if (!lesson || lesson.title.trim() !== entry.title) {
      plan.skipped.push({ where, reason: lesson ? `title in the database is "${lesson.title}"` : 'lesson not found' });
    } else if (hasCard(lesson)) {
      plan.skipped.push({ where, reason: 'already has a video card' });
    } else if (lesson.fourAsDraft) {
      plan.skipped.push({ where, reason: 'has an open 4 A\'s draft; publish or discard it first' });
    } else {
      plan.changes.push({ where, lesson, asset: cleanMediaAssets([entry.asset])[0] });
    }
  }
  return plan;
}

async function save(lesson, change, changeType, changeNote) {
  const before = lessonSnapshot(lesson);
  change();
  await lesson.save();
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType, changeNote });
}

export async function applyAnimations(plan, { log = console.log, backupDir = BACKUP_DIR } = {}) {
  if (!plan.changes.length) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-lesson-animations.json`);
  const backup = plan.changes.map(({ lesson, asset }) => ({ lessonId: String(lesson._id), assetId: asset.assetId, lesson: lesson.toObject() }));
  fs.writeFileSync(file, JSON.stringify(backup, null, 2));
  log(`Backup: ${file}`);
  for (const { lesson, asset } of plan.changes) {
    await save(lesson, () => lesson.mediaAssets.push(asset), 'edited', ADD_NOTE);
  }
  return file;
}

/** Takes away the cards the backup says were added, each as a new version. */
export async function restoreAnimations(file, { apply = false, log = console.log } = {}) {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  let count = 0;
  for (const { lessonId, assetId } of saved) {
    const lesson = await Lesson.findById(lessonId);
    if (!lesson || !lesson.mediaAssets.some((item) => item.assetId === assetId)) continue;
    count += 1;
    log(`  remove the card from: ${lesson.title}`);
    if (apply) await save(lesson, () => { lesson.mediaAssets = lesson.mediaAssets.filter((item) => item.assetId !== assetId); }, 'restored', REMOVE_NOTE);
  }
  if (!count) log('Restore: nothing to change.');
  return count;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const at = process.argv.indexOf('--restore');
  if (!process.env.MONGODB_URI) {
    console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
    return;
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  console.log(`Database "${mongoose.connection.name}" on ${mongoose.connection.host}. ${apply ? 'APPLY' : 'Dry run (add --apply to change)'}.`);
  try {
    if (at > -1) {
      await restoreAnimations(path.resolve(process.argv[at + 1] ?? ''), { apply });
      return;
    }
    const moduleAt = process.argv.indexOf('--module');
    const moduleNumber = moduleAt > -1 ? Number(process.argv[moduleAt + 1]) : null;
    if (moduleAt > -1 && !Number.isInteger(moduleNumber)) throw new Error('--module needs a module number.');
    const plan = await planAnimations({ module: moduleNumber });
    for (const change of plan.changes) console.log(`  add: ${change.where}: ${change.asset.animationId ? `animation ${change.asset.animationId}` : change.asset.url}`);
    for (const item of plan.skipped) console.log(`  skip: ${item.where}: ${item.reason}`);
    if (!plan.changes.length) console.log('Nothing to change.');
    if (apply) await applyAnimations(plan);
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
