/**
 * The cover photo (and, for Modules 2 and 3, the one-line card description)
 * of each of the five course modules, and the pure helpers shared by
 * scripts/install-module-covers.js, scripts/check-module-covers.js and the tests.
 *
 * Only the fields `coverImage` and `description` of a module are ever planned
 * here. A module is matched by its number AND its title, so a renumbered or
 * renamed module is reported instead of being given the wrong picture, and a
 * cover an instructor uploaded (a data URL) is kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const COVER_DIR = path.resolve(HERE, '../../../frontend/public/images/modules');
export const COVER_URL_DIR = '/images/modules';

// Modules 1, 4 and 5 got new CC0 covers saved as WebP on 2026-12-28; 2 and 3 keep their JPEGs.
export const COVER_EXT = Object.freeze({ 1: 'webp', 2: 'jpg', 3: 'jpg', 4: 'webp', 5: 'webp' });
export const coverPath = (n) => `${COVER_URL_DIR}/module-${n}-cover.${COVER_EXT[n] ?? 'jpg'}`;

/** Licences that need no credit: CC0 and public domain. */
export const NO_ATTRIBUTION_LICENCE = /^(CC0( 1\.0)?|Public domain|PD)$/i;

/** What each module should hold. `description: undefined` leaves the field alone. */
export const MODULE_COVERS = Object.freeze([
  { moduleNumber: 1, title: 'Introduction to Crop Protection', coverImage: coverPath(1) },
  {
    moduleNumber: 2,
    title: 'Plant Pathology',
    coverImage: coverPath(2),
    description: "Inspect each client's plant with tools, then diagnose healthy or sick and name the cause.",
  },
  {
    moduleNumber: 3,
    title: 'Agricultural Entomology',
    coverImage: coverPath(3),
    description: "Find the pest's body parts with the hand lens, use the key to name it, and beat the clock for bonus XP.",
  },
  { moduleNumber: 4, title: 'Weed Science', coverImage: coverPath(4) },
  { moduleNumber: 5, title: 'Integrated Pest Management', coverImage: coverPath(5) },
]);

/** Licences a cover may carry: CC0, public domain, CC BY, CC BY-SA (never NC or ND). */
export const ALLOWED_LICENCE = /^(CC0( 1\.0)?|Public domain|PD|CC BY( \d\.\d)?|CC BY-SA( \d\.\d)?)$/i;

const isUploaded = (value) => typeof value === 'string' && value.startsWith('data:');

/**
 * One row per wanted cover: `update` (with the fields to set), `already`,
 * `missing` (no module with that number), `title-mismatch` (the module with
 * that number has another title) or `keep-uploaded` for the cover part when
 * an instructor uploaded their own.
 */
export function planCoverInstall(modules, wanted = MODULE_COVERS) {
  return wanted.map((w) => {
    const m = modules.find((x) => x.moduleNumber === w.moduleNumber);
    if (!m) return { moduleNumber: w.moduleNumber, action: 'missing', set: {} };
    const base = { moduleNumber: w.moduleNumber, _id: m._id, title: m.title };
    if (m.title !== w.title) return { ...base, action: 'title-mismatch', expected: w.title, set: {} };
    const set = {};
    const notes = [];
    if (isUploaded(m.coverImage)) notes.push('keeps the cover an instructor uploaded');
    else if (m.coverImage !== w.coverImage) set.coverImage = w.coverImage;
    if (w.description !== undefined && m.description !== w.description) set.description = w.description;
    const from = Object.fromEntries(Object.keys(set).map((k) => [k, m[k] ?? null]));
    return { ...base, action: Object.keys(set).length ? 'update' : 'already', set, from, notes };
  });
}

/** Writes only the planned fields, one module at a time. */
export async function applyCoverInstall(Module, plan) {
  const done = [];
  for (const row of plan) {
    if (row.action !== 'update') continue;
    const r = await Module.updateOne({ _id: row._id, moduleNumber: row.moduleNumber }, { $set: row.set });
    done.push({ moduleNumber: row.moduleNumber, matched: r.matchedCount, modified: r.modifiedCount });
  }
  return done;
}

/**
 * The restore plan from a backup made by --apply: puts back coverImage and
 * description exactly as they were (a field that did not exist is removed).
 */
export function planCoverRestore(modules, backup) {
  return (backup.modules ?? []).map((b) => {
    const m = modules.find((x) => String(x._id) === String(b._id));
    if (!m) return { _id: b._id, moduleNumber: b.moduleNumber, action: 'gone' };
    const set = {};
    const unset = {};
    for (const field of ['coverImage', 'description']) {
      const had = Object.hasOwn(b, field);
      if (had && m[field] !== b[field]) set[field] = b[field];
      if (!had && m[field] !== undefined) unset[field] = '';
    }
    const changed = Object.keys(set).length + Object.keys(unset).length > 0;
    return { _id: b._id, moduleNumber: b.moduleNumber, action: changed ? 'restore' : 'already', set, unset };
  });
}

/** Width and height of a WebP (VP8, VP8L or VP8X), else null. */
export function webpSize(buf) {
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  return null;
}

/** Width and height of a JPEG or WebP file. */
export const imageSize = (buf) => jpegSize(buf) ?? webpSize(buf);

/** Width and height of a baseline or progressive JPEG, read from its SOF marker. */
export function jpegSize(buf) {
  if (buf.length < 4) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

export const MAX_COVER_BYTES = 300 * 1024;
export const MIN_COVER_WIDTH = 1200;

/**
 * Problems with the cover files and credits (empty when all is well):
 * every module has its file, under 300 KB, at least 1200 px wide, a 640 px
 * copy, and a credit with an allowed licence. `stored` (moduleNumber →
 * coverImage) adds the check that the database points at the same file.
 */
export function checkCovers({ dir = COVER_DIR, credits, stored = null, wanted = MODULE_COVERS }) {
  const problems = [];
  for (const w of wanted) {
    const name = path.basename(w.coverImage);
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) {
      problems.push(`Module ${w.moduleNumber}: ${name} is missing`);
      continue;
    }
    const buf = fs.readFileSync(file);
    const size = imageSize(buf);
    if (buf.length > MAX_COVER_BYTES) problems.push(`Module ${w.moduleNumber}: ${name} is ${Math.round(buf.length / 1024)} KB (over 300 KB)`);
    if (!size) problems.push(`Module ${w.moduleNumber}: ${name} is not a readable JPEG or WebP`);
    else if (size.width < MIN_COVER_WIDTH) problems.push(`Module ${w.moduleNumber}: ${name} is only ${size.width} px wide`);
    const credit = credits.find((c) => c.file === name);
    if (!credit) problems.push(`Module ${w.moduleNumber}: no entry for ${name} in credits.json`);
    else {
      if (!ALLOWED_LICENCE.test(credit.licence ?? '')) problems.push(`Module ${w.moduleNumber}: licence "${credit.licence}" is not allowed`);
      for (const field of ['author', 'source', 'licenceUrl', 'original']) if (!credit[field]) problems.push(`Module ${w.moduleNumber}: credit has no ${field}`);
      if (credit.module !== w.moduleNumber) problems.push(`Module ${w.moduleNumber}: credit says module ${credit.module}`);
      if (NO_ATTRIBUTION_LICENCE.test(credit.licence ?? '') !== (credit.attributionRequired === false)) problems.push(`Module ${w.moduleNumber}: attributionRequired does not match licence "${credit.licence}"`);
      if (credit.sm && !fs.existsSync(path.join(dir, credit.sm))) problems.push(`Module ${w.moduleNumber}: ${credit.sm} is missing`);
    }
    if (stored) {
      const value = stored[w.moduleNumber];
      if (value === undefined) problems.push(`Module ${w.moduleNumber}: not found in the database`);
      else if (isUploaded(value)) continue;
      else if (value !== w.coverImage) problems.push(`Module ${w.moduleNumber}: the database has coverImage ${JSON.stringify(value)}, expected ${w.coverImage}`);
    }
  }
  return problems;
}

export function readCredits(dir = COVER_DIR) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'credits.json'), 'utf8')).covers ?? [];
}
