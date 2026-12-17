/**
 * Adds the visual and game cards of backend/content/four-as/visuals.js to the
 * lessons ("Added visuals to Activity and Analysis"). Only Activity and
 * Analysis cards change: each entry replaces one card (in its place) and may
 * remove one whose case the new card now covers, so a step never gets more
 * cards. Abstraction, Application, figures and the lesson text are untouched.
 * Each changed lesson gets a NEW version with that note.
 *
 * Skipped and reported: a card already added (so a second run changes
 * nothing), a card an instructor has edited since (its prompt is not the
 * seed's), a lesson with an open 4 A's draft, and a picture the lesson does not
 * have (with a url and a credit).
 *
 * Dry run by default; --module N limits the run to one module. Before --apply,
 * the lessons that will change are saved to backend/backups/<timestamp>-lesson-visuals.json.
 *
 *   node --env-file=.env scripts/migrate-lesson-visuals.js --module 1             # dry run
 *   node --env-file=.env scripts/migrate-lesson-visuals.js --module 1 --apply
 *   node --env-file=.env scripts/migrate-lesson-visuals.js --restore backups/<file>.json [--apply]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Module } from '../models/index.js';
import visuals from '../content/four-as/visuals.js';
import { cleanQuestions } from '../utils/fourAs.js';
import { lessonSnapshot, recordLessonChange, SYSTEM } from '../utils/contentHistory.js';

export const VISUALS_NOTE = 'Added visuals to Activity and Analysis';
export const RESTORE_NOTE = 'Restored from the backup made before adding visuals';
const BACKUP_DIR = path.resolve(import.meta.dirname, '..', 'backups');
const STAGES = ['activity', 'analysis'];
const plain = (value) => JSON.parse(JSON.stringify(value ?? null));
/** A fingerprint of everything this migration must not touch. */
export const untouchedHash = (lesson) => crypto.createHash('sha1').update(JSON.stringify(plain([lesson.contentBody, lesson.fourAs?.abstraction, lesson.fourAs?.application, lesson.mediaAssets]))).digest('hex');
const picturesOf = (card) => [card.picture?.assetId, ...(card.options ?? []).map((o) => o.assetId), ...['left', 'right', 'cards', 'steps'].flatMap((key) => (card[key] ?? []).map((item) => item.assetId))].filter(Boolean);

/** The new questions of one stage, or null when nothing changes. Pure, for tests. */
export function applyEntries(questions, entries, { seedPrompt, assets }) {
  let list = plain(questions);
  const added = [];
  const skipped = [];
  for (const entry of entries) {
    const { card } = entry;
    if (list.some((item) => item.id === card.id)) continue;
    const at = list.findIndex((item) => item.id === entry.replaces);
    if (at < 0) { skipped.push(`${card.id}: card "${entry.replaces}" is not in the lesson`); continue; }
    if (list[at].prompt !== seedPrompt(entry.replaces)) { skipped.push(`${card.id}: card "${entry.replaces}" was edited, left as it is`); continue; }
    if (entry.removes) {
      const other = list.find((item) => item.id === entry.removes);
      if (!other || other.prompt !== seedPrompt(entry.removes)) { skipped.push(`${card.id}: card "${entry.removes}" is missing or was edited, left as it is`); continue; }
    }
    const missing = picturesOf(card).filter((id) => !assets.some((asset) => asset.assetId === id && asset.url && asset.credit));
    if (missing.length) { skipped.push(`${card.id}: the lesson has no credited picture "${missing.join(', ')}"`); continue; }
    list[at] = plain(card);
    if (entry.removes) list = list.filter((item) => item.id !== entry.removes);
    added.push(`${card.id} (${card.kind}${card.picture ? ' with picture' : ''}, replaces ${entry.replaces}${entry.removes ? `, covers ${entry.removes}` : ''})`);
  }
  return { questions: added.length ? list : null, added, skipped };
}

export async function planLessonVisuals({ module: only = null } = {}) {
  const plan = { changes: [], skipped: [] };
  const modules = new Map((await Module.find().lean()).map((m) => [m.moduleNumber, m]));
  const lessonsOf = [...new Set(visuals.filter((e) => only === null || e.module === only).map((e) => `${e.module}:${e.lesson}`))];
  for (const key of lessonsOf) {
    const [moduleNumber, lessonNumber] = key.split(':').map(Number);
    const where = `Module ${moduleNumber}, Lesson ${lessonNumber}`;
    const module = modules.get(moduleNumber);
    const lesson = module && await Lesson.findOne({ moduleId: module._id, lessonNumber });
    if (!lesson) { plan.skipped.push({ where, reason: 'lesson not found' }); continue; }
    if (lesson.fourAsDraft) { plan.skipped.push({ where, reason: 'has an open 4 A\'s draft; publish or discard it first' }); continue; }
    const seed = (await import(pathToFileURL(path.resolve(import.meta.dirname, '..', 'content', 'four-as', `module-${moduleNumber}.js`)).href)).default.lessons.find((item) => item.lessonNumber === lessonNumber);
    const next = {};
    const added = [];
    for (const stage of STAGES) {
      const entries = visuals.filter((e) => e.module === moduleNumber && e.lesson === lessonNumber && e.stage === stage);
      if (!entries.length) continue;
      const seedPrompt = (id) => seed?.[stage]?.find((card) => card.id === id)?.prompt;
      const result = applyEntries(lesson.fourAs?.[stage]?.questions ?? [], entries, { seedPrompt, assets: lesson.mediaAssets });
      for (const reason of result.skipped) plan.skipped.push({ where: `${where} ${stage}`, reason });
      if (!result.questions) continue;
      if (result.questions.length > (lesson.fourAs[stage].questions ?? []).length) throw new Error(`${where} ${stage}: the card count would grow; stopped.`);
      cleanQuestions(result.questions, stage);
      next[stage] = result.questions;
      added.push(...result.added.map((text) => `${stage} ${text}`));
    }
    if (added.length) plan.changes.push({ where: `${where} "${lesson.title}"`, lesson, next, added });
  }
  return plan;
}

async function save(lesson, change, changeType, changeNote) {
  const before = lessonSnapshot(lesson);
  change();
  await lesson.save();
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType, changeNote });
}

export async function applyLessonVisuals(plan, { log = console.log, backupDir = BACKUP_DIR } = {}) {
  if (!plan.changes.length) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-lesson-visuals.json`);
  fs.writeFileSync(file, JSON.stringify(plan.changes.map(({ lesson }) => ({ lessonId: String(lesson._id), untouched: untouchedHash(lesson), questions: Object.fromEntries(STAGES.map((stage) => [stage, plain(lesson.fourAs?.[stage]?.questions)])) })), null, 2));
  log(`Backup: ${file}`);
  for (const { lesson, next } of plan.changes) {
    await save(lesson, () => {
      for (const [stage, questions] of Object.entries(next)) lesson.set(`fourAs.${stage}.questions`, questions);
    }, 'edited', VISUALS_NOTE);
  }
  return file;
}

export async function restoreLessonVisuals(file, { apply = false, log = console.log } = {}) {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  let count = 0;
  for (const { lessonId, questions } of saved) {
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) continue;
    const same = STAGES.every((stage) => JSON.stringify(plain(lesson.fourAs?.[stage]?.questions)) === JSON.stringify(questions[stage]));
    if (same) continue;
    count += 1;
    log(`  put back the earlier cards in: ${lesson.title}`);
    if (apply) await save(lesson, () => { for (const stage of STAGES) lesson.set(`fourAs.${stage}.questions`, questions[stage]); }, 'restored', RESTORE_NOTE);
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
      await restoreLessonVisuals(path.resolve(process.argv[at + 1] ?? ''), { apply });
      return;
    }
    const moduleAt = process.argv.indexOf('--module');
    const moduleNumber = moduleAt > -1 ? Number(process.argv[moduleAt + 1]) : null;
    if (moduleAt > -1 && !Number.isInteger(moduleNumber)) throw new Error('--module needs a module number.');
    const plan = await planLessonVisuals({ module: moduleNumber });
    for (const change of plan.changes) console.log(`  ${change.where}: ${change.added.join('; ')} (Activity and Analysis only)`);
    for (const item of plan.skipped) console.log(`  skip: ${item.where}: ${item.reason}`);
    if (!plan.changes.length) console.log('Nothing to change.');
    if (apply) await applyLessonVisuals(plan);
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
