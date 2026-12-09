/**
 * Checks the real plant photos of the Module 2 Plant Clinic:
 * every file exists (full size and small), within the size limits, with the
 * size the level data says, close-ups square (the scope's shape), cut-outs
 * transparent, opaque file names, a manifest entry with an allowed licence,
 * no unused files, and no answer in anything a student receives before
 * submitting (the public level data).
 *
 *   npm run check:inspection-photos
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLINIC_PHOTO_PATH, publicClinic } from '../utils/plantClinic.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.resolve(ROOT, '../frontend/public');
const DIR = path.join(PUBLIC, 'images/inspection/module-2/c');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/module-2.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/photos-manifest.json'), 'utf8'));
export const LIMITS = Object.freeze({ plant: 250_000, leaf: 300_000, stem: 300_000, small: 90_000, longSide: 1600, smallSide: 600, minShort: 1200 });
export const ALLOWED_LICENCE = /^(CC0( 1\.0)?|Public domain|CC BY( \d\.\d)?( US)?|CC BY-SA( \d\.\d)?( US)?)$/;

/** Width, height and alpha of a WebP file, from its header. */
export function webpInfo(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3), alpha: Boolean(buf[20] & 0x10) };
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff), alpha: Boolean((b >> 28) & 1) };
  }
  if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, alpha: false };
  return null;
}

const errors = [];
const warnings = [];
const used = new Set();
const answerWords = new Set();
for (const level of content.levels) {
  for (const o of level.diseaseOptions ?? []) if (o.id !== 'none') answerWords.add(o.id.toLowerCase());
  for (const p of level.plants) {
    if (p.diagnosis?.pathogen) answerWords.add(p.diagnosis.pathogen.split(/[ ,(]/)[0].toLowerCase());
  }
}
answerWords.delete('no');

content.levels.forEach((level, li) => {
  for (const p of level.plants) {
    const at = `Level ${li + 1} ${p.id}`;
    for (const [view, ph] of Object.entries(p.photos ?? {})) {
      if (view === 'credits') continue;
      for (const [k, src] of [['src', ph.src], ['small', ph.small]]) {
        if (!CLINIC_PHOTO_PATH.test(src ?? '')) {
          errors.push(`${at} ${view}.${k}: not an opaque photo path (${src})`);
          continue;
        }
        const file = path.join(PUBLIC, src);
        if (!fs.existsSync(file)) {
          errors.push(`${at} ${view}.${k}: file missing (${src})`);
          continue;
        }
        used.add(path.basename(file));
        const buf = fs.readFileSync(file);
        const info = webpInfo(buf);
        if (!info) {
          errors.push(`${at} ${view}.${k}: not a WebP file`);
          continue;
        }
        const limit = k === 'small' ? LIMITS.small : LIMITS[view];
        if (buf.length > limit) errors.push(`${at} ${view}.${k}: ${Math.round(buf.length / 1000)} KB is over ${limit / 1000} KB`);
        const long = Math.max(info.w, info.h);
        if (k === 'src') {
          if (info.w !== ph.w || info.h !== ph.h) errors.push(`${at} ${view}: the data says ${ph.w}x${ph.h}, the file is ${info.w}x${info.h}`);
          if (long > LIMITS.longSide) errors.push(`${at} ${view}: long side ${long} px is over ${LIMITS.longSide}`);
          if (Math.min(info.w, info.h) < LIMITS.minShort && view !== 'plant') warnings.push(`${at} ${view}: short side ${Math.min(info.w, info.h)} px (under ${LIMITS.minShort}; best photo found)`);
        } else if (long > LIMITS.smallSide) errors.push(`${at} ${view}.small: long side ${long} px is over ${LIMITS.smallSide}`);
        if (view === 'plant' && !info.alpha) errors.push(`${at} plant.${k}: a cut-out must be transparent`);
        if (view !== 'plant' && Math.abs(info.w / info.h - 1) > 0.01) errors.push(`${at} ${view}.${k}: close-ups must be square like the scope`);
      }
      if (view === 'plant') {
        const [ax, ay] = ph.anchor ?? [];
        if (!(ax >= 0 && ax <= 1 && ay >= 0.9 && ay <= 1)) errors.push(`${at} plant: the anchor must sit at the stem base (x 0 to 1, y 0.9 to 1)`);
        if (!(ph.scale >= 0.4 && ph.scale <= 1.2)) errors.push(`${at} plant: scale must be 0.4 to 1.2`);
      }
      const id = path.basename(ph.src ?? '', '.webp');
      const m = manifest.files?.[id];
      if (!m) errors.push(`${at} ${view}: no manifest entry for ${id}`);
      else if (!ALLOWED_LICENCE.test(m.credit?.licence ?? '')) errors.push(`${at} ${view}: licence "${m.credit?.licence}" is not allowed`);
      const credit = (p.photos.credits ?? []).find((c) => c.view === view);
      if (!credit || !credit.author || !credit.source || !ALLOWED_LICENCE.test(credit.licence ?? '')) errors.push(`${at} ${view}: needs a credit (author, allowed licence, source)`);
    }
    // Nothing in what the browser gets before submitting may name the answer.
    const pub = JSON.stringify(publicClinic({ ...level, plants: [p] }).plants[0]).toLowerCase();
    for (const w of answerWords) if (w.length > 3 && pub.includes(w)) errors.push(`${at}: the public data contains "${w}"`);
    for (const v of ['leaf', 'stem']) if (p.photos?.[v] && pub.includes(path.basename(p.photos[v].src, '.webp'))) errors.push(`${at}: the ${v} photo is in the public data (it must come with the tool)`);
    if (/credit|licen[cs]e|wikimedia|inaturalist/.test(pub)) errors.push(`${at}: credits are in the public data`);
  }
});
for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) {
  if (!used.has(f)) errors.push(`Unused file in images/inspection/module-2/c: ${f}`);
  if (!/^[a-f0-9]{8}(-s)?\.webp$/.test(f)) errors.push(`File name is not opaque: ${f}`);
}

for (const w of warnings) console.log(`note: ${w}`);
if (errors.length) {
  for (const e of errors) console.log(`error: ${e}`);
  console.log(`${errors.length} problem(s) with the Plant Clinic photos.`);
  process.exit(1);
}
console.log(`Plant Clinic photos OK: ${used.size} files, ${Object.keys(manifest.files).length} in the manifest, ${warnings.length} note(s).`);
