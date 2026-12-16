/**
 * Converts the course lessons into the 4 A's card format (Activity,
 * Analysis, Abstraction, Application) from backend/content/four-as/module-N.js.
 *
 * For every lesson matched by module number, lesson number and title:
 *   - Abstraction is the lesson's current text, word for word (no fact or
 *     figure is lost; contentBody and mediaAssets are not changed);
 *   - a question card is kept only when its evidence quote is in the lesson
 *     text and its source anchor is a heading or figure of the lesson;
 *   - "Play the mission" points at this lesson's first published level;
 *   - the change is saved as a NEW version with the note "Reformatted to 4 A's"
 *     (version 1, the original, stays untouched).
 * Skipped, and reported: lessons already in the card format ("nothing to
 * change"), lessons an instructor already wrote in the 4 A's format, lessons
 * with an open 4 A's draft, and lessons whose title does not match.
 *
 * Dry run by default. Before --apply, the lessons that will change are saved
 * to backend/backups/<timestamp>-lessons-4as.json.
 *
 *   node --env-file=.env scripts/migrate-lessons-4as.js                      # dry run, all modules
 *   node --env-file=.env scripts/migrate-lessons-4as.js --module 1           # dry run, Module 1
 *   node --env-file=.env scripts/migrate-lessons-4as.js --module 1 --apply   # for real
 *   node --env-file=.env scripts/migrate-lessons-4as.js --restore backups/<file>.json
 *
 * Idempotent: a second run prints "nothing to change".
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Mission, Module } from '../models/index.js';
import { cleanFourAs } from '../utils/fourAs.js';
import { lessonSnapshot, recordLessonChange, SYSTEM } from '../utils/contentHistory.js';
import { buildFourAs, EDIT_NOTE } from '../content/four-as/helpers.js';

const CONTENT_DIR = path.resolve(import.meta.dirname, '..', 'content', 'four-as');
const BACKUP_DIR = path.resolve(import.meta.dirname, '..', 'backups');
export const RESTORE_NOTE = "Restored from the backup made before the 4 A's reformat";

export async function loadContent(moduleNumbers = null) {
  const files = fs.readdirSync(CONTENT_DIR).filter((name) => /^module-\d+\.js$/.test(name)).sort();
  const modules = [];
  for (const file of files) {
    const content = (await import(pathToFileURL(path.join(CONTENT_DIR, file)).href)).default;
    if (!moduleNumbers || moduleNumbers.includes(content.moduleNumber)) modules.push(content);
  }
  return modules;
}

const isCardFormat = (lesson) => lesson.contentFormat === 'four-a' && Array.isArray(lesson.fourAs?.activity?.questions);

/** What would change, without writing anything. */
export async function planMigration({ moduleNumbers = null } = {}) {
  const plan = { changes: [], skipped: [], dropped: [], levelNotes: [] };
  for (const content of await loadContent(moduleNumbers)) {
    const module = await Module.findOne({ moduleNumber: content.moduleNumber }).lean();
    if (!module) {
      plan.skipped.push({ module: content.moduleNumber, reason: 'module not found' });
      continue;
    }
    for (const entry of content.lessons) {
      const where = `Module ${content.moduleNumber}, Lesson ${entry.lessonNumber} "${entry.title}"`;
      const lesson = await Lesson.findOne({ moduleId: module._id, lessonNumber: entry.lessonNumber });
      if (!lesson || lesson.title.trim() !== entry.title) {
        plan.skipped.push({ where, reason: lesson ? `title in the database is "${lesson.title}"` : 'lesson not found' });
        continue;
      }
      if (isCardFormat(lesson)) {
        plan.skipped.push({ where, reason: 'already in the 4 A\'s card format', done: true });
        continue;
      }
      if (lesson.contentFormat === 'four-a') {
        plan.skipped.push({ where, reason: 'an instructor already wrote this lesson in the 4 A\'s format; left as it is' });
        continue;
      }
      if (lesson.fourAsDraft) {
        plan.skipped.push({ where, reason: 'has an open 4 A\'s draft; publish or discard it first' });
        continue;
      }
      // Topic mapping: the lesson's own first published level.
      const levels = await Mission.find({ lessonId: lesson._id, isPublished: { $ne: false } }).select('levelNumber').sort({ levelNumber: 1 }).lean();
      const levelNumber = levels[0]?.levelNumber ?? null;
      if (entry.missionLevelNumber && entry.missionLevelNumber !== levelNumber) {
        plan.levelNotes.push({ where, expected: entry.missionLevelNumber, used: levelNumber });
      }
      const { fourAs, dropped } = buildFourAs(lesson.contentBody, { ...entry, missionLevelNumber: levelNumber }, lesson.mediaAssets ?? []);
      plan.dropped.push(...dropped.map((item) => ({ where, ...item })));
      const empty = ['activity', 'analysis', 'application'].filter((key) => !fourAs[key].questions.length);
      if (empty.length) {
        plan.skipped.push({ where, reason: `no supported questions left for: ${empty.join(', ')}` });
        continue;
      }
      plan.changes.push({ where, lesson, fourAs: cleanFourAs(fourAs) });
    }
  }
  return plan;
}

export async function applyMigration(plan, { log = console.log } = {}) {
  if (!plan.changes.length) return null;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `${new Date().toISOString().replace(/[:.]/g, '-')}-lessons-4as.json`);
  fs.writeFileSync(file, JSON.stringify(plan.changes.map(({ lesson }) => lesson.toObject()), null, 2));
  log(`Backup: ${file}`);
  for (const { lesson, fourAs } of plan.changes) {
    const before = lessonSnapshot(lesson);
    lesson.contentFormat = 'four-a';
    lesson.fourAs = fourAs;
    await lesson.save();
    await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType: 'edited', changeNote: EDIT_NOTE });
  }
  return file;
}

/** Puts the backed-up lessons back (format and 4 A's only), each as a new version. */
export async function restoreBackup(file, { apply = false, log = console.log } = {}) {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  let count = 0;
  for (const item of saved) {
    const lesson = await Lesson.findById(item._id);
    if (!lesson || !isCardFormat(lesson)) continue;
    count += 1;
    log(`  restore: ${lesson.title}`);
    if (!apply) continue;
    const before = lessonSnapshot(lesson);
    lesson.contentFormat = item.contentFormat ?? 'legacy';
    lesson.fourAs = item.fourAs ?? undefined;
    await lesson.save();
    await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType: 'restored', changeNote: RESTORE_NOTE });
  }
  if (!count) log('Restore: nothing to change.');
  return count;
}

export function printPlan(plan, log = console.log) {
  for (const change of plan.changes) {
    const counts = ['activity', 'analysis', 'application'].map((key) => `${key} ${change.fourAs[key].questions.length}`).join(', ');
    log(`  convert: ${change.where} (${counts}; level ${change.fourAs.application.missionLevelNumber ?? 'none'})`);
  }
  for (const item of plan.skipped) log(`  skip: ${item.where ?? `Module ${item.module}`}: ${item.reason}`);
  for (const item of plan.dropped) log(`  dropped card: ${item.where} ${item.stage} ${item.id}: ${item.reasons.join('; ')}`);
  for (const item of plan.levelNotes) log(`  level note: ${item.where}: content file says level ${item.expected}, database has ${item.used ?? 'none'}`);
  if (!plan.changes.length) log('Nothing to change.');
}

async function main() {
  const arg = (name) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > -1 ? process.argv[at + 1] : undefined;
  };
  const apply = process.argv.includes('--apply');
  if (!process.env.MONGODB_URI) {
    console.log('MONGODB_URI is not set (backend/.env); nothing was changed.');
    return;
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  console.log(`Database "${mongoose.connection.name}". ${apply ? 'APPLY' : 'Dry run (add --apply to change)'}.`);
  try {
    if (arg('restore')) {
      await restoreBackup(path.resolve(arg('restore')), { apply });
      return;
    }
    const moduleNumbers = arg('module') ? [Number(arg('module'))] : null;
    const plan = await planMigration({ moduleNumbers });
    printPlan(plan);
    if (apply) await applyMigration(plan);
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
