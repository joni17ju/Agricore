/**
 * Adds the extra Abstraction content of backend/content/lesson-expansions.js
 * to the lessons ("Expanded lesson content"). Only additions: every new
 * subsection goes at the end of the Abstraction (before References, or in
 * front of the heading named in `before`), and the sources are added to the
 * lesson's References (a References section is created when there is none).
 * Nothing already in the lesson is changed or removed. The lesson's old
 * format body (contentBody) gets the same text when it held the same HTML.
 * Each changed lesson gets a NEW version with the note "Expanded lesson content".
 *
 * Skipped and reported: subsections whose heading is already in the lesson
 * (so a second run changes nothing), lessons with an open 4 A's draft, and
 * lessons whose title does not match.
 *
 * Dry run by default; --module N limits the run to one module. Before --apply,
 * the lessons that will change are saved to backend/backups/<timestamp>-lesson-content.json.
 *
 *   node --env-file=.env scripts/migrate-lesson-content.js --module 1             # dry run
 *   node --env-file=.env scripts/migrate-lesson-content.js --module 1 --apply
 *   node --env-file=.env scripts/migrate-lesson-content.js --restore backups/<file>.json [--apply]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { Lesson, Module } from '../models/index.js';
import entries from '../content/lesson-expansions.js';
import { lessonSnapshot, recordLessonChange, SYSTEM } from '../utils/contentHistory.js';

export const EXPAND_NOTE = 'Expanded lesson content';
export const RESTORE_NOTE = 'Restored from the backup made before expanding the lesson content';
const BACKUP_DIR = path.resolve(import.meta.dirname, '..', 'backups');

const textOf = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const headingsOf = (html) => [...String(html ?? '').matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi)].map((m) => textOf(m[1]));
const headingOfSection = (html) => textOf(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(html)?.[1] ?? '');
const REFERENCES = /<h2[^>]*>\s*References\s*<\/h2>/i;

/** The new Abstraction: only additions, in the right places. */
export function expandHtml(html, sections, sources) {
  let out = String(html ?? '');
  const have = new Set(headingsOf(out));
  const added = [];
  for (const section of sections) {
    const heading = headingOfSection(section.html);
    if (have.has(heading)) continue;
    const block = `\n${section.html.trim()}\n`;
    const before = section.before ? new RegExp(`<h[1-6][^>]*>\\s*${section.before.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*</h[1-6]>`, 'i') : REFERENCES;
    const at = out.search(before);
    out = at > -1 ? `${out.slice(0, at)}${block.trimStart()}\n${out.slice(at)}` : `${out.trimEnd()}\n${block.trimStart()}`;
    have.add(heading);
    added.push(section.title);
  }
  // References: add each source once.
  const missing = sources.filter((source) => !out.includes(source.url));
  if (missing.length && added.length) {
    const items = missing.map((source) => `  <li>${source.label} <a href="${source.url}">${source.url}</a></li>`).join('\n');
    const at = out.search(REFERENCES);
    if (at > -1) {
      const listEnd = out.slice(at).search(/<\/(ul|ol)>/i);
      out = listEnd > -1 ? `${out.slice(0, at + listEnd)}${items}\n${out.slice(at + listEnd)}` : `${out.trimEnd()}\n<ul>\n${items}\n</ul>\n`;
    } else {
      out = `${out.trimEnd()}\n<h2>References</h2>\n<ul>\n${items}\n</ul>\n`;
    }
  }
  return { html: out, added };
}

/** True when every piece of text of the old HTML is still in the new HTML (nothing removed). */
export const keepsOldText = (before, after) => {
  const pieces = String(before ?? '').split(/<[^>]+>/).map(textOf).filter(Boolean);
  const a = textOf(after);
  return pieces.every((piece) => a.includes(piece));
};

export async function planLessonContent({ module: only = null } = {}) {
  const plan = { changes: [], skipped: [] };
  for (const entry of entries.filter((item) => only === null || item.module === only)) {
    const where = `Module ${entry.module}, Lesson ${entry.lesson} "${entry.title}"`;
    const module = await Module.findOne({ moduleNumber: entry.module }).lean();
    const lesson = module && await Lesson.findOne({ moduleId: module._id, lessonNumber: entry.lesson });
    if (!lesson || lesson.title.trim() !== entry.title) {
      plan.skipped.push({ where, reason: lesson ? `title in the database is "${lesson.title}"` : 'lesson not found' });
      continue;
    }
    if (lesson.fourAsDraft) {
      plan.skipped.push({ where, reason: 'has an open 4 A\'s draft; publish or discard it first' });
      continue;
    }
    const old = lesson.fourAs?.abstraction?.contentBody ?? '';
    const { html, added } = expandHtml(old, entry.sections, entry.sources);
    if (!added.length) continue;
    if (!keepsOldText(old, html)) throw new Error(`${where}: the new text would remove old text; stopped.`);
    plan.changes.push({ where, lesson, html, added, sameBody: lesson.contentBody === old });
  }
  return plan;
}

async function save(lesson, change, changeType, changeNote) {
  const before = lessonSnapshot(lesson);
  change();
  await lesson.save();
  await recordLessonChange({ id: lesson._id, title: lesson.title, before, after: lessonSnapshot(lesson), actor: SYSTEM, changeType, changeNote });
}

export async function applyLessonContent(plan, { log = console.log, backupDir = BACKUP_DIR } = {}) {
  if (!plan.changes.length) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const file = path.join(backupDir, `${new Date().toISOString().replace(/[:.]/g, '-')}-lesson-content.json`);
  fs.writeFileSync(file, JSON.stringify(plan.changes.map(({ lesson }) => ({ lessonId: String(lesson._id), contentBody: lesson.contentBody, abstraction: lesson.fourAs?.abstraction?.contentBody ?? '' })), null, 2));
  log(`Backup: ${file}`);
  for (const { lesson, html, sameBody } of plan.changes) {
    await save(lesson, () => {
      lesson.set('fourAs.abstraction.contentBody', html);
      if (sameBody) lesson.contentBody = html;
    }, 'edited', EXPAND_NOTE);
  }
  return file;
}

export async function restoreLessonContent(file, { apply = false, log = console.log } = {}) {
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  let count = 0;
  for (const { lessonId, contentBody, abstraction } of saved) {
    const lesson = await Lesson.findById(lessonId);
    if (!lesson || (lesson.fourAs?.abstraction?.contentBody ?? '') === abstraction) continue;
    count += 1;
    log(`  put back the earlier text in: ${lesson.title}`);
    if (apply) await save(lesson, () => { lesson.set('fourAs.abstraction.contentBody', abstraction); lesson.contentBody = contentBody; }, 'restored', RESTORE_NOTE);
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
      await restoreLessonContent(path.resolve(process.argv[at + 1] ?? ''), { apply });
      return;
    }
    const moduleAt = process.argv.indexOf('--module');
    const moduleNumber = moduleAt > -1 ? Number(process.argv[moduleAt + 1]) : null;
    if (moduleAt > -1 && !Number.isInteger(moduleNumber)) throw new Error('--module needs a module number.');
    const plan = await planLessonContent({ module: moduleNumber });
    for (const change of plan.changes) console.log(`  add to ${change.where}: ${change.added.join('; ')} (only additions)`);
    for (const item of plan.skipped) console.log(`  skip: ${item.where}: ${item.reason}`);
    if (!plan.changes.length) console.log('Nothing to change.');
    if (apply) await applyLessonContent(plan);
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
