/**
 * Checks every photo of the Module 2 Plant Clinic, in all 5 levels: the
 * shelf picture (a cutout), the leaf photo and the Stem and roots photo of
 * every card:
 * - every view has a real photo file that exists (a WebP under
 *   images/inspection/module-2/c) with a small copy; a leaf photo is at
 *   least 1200 px on the long side and under 400 KB; a shelf picture keeps
 *   its transparent background;
 * - no photo is used twice in the whole game (two cards, two views or two
 *   levels), no two files are the same bytes (SHA-1) and no two look nearly
 *   the same (a 64-bit difference hash, decoded in headless Chrome; also
 *   against the mirror image), across all views;
 * - every Stem and roots photo is flagged singlePlant in the manifest (set
 *   by hand after looking at the contact sheet: one plant in focus);
 * - every photo has a manifest entry and a credit;
 * - plantClinicCredits.json is up to date and every photo has a source,
 *   an author and an allowed licence;
 * - no card uses a retired photo or a drawn leaf (an old non-photo path).
 *
 *   npm run check:plant-clinic
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CREDITS_FILE, buildClinicCredits } from './build-clinic-credits.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND = path.resolve(ROOT, '../frontend');
const PUBLIC = path.join(FRONTEND, 'public');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/module-2.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/plant-clinic/photos-manifest.json'), 'utf8'));
export const LEAF_LIMITS = Object.freeze({ minLong: 1200, maxBytes: 400_000, nearHash: 10 });
// Same rules as check-inspection-photos.js (that script runs its checks when imported).
const ALLOWED_LICENCE = /^(CC0( 1\.0)?|Public domain|CC BY( \d\.\d)?( [A-Z]{2})?|CC BY-SA( \d\.\d)?( [A-Z]{2})?)$/;

/** Width, height and alpha of a WebP file, from its header. */
function webpInfo(buf) {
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

const PHOTO_PATH = /^\/images\/inspection\/module-2\/c\/[a-f0-9]{8}\.webp$/;
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));

const errors = [];
const notes = [];
const retired = new Set(manifest.retired ?? []);
const cards = [];
content.levels.forEach((level, li) => {
  for (const p of level.plants) cards.push({ at: `Level ${li + 1} ${p.tag ?? p.id}`, p });
});

export const VIEWS = Object.freeze({ plant: 'shelf picture', leaf: 'leaf', stem: 'Stem and roots' });
const files = new Map(); // src -> { at, sha, buf }
for (const { at: card, p } of cards) {
  for (const [view, name] of Object.entries(VIEWS)) {
    const at = `${card} ${name}`;
    const photo = p.photos?.[view];
    if (!photo?.src) { errors.push(`${at}: no photo (a drawing would show)`); continue; }
    if (!PHOTO_PATH.test(photo.src)) { errors.push(`${at}: not a real photo file (${photo.src})`); continue; }
    const id = path.basename(photo.src, '.webp');
    if (retired.has(id)) errors.push(`${at}: uses the retired photo ${id}`);
    if (files.has(photo.src)) { errors.push(`${at}: the same photo as ${files.get(photo.src).at} (every view needs its own photo)`); continue; }
    const file = path.join(PUBLIC, photo.src);
    if (!fs.existsSync(file)) { errors.push(`${at}: file missing (${photo.src})`); continue; }
    if (!photo.small || !fs.existsSync(path.join(PUBLIC, photo.small))) errors.push(`${at}: no small copy`);
    const buf = fs.readFileSync(file);
    const info = webpInfo(buf);
    if (!info) { errors.push(`${at}: not a WebP file`); continue; }
    if (view === 'leaf') {
      if (Math.max(info.w, info.h) < LEAF_LIMITS.minLong) errors.push(`${at}: long side ${Math.max(info.w, info.h)} px is under ${LEAF_LIMITS.minLong}`);
      if (buf.length >= LEAF_LIMITS.maxBytes) errors.push(`${at}: ${Math.round(buf.length / 1000)} KB (must be under ${LEAF_LIMITS.maxBytes / 1000})`);
    }
    if (view === 'plant' && !info.alpha) errors.push(`${at}: the cutout has no transparent background`);
    const entry = manifest.files?.[id];
    if (!entry) errors.push(`${at}: ${id} has no entry in photos-manifest.json`);
    if (view === 'stem' && entry && entry.singlePlant !== true) errors.push(`${at}: ${id} is not flagged singlePlant (look at the stem contact sheet, then set it)`);
    if (!(p.photos.credits ?? []).some((c) => c.view === view && c.source && c.author)) errors.push(`${at}: no photo credit on the card`);
    files.set(photo.src, { at, sha: crypto.createHash('sha1').update(buf).digest('hex'), buf });
  }
}

const bySha = new Map();
for (const [src, f] of files) {
  if (bySha.has(f.sha)) errors.push(`${f.at}: the same file bytes as ${bySha.get(f.sha).at} (${src})`);
  else bySha.set(f.sha, f);
}

// Credits: up to date, and a source, author and allowed licence for every photo.
const credits = buildClinicCredits();
const saved = fs.existsSync(CREDITS_FILE) ? fs.readFileSync(CREDITS_FILE, 'utf8').replace(/\r\n/g, '\n') : '';
if (saved !== `${JSON.stringify(credits, null, 2)}\n`) errors.push('plantClinicCredits.json is out of date: run node scripts/build-clinic-credits.js');
for (const c of credits.photos) {
  if (!c.source || !c.author || !ALLOWED_LICENCE.test(c.license ?? '')) errors.push(`Credit for ${c.file}: needs a source, an author and an allowed licence (has "${c.license}")`);
}

/** 64-bit difference hashes (plain and mirrored) of every photo, decoded by Chrome. */
async function hashes() {
  if (!CHROME) return null;
  let puppeteer;
  try { puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core'); } catch { return null; }
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const out = new Map();
    for (const [src, f] of files) {
      const h = await page.evaluate(async (b64) => {
        const blob = await (await fetch(`data:image/webp;base64,${b64}`)).blob();
        const bm = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = 9; c.height = 8;
        const g = c.getContext('2d');
        const run = (flip) => {
          // Cutouts are hashed on white, as they are seen (a transparent area would count as black).
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.fillStyle = '#fff';
          g.fillRect(0, 0, 9, 8);
          g.setTransform(flip ? -1 : 1, 0, 0, 1, flip ? 9 : 0, 0);
          g.drawImage(bm, 0, 0, 9, 8);
          const d = g.getImageData(0, 0, 9, 8).data;
          const lum = (i) => d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
          let bits = '';
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += lum(y * 9 + x) > lum(y * 9 + x + 1) ? '1' : '0';
          return bits;
        };
        return [run(false), run(true)];
      }, f.buf.toString('base64'));
      out.set(src, h);
    }
    return out;
  } finally {
    await browser.close();
  }
}
const dist = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };

const hs = await hashes();
if (!hs) notes.push('Chrome or puppeteer-core not found: the near duplicate check was skipped');
else {
  const list = [...hs.entries()];
  let closest = 64;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const d = Math.min(dist(list[i][1][0], list[j][1][0]), dist(list[i][1][0], list[j][1][1]));
      closest = Math.min(closest, d);
      if (d <= LEAF_LIMITS.nearHash) errors.push(`${files.get(list[i][0]).at} and ${files.get(list[j][0]).at}: the photos look nearly the same (hash distance ${d})`);
    }
  }
  notes.push(`closest pair of photos: hash distance ${closest} (near duplicate at ${LEAF_LIMITS.nearHash} or less)`);
}

for (const n of notes) console.log(`note: ${n}`);
if (errors.length) {
  for (const e of errors) console.log(`error: ${e}`);
  console.log(`${errors.length} problem(s) with the Plant Clinic photos.`);
  process.exit(1);
}
console.log(`Plant Clinic photos OK: ${cards.length} cards in ${content.levels.length} levels, ${files.size} different real photos (shelf, leaf, Stem and roots), all credited, every Stem and roots photo one plant.`);
