/**
 * The lesson figures ("Figures and photos") shipped with the app, and the
 * pure helpers shared by scripts/install-lesson-figures.js,
 * scripts/check-lesson-figures.js and the tests.
 *
 * Only the fields `url`, `credit` and `creditUrl` of a figure are ever
 * planned here. A figure is matched by its module number, its assetId, its
 * placeholderKey AND its title, so a renamed or moved figure is reported
 * instead of being given the wrong picture, and a figure an instructor has
 * already filled is kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLOWED_LICENCE, jpegSize } from './moduleCovers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FIGURE_DIR = path.resolve(HERE, '../../../frontend/public/images/lessons');
export const FIGURE_URL_DIR = '/images/lessons';
export const MAX_FIGURE_BYTES = 300 * 1024;
export const MIN_FIGURE_WIDTH = 1000;
export { ALLOWED_LICENCE };

export const readFigureCredits = (dir = FIGURE_DIR) => JSON.parse(fs.readFileSync(path.join(dir, 'credits.json'), 'utf8'));

const credit = (file) => readFigureCredits().find((c) => c.file === file);

/** What each filled figure should hold. */
export const LESSON_FIGURES = Object.freeze(
  [
    { moduleNumber: 2, lessonNumber: 1, assetId: 'asset_2_1_a', placeholderKey: 'leaf-spot', title: 'Symptoms and signs', file: '2/1-symptoms-and-signs.jpg' },
    { moduleNumber: 2, lessonNumber: 5, assetId: 'asset_2_4_a', placeholderKey: 'disease-triangle', title: 'Disease triangle', file: '2/5-disease-triangle.jpg' },
  ].map((f) => {
    const c = credit(f.file);
    return Object.freeze({ ...f, url: `${FIGURE_URL_DIR}/${f.file}`, credit: c?.credit ?? '', creditUrl: c?.source ?? '' });
  }),
);

const FIELDS = ['url', 'credit', 'creditUrl'];
const isFilled = (url) => typeof url === 'string' && url.trim() !== '';

/**
 * One row per wanted figure: `update` (with the fields to set), `already`,
 * `missing` (no such figure in that module), `title-mismatch` or
 * `keep-filled` (the figure already holds another picture). Each lesson
 * carries its `moduleNumber`.
 */
export function planFigureInstall(lessons, wanted = LESSON_FIGURES) {
  return wanted.map((w) => {
    const base = { moduleNumber: w.moduleNumber, lessonNumber: w.lessonNumber, assetId: w.assetId, file: w.file };
    const lesson = lessons.find((l) => l.moduleNumber === w.moduleNumber && (l.mediaAssets ?? []).some((a) => a.assetId === w.assetId && a.placeholderKey === w.placeholderKey));
    if (!lesson) return { ...base, action: 'missing', set: {} };
    const item = lesson.mediaAssets.find((a) => a.assetId === w.assetId);
    const row = { ...base, _id: lesson._id, lessonNumber: lesson.lessonNumber, lessonTitle: lesson.title };
    if (item.title !== w.title) return { ...row, action: 'title-mismatch', expected: w.title, found: item.title, set: {} };
    if (isFilled(item.url) && item.url !== w.url) return { ...row, action: 'keep-filled', set: {} };
    const set = Object.fromEntries(FIELDS.filter((k) => (item[k] ?? '') !== w[k]).map((k) => [k, w[k]]));
    const from = Object.fromEntries(Object.keys(set).map((k) => [k, item[k] ?? null]));
    return { ...row, action: Object.keys(set).length ? 'update' : 'already', set, from };
  });
}

/** Writes only the planned fields of the matched figure. */
export async function applyFigureInstall(Lesson, plan) {
  const done = [];
  for (const row of plan) {
    if (row.action !== 'update') continue;
    const $set = Object.fromEntries(Object.entries(row.set).map(([k, v]) => [`mediaAssets.$.${k}`, v]));
    const r = await Lesson.updateOne({ _id: row._id, 'mediaAssets.assetId': row.assetId }, { $set });
    done.push({ assetId: row.assetId, matched: r.matchedCount, modified: r.modifiedCount });
  }
  return done;
}

/**
 * The restore plan from a backup made by --apply: puts back url, credit and
 * creditUrl of every backed-up figure exactly as they were (a field that did
 * not exist is removed).
 */
export function planFigureRestore(lessons, backup) {
  const rows = [];
  for (const b of backup.lessons ?? []) {
    const lesson = lessons.find((l) => String(l._id) === String(b._id));
    for (const bi of b.mediaAssets ?? []) {
      const item = lesson?.mediaAssets?.find((a) => a.assetId === bi.assetId);
      if (!item) {
        rows.push({ _id: b._id, assetId: bi.assetId, action: 'gone' });
        continue;
      }
      const set = {};
      const unset = {};
      for (const k of FIELDS) {
        const had = Object.hasOwn(bi, k);
        if (had && item[k] !== bi[k]) set[k] = bi[k];
        if (!had && item[k] !== undefined) unset[k] = '';
      }
      const changed = Object.keys(set).length + Object.keys(unset).length > 0;
      rows.push({ _id: b._id, assetId: bi.assetId, action: changed ? 'restore' : 'already', set, unset });
    }
  }
  return rows;
}

export async function applyFigureRestore(Lesson, plan) {
  const done = [];
  for (const row of plan) {
    if (row.action !== 'restore') continue;
    const update = {};
    if (Object.keys(row.set).length) update.$set = Object.fromEntries(Object.entries(row.set).map(([k, v]) => [`mediaAssets.$.${k}`, v]));
    if (Object.keys(row.unset).length) update.$unset = Object.fromEntries(Object.keys(row.unset).map((k) => [`mediaAssets.$.${k}`, '']));
    const r = await Lesson.updateOne({ _id: row._id, 'mediaAssets.assetId': row.assetId }, update);
    done.push({ assetId: row.assetId, matched: r.matchedCount, modified: r.modifiedCount });
  }
  return done;
}

/**
 * Problems with figure urls (empty when all is well). Every item that points
 * at a shipped file (/images/lessons/…) must have that file, under 300 KB,
 * at least 1000 px wide, and a credit with an allowed licence. `items` is a
 * list of { where, url }.
 */
export function checkFigures({ dir = FIGURE_DIR, credits, items }) {
  const problems = [];
  for (const { where, url } of items) {
    if (!isFilled(url) || !url.startsWith(`${FIGURE_URL_DIR}/`)) continue;
    const rel = url.slice(FIGURE_URL_DIR.length + 1);
    const file = path.join(dir, ...rel.split('/'));
    if (rel.includes('..') || !fs.existsSync(file)) {
      problems.push(`${where}: ${url} does not exist`);
      continue;
    }
    const buf = fs.readFileSync(file);
    const size = jpegSize(buf);
    if (buf.length > MAX_FIGURE_BYTES) problems.push(`${where}: ${rel} is ${Math.round(buf.length / 1024)} KB (over 300 KB)`);
    if (!size) problems.push(`${where}: ${rel} is not a readable JPEG`);
    else if (size.width < MIN_FIGURE_WIDTH) problems.push(`${where}: ${rel} is only ${size.width} px wide`);
    const c = credits.find((x) => x.file === rel);
    if (!c) problems.push(`${where}: no entry for ${rel} in credits.json`);
    else {
      if (!ALLOWED_LICENCE.test(c.licence ?? '')) problems.push(`${where}: licence "${c.licence}" is not allowed`);
      for (const k of ['author', 'source', 'licenceUrl', 'original']) if (!c[k]) problems.push(`${where}: credits.json has no ${k} for ${rel}`);
    }
  }
  return problems;
}
