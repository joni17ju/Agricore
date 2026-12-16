/**
 * Moves the figures of every 4 A's lesson into its Abstraction: each figure
 * (not a "Watch and learn" card) gets an anchor, the first words of the
 * Abstraction block it illustrates, so the lesson page shows it right after
 * that block instead of in a separate "Figures and photos" section at the end.
 *
 * How a figure is matched: the words of its title and caption against each
 * block of the Abstraction (the best block with at least two shared words);
 * if none matches, the end of the subsection whose heading shares the most
 * words; if still none, the subsections in figure order. Only the anchors
 * change: the lesson text, the figures and the 4 A's stay the same. Each
 * changed lesson gets a NEW version with the note "Moved figures into
 * Abstraction". Old format lessons and lessons with no figures are not touched.
 * Lessons with an open 4 A's draft are skipped and reported.
 *
 * Dry run by default. Before --apply, the lessons that will change are saved
 * to backend/backups/<timestamp>-figure-anchors.json.
 *
 *   node --env-file=.env scripts/migrate-figure-anchors.js                                   # dry run
 *   node --env-file=.env scripts/migrate-figure-anchors.js --apply                           # for real
 *   node --env-file=.env scripts/migrate-figure-anchors.js --restore backups/<file>.json     # dry run
 *   node --env-file=.env scripts/migrate-figure-anchors.js --restore backups/<file>.json --apply
 *
 * Idempotent: a second run prints "Nothing to change."
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Module } from '../models/index.js';
import { cleanMediaAssets } from '../utils/lessonMedia.js';
import { lessonSnapshot, recordLessonChange, SYSTEM } from '../utils/contentHistory.js';

const places = await import(pathToFileURL(path.resolve(import.meta.dirname, '../../frontend/src/utils/abstractionPlaces.js')).href);
const { abstractionPlaces, anchorFor, blockIndexFor, topBlocks } = places;

export const MOVE_NOTE = 'Moved figures into Abstraction';
export const RESTORE_NOTE = 'Restored from the backup made before moving the figures';
const BACKUP_DIR = path.resolve(import.meta.dirname, '..', 'backups');

const STOP = new Set('the and for with from that this into are its their your what when where which while have has was were been being these those than then them they how why can may also each other more most some such only very about over under after before between through using used shows show showing photo figure image picture diagram common close view'.split(' '));
const wordsOf = (value) => new Set(String(value ?? '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)));
const shared = (a, b) => [...a].filter((w) => b.has(w)).length;
const isFigure = (item) => item?.placement !== 'watch';

/** The anchor for one figure in this Abstraction, and how it was found. */
export function anchorForFigure(html, figure, order, count) {
  const blocks = topBlocks(html).filter((block) => block.text);
  const subsections = abstractionPlaces(html);
  if (!blocks.length) return null;
  const want = wordsOf(`${figure.title} ${figure.caption}`);
  let best = { score: 0, index: -1 };
  blocks.forEach((block, index) => {
    if (/^h[1-6]$/.test(block.tag)) return;
    const score = shared(want, wordsOf(block.text));
    if (score > best.score) best = { score, index };
  });
  // The anchor must lead back to this block (the page uses the first block holding the words).
  const usable = (index) => {
    const anchor = anchorFor(blocks[index]);
    return anchor && blockIndexFor(blocks, anchor) === index ? anchor : null;
  };
  if (best.score >= 2 && usable(best.index)) return { anchor: usable(best.index), how: `caption matches a paragraph (${best.score} words)` };
  let bestPlace = { score: 0, index: -1 };
  subsections.forEach((place, index) => {
    const score = shared(want, wordsOf(place.title));
    if (score > bestPlace.score) bestPlace = { score, index };
  });
  if (bestPlace.index > -1 && usable(subsections[bestPlace.index].last)) {
    return { anchor: usable(subsections[bestPlace.index].last), how: `end of the subsection "${subsections[bestPlace.index].title}"` };
  }
  const index = Math.min(subsections.length - 1, Math.floor((order * subsections.length) / Math.max(1, count)));
  const place = subsections[index];
  if (place && usable(place.last)) return { anchor: usable(place.last), how: `end of the subsection "${place.title}" (by order)` };
  return null;
}

/** What would change, without writing anything. */
export async function planFigureAnchors() {
  const plan = { changes: [], skipped: [] };
  const modules = new Map((await Module.find().lean()).map((m) => [String(m._id), m]));
  const lessons = await Lesson.find({ contentFormat: 'four-a' }).sort({ moduleId: 1, lessonNumber: 1 });
  for (const lesson of lessons) {
    const module = modules.get(String(lesson.moduleId));
    const where = `Module ${module?.moduleNumber ?? '?'}, Lesson ${lesson.lessonNumber} "${lesson.title}"`;
    const figures = (lesson.mediaAssets ?? []).filter(isFigure);
    const todo = figures.filter((item) => !String(item.anchor ?? '').trim());
    if (!todo.length) continue;
    if (lesson.fourAsDraft) {
      plan.skipped.push({ where, reason: 'has an open 4 A\'s draft; publish or discard it first' });
      continue;
    }
    const html = lesson.fourAs?.abstraction?.contentBody ?? '';
    const anchors = new Map();
    const notes = [];
    todo.forEach((item) => {
      const found = anchorForFigure(html, item, figures.indexOf(item), figures.length);
      if (found) {
        anchors.set(item.assetId, found.anchor);
        notes.push(`${item.title || item.assetId}: ${found.how}`);
      }
    });
    if (!anchors.size) {
      plan.skipped.push({ where, reason: 'no Abstraction text to place the figures in' });
      continue;
    }
    const plainAssets = lesson.toObject().mediaAssets;
    const mediaAssets = cleanMediaAssets(plainAssets.map((item) => (anchors.has(item.assetId) ? { ...item, anchor: anchors.get(item.assetId) } : item)));
    plan.changes.push({ where, lesson, mediaAssets, notes });
  }
  return plan;
}

async function save(lesson, change, changeType, changeNote) {
  const before = lessonSnapshot(lesson);
  change();
  await lesson.save();
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType, changeNote });
}

export async function applyFigureAnchors(plan, { log = console.log, backupDir = BACKUP_DIR } = {}) {
  if (!plan.changes.length) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-figure-anchors.json`);
  fs.writeFileSync(file, JSON.stringify(plan.changes.map(({ lesson }) => ({ lessonId: String(lesson._id), mediaAssets: lesson.toObject().mediaAssets })), null, 2));
  log(`Backup: ${file}`);
  for (const { lesson, mediaAssets } of plan.changes) {
    await save(lesson, () => { lesson.mediaAssets = mediaAssets; }, 'edited', MOVE_NOTE);
  }
  return file;
}

/** Puts back the figures as the backup has them (without anchors), each as a new version. */
export async function restoreFigureAnchors(file, { apply = false, log = console.log } = {}) {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  let count = 0;
  for (const { lessonId, mediaAssets } of saved) {
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) continue;
    const now = lesson.toObject().mediaAssets ?? [];
    const before = new Map(mediaAssets.map((item) => [item.assetId, item.anchor ?? '']));
    const changed = now.some((item) => before.has(item.assetId) && (item.anchor ?? '') !== before.get(item.assetId));
    if (!changed) continue;
    count += 1;
    log(`  put the figures back as before in: ${lesson.title}`);
    if (apply) {
      const next = cleanMediaAssets(now.map((item) => {
        if (!before.has(item.assetId)) return item;
        const { anchor, ...rest } = item;
        return before.get(item.assetId) ? { ...rest, anchor: before.get(item.assetId) } : rest;
      }));
      await save(lesson, () => { lesson.mediaAssets = next; }, 'restored', RESTORE_NOTE);
    }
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
      await restoreFigureAnchors(path.resolve(process.argv[at + 1] ?? ''), { apply });
      return;
    }
    const plan = await planFigureAnchors();
    for (const change of plan.changes) {
      console.log(`  move: ${change.where}`);
      for (const note of change.notes) console.log(`      ${note}`);
    }
    for (const item of plan.skipped) console.log(`  skip: ${item.where}: ${item.reason}`);
    if (!plan.changes.length) console.log('Nothing to change.');
    if (apply) await applyFigureAnchors(plan);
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
