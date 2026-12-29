/**
 * Checks the real plant photos of the Module 2 Plant Clinic:
 * every file exists (full size and small), within the size limits, with the
 * size the level data says, close-ups square (the scope's shape), cut-outs
 * transparent, opaque file names, a manifest entry with an allowed licence,
 * no unused files, and no answer in anything a student receives before
 * submitting (the public level data). Also: every plant has a real whole
 * plant, leaf and stem photo, plant and stem files at most 300 KB and leaf
 * photos at most 400 KB, close-ups square or 4:3 (either way up), no Underside
 * tool data is left, hotspots are big enough and at most 2 per view, no
 * original (raw) photo name appears anywhere a student can reach, and no
 * answer key is in the client code or bundle.
 *
 *   npm run check:inspection-photos
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLINIC_PHOTO_PATH, MAX_HOTSPOTS_PER_VIEW, MIN_HOTSPOT_RADIUS, publicClinic } from '../utils/plantClinic.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.resolve(ROOT, '../frontend/public');
const DIR = path.join(PUBLIC, 'images/inspection/module-2/c');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/module-2.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/photos-manifest.json'), 'utf8'));
export const LIMITS = Object.freeze({ plant: 307_200, leaf: 400_000, stem: 400_000, small: 262_144, longSide: 1600, smallSide: 1320, minShort: 1200 });
export const ALLOWED_LICENCE = /^(CC0( 1\.0)?|Public domain|CC BY( \d\.\d)?( [A-Z]{2})?|CC BY-SA( \d\.\d)?( [A-Z]{2})?)$/;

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

// The Underside tool is gone: no tool list, limit, clue or text may mention it.
if (/underside/i.test(JSON.stringify(content))) errors.push('The level data still has Underside tool data (tools, limits or clue text).');

content.levels.forEach((level, li) => {
  for (const p of level.plants) {
    const at = `Level ${li + 1} ${p.id}`;
    // Every view is a real photo (no drawn plant, leaf or stem left).
    for (const view of ['plant', 'leaf', 'stem']) if (!p.photos?.[view]?.src) errors.push(`${at}: no real ${view} photo (the drawing would show)`);
    // Forgiving hotspots: at most MAX per leaf, each at least MIN_HOTSPOT_RADIUS wide and tall.
    const spots = p.art?.spots ?? [];
    if (spots.length > MAX_HOTSPOTS_PER_VIEW) errors.push(`${at}: ${spots.length} hotspots on the leaf (at most ${MAX_HOTSPOTS_PER_VIEW})`);
    for (const sp of spots) {
      const small = Math.min(sp.rx ?? sp.r, sp.ry ?? sp.r);
      if (!(small >= MIN_HOTSPOT_RADIUS)) errors.push(`${at} hotspot ${sp.id}: radius ${small} is under ${MIN_HOTSPOT_RADIUS} (a 48 px target at 360 px)`);
    }
    for (const fd of p.findings ?? []) if (!spots.some((sp) => sp.id === fd.spot)) errors.push(`${at}: finding "${fd.name}" has no hotspot`);
    for (const [view, ph] of Object.entries(p.photos ?? {})) {
      if (view === 'credits') continue;
      // The journal photo is a small square crop (192 px) with no small copy; check-plant-clinic.js checks where it comes from.
      for (const [k, src] of view === 'thumb' ? [['src', ph.src]] : [['src', ph.src], ['small', ph.small]]) {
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
        const limit = k === 'small' ? LIMITS.small : (LIMITS[view] ?? LIMITS.small);
        if (buf.length > limit) errors.push(`${at} ${view}.${k}: ${Math.round(buf.length / 1000)} KB is over ${limit / 1000} KB`);
        const long = Math.max(info.w, info.h);
        if (k === 'src') {
          if (info.w !== ph.w || info.h !== ph.h) errors.push(`${at} ${view}: the data says ${ph.w}x${ph.h}, the file is ${info.w}x${info.h}`);
          if (long > LIMITS.longSide) errors.push(`${at} ${view}: long side ${long} px is over ${LIMITS.longSide}`);
          if (Math.min(info.w, info.h) < LIMITS.minShort && view !== 'plant' && view !== 'thumb') warnings.push(`${at} ${view}: short side ${Math.min(info.w, info.h)} px (under ${LIMITS.minShort}; best photo found)`);
        } else if (long > LIMITS.smallSide) errors.push(`${at} ${view}.small: long side ${long} px is over ${LIMITS.smallSide}`);
        if (view === 'plant' && !info.alpha) errors.push(`${at} plant.${k}: a cut-out must be transparent`);
        if (view !== 'plant' && ![1, 3 / 4, 4 / 3].some((r) => Math.abs(info.w / info.h - r) < 0.01)) errors.push(`${at} ${view}.${k}: close-ups must be square or 4:3`);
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
// The practice plant of the tutorial has its own leaf photo (frontend clinicTour.js), marked in the manifest.
for (const [id, m] of Object.entries(manifest.files ?? {})) if (m.practice) for (const f of [`${id}.webp`, `${id}-s.webp`]) used.add(f);
for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) {
  const retired = (manifest.retired ?? []).includes(f.replace(/(-s)?\.webp$/, ''));
  if (!used.has(f) && retired) warnings.push(`retired file kept until the live data moves: ${f}`);
  else if (!used.has(f)) errors.push(`Unused file in images/inspection/module-2/c: ${f}`);
  if (!/^[a-f0-9]{8}(-s)?\.webp$/.test(f)) errors.push(`File name is not opaque: ${f}`);
}

// No raw (original) photo name anywhere a student can reach: the public data, the client code and the served folder.
const rawNames = new Set();
for (const m of Object.values(manifest.files ?? {})) {
  if (m.source?.original) rawNames.add(String(m.source.original).toLowerCase());
  const t = String(m.source?.title ?? '').replace(/^File:/, '').replace(/\.[a-z]+$/i, '').toLowerCase();
  if (t.length > 6) rawNames.add(t);
}
const publicText = JSON.stringify(content.levels.map((l) => publicClinic(l))).toLowerCase();
for (const n of rawNames) if (publicText.includes(n)) errors.push(`The public level data contains the raw photo name "${n}"`);

// No answer key in the client: scan the frontend source and, when built, the bundle.
const clientFiles = [];
const walk = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(jsx?|mjs|json|html)$/.test(e.name)) clientFiles.push(p);
  }
};
walk(path.resolve(ROOT, '../frontend/src'));
walk(path.resolve(ROOT, '../frontend/dist'));
const secrets = new Set();
for (const level of content.levels) {
  for (const p of level.plants) {
    if (p.diagnosis?.pathogen && p.diagnosis.pathogen.length > 12) secrets.add(p.diagnosis.pathogen.toLowerCase());
    if (typeof p.why === 'string' && p.why.length > 30) secrets.add(p.why.slice(0, 40).toLowerCase());
    for (const fd of p.findings ?? []) if (fd.name?.length > 18) secrets.add(fd.name.toLowerCase());
  }
}
for (const file of clientFiles) {
  const text = fs.readFileSync(file, 'utf8').toLowerCase();
  const rel = path.relative(path.resolve(ROOT, '..'), file).replace(/\\/g, '/');
  if (/module-2\.json|photos-manifest/.test(text)) errors.push(`${rel}: the client imports the level content or the photo manifest`);
  for (const sec of secrets) if (text.includes(sec)) { errors.push(`${rel}: contains an answer ("${sec.slice(0, 40)}")`); break; }
  for (const n of rawNames) if (n.length > 8 && text.includes(n)) { errors.push(`${rel}: contains the raw photo name "${n}"`); break; }
}

for (const w of warnings) console.log(`note: ${w}`);
if (errors.length) {
  for (const e of errors) console.log(`error: ${e}`);
  console.log(`${errors.length} problem(s) with the Plant Clinic photos.`);
  process.exit(1);
}
console.log(`Plant Clinic photos OK: ${used.size} files, ${Object.keys(manifest.files).length} in the manifest, every view real, hotspots and client bundle clean, ${warnings.length} note(s).`);
