/**
 * The Module 3 photos: download, licence check, conversion and credits,
 * driven by frontend/public/images/entomology/module-3/photos-manifest.json.
 *
 * Used by scripts/fetch-entomology-photos.js (and its tests, with a mocked
 * network and image tool). Nothing here runs at import time.
 *
 * Rules (never relaxed): only CC0, public domain (PD, PDM, PD-USGov), CC BY
 * or CC BY-SA; anything NC or ND, or with an unclear licence, is refused.
 * Every photo is re-checked against its source page's licence before it is
 * downloaded, must be at least 1600 px on the long side, and is stored as
 * WebP (1700 px long side, under 350 KB) with a 480 px thumbnail.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { imageSize } from '../../utils/labellingContent.js';

export const UA = 'AgriCore-capstone/1.0 (educational; contact: project owner)';
export const PHOTO_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../../frontend/public/images/entomology/module-3');
export const MIN_LONG_SIDE = 1600;
export const TARGET_LONG_SIDE = 1700;
export const THUMB_LONG_SIDE = 480;
export const MAX_BYTES = 350 * 1024;
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
const strip = (h) => String(h ?? '').replace(/<[^>]+>/g, '').replace(/&(amp|quot|#39|lt|gt|nbsp);/g, (m) => ENTITIES[m]).replace(/\s+/g, ' ').trim();

/** The licence name if it is allowed (CC0, public domain, CC BY, CC BY-SA), otherwise null. */
export function allowedLicence(text) {
  const t = strip(text).toLowerCase();
  if (!t) return null;
  if (/\bnc\b|non-?commercial|\bnd\b|no-?deriv|noderiv|fair use|all rights reserved|copyrighted/.test(t)) return null;
  if (/\bcc0\b|cc-zero|public domain|^pd\b|\bpd-|\bpdm\b|pd-usgov/.test(t)) return strip(text);
  if (/\bcc[ -]by(-sa)?[ -]\d(\.\d)?\b/.test(t)) return strip(text);
  return null;
}

/** A licence name as people write it: "CC BY 3.0 us" becomes "CC BY 3.0 US". */
export function licenceName(text) {
  return strip(text).replace(/^(cc[ -]by(?:-sa)?[ -]\d(?:\.\d)?)[ -]([a-z]{2,3})$/i, (m, base, j) => `${base.toUpperCase()} ${j.toUpperCase()}`);
}

/** Reads the licence, author and size of a Commons file again (the source of truth). */
export async function commonsInfo(title, { fetchImpl = fetch } = {}) {
  const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', titles: title, iiprop: 'url|size|mime|extmetadata', iiurlwidth: '2000' });
  const r = await fetchImpl(`${COMMONS_API}?${params}`, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`Commons answered ${r.status} for ${title}`);
  const j = await r.json();
  const ii = j?.query?.pages?.[0]?.imageinfo?.[0];
  if (!ii) throw new Error(`No file information for ${title}`);
  const meta = ii.extmetadata ?? {};
  return {
    url: ii.url,
    thumb2000: ii.thumburl ?? ii.url,
    width: ii.width,
    height: ii.height,
    mime: ii.mime,
    page: ii.descriptionurl,
    licence: strip(meta.LicenseShortName?.value) || strip(meta.License?.value),
    licenceUrl: strip(meta.LicenseUrl?.value),
    author: strip(meta.Artist?.value),
  };
}

/** The same facts for an iNaturalist photo: research-grade observation, licence, author, size. */
export async function inatInfo(observation, photoId, { fetchImpl = fetch } = {}) {
  const r = await fetchImpl(`https://api.inaturalist.org/v1/observations/${observation}`, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`iNaturalist answered ${r.status} for observation ${observation}`);
  const o = (await r.json())?.results?.[0];
  if (!o) throw new Error(`No observation ${observation}`);
  if (o.quality_grade !== 'research') throw new Error(`observation ${observation} is not research grade`);
  const p = (o.photos ?? []).find((x) => String(x.id) === String(photoId));
  if (!p) throw new Error(`photo ${photoId} is not in observation ${observation}`);
  const codes = { cc0: 'CC0 1.0', 'cc-by': 'CC BY 4.0', 'cc-by-sa': 'CC BY-SA 4.0' };
  const original = String(p.url ?? '').replace(/square|medium|small|large/, 'original');
  return {
    url: original,
    thumb2000: original,
    width: p.original_dimensions?.width ?? 0,
    height: p.original_dimensions?.height ?? 0,
    page: `https://www.inaturalist.org/observations/${observation}`,
    licence: codes[p.license_code] ?? String(p.license_code ?? ''),
    licenceUrl: p.license_code === 'cc0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : p.license_code ? `https://creativecommons.org/licenses/${String(p.license_code).replace(/^cc-/, '')}/4.0/` : '',
    author: strip(p.attribution ?? '').replace(/^\(c\)\s*/i, '').replace(/,\s*some rights reserved.*$/i, '').replace(/,?\s*no rights reserved.*$/i, '').trim() || o.user?.name || o.user?.login || 'Unknown (iNaturalist)',
    taxon: o.taxon?.name ?? '',
  };
}

/** sharp, from this project, from SHARP_DIR (a folder where `npm install sharp` was run), or a clear error. */
export async function loadSharp() {
  try {
    return (await import('sharp')).default;
  } catch {
    const dir = process.env.SHARP_DIR;
    if (dir) return createRequire(path.join(dir, 'package.json'))('sharp');
    throw new Error('The image tool "sharp" is not installed. Install it outside the app, e.g. `npm install --prefix ../tools sharp`, then run with SHARP_DIR=../tools.');
  }
}

/** WebP at the target size, lowering the quality until it fits under the size limit. */
export async function toWebp(sharp, input, longSide, maxBytes, crop = null) {
  // An optional crop (fractions of each edge), e.g. { bottom: 0.25 } to remove a scale bar; noted in the credit.
  if (crop) {
    const meta = await sharp(input).metadata();
    const left = Math.round((crop.left ?? 0) * meta.width);
    const top = Math.round((crop.top ?? 0) * meta.height);
    const width = meta.width - left - Math.round((crop.right ?? 0) * meta.width);
    const height = meta.height - top - Math.round((crop.bottom ?? 0) * meta.height);
    input = await sharp(input).extract({ left, top, width, height }).toBuffer();
  }
  for (const quality of [82, 76, 70, 64, 58]) {
    const out = await sharp(input).rotate().resize({ width: longSide, height: longSide, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
    if (out.length <= maxBytes) return out;
  }
  // Still too big (a very detailed photo): the smallest allowed size, at lower qualities.
  const smallest = Math.min(longSide, MIN_LONG_SIDE);
  let out = null;
  for (const quality of [70, 60, 50, 42, 34]) {
    out = await sharp(input).rotate().resize({ width: smallest, height: smallest, fit: 'inside', withoutEnlargement: true }).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    if (out.length <= maxBytes) return out;
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Downloads the first URL that works (the 2000 px version, then the
 * original). A "too many requests" answer is waited out politely (its
 * Retry-After, or longer each time) before trying again.
 */
async function download(urls, { fetchImpl, delayMs }) {
  let last = 'no address';
  for (const url of urls) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const r = await fetchImpl(url, { headers: { 'User-Agent': UA } });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      last = `download answered ${r.status}`;
      if (r.status !== 429 && r.status < 500) break;
      const wait = Number(r.headers?.get?.('retry-after'));
      await sleep(Number.isFinite(wait) && wait > 0 ? wait * 1000 : Math.max(delayMs, 1) * 10 * (attempt + 1));
    }
  }
  throw new Error(last);
}

/**
 * Downloads the missing photos of the manifest, converts them and writes
 * credits.json. Returns { done, skipped, failed: [{ slug, reason }] }.
 */
export async function fetchPhotos({ manifest, outDir = PHOTO_DIR, cacheDir = path.join(os.tmpdir(), 'agricore-entomology-originals'), fetchImpl = fetch, sharp = null, delayMs = 1500, force = false, log = console.log } = {}) {
  fs.mkdirSync(path.join(outDir, 'thumbs'), { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  const result = { done: [], skipped: [], failed: [] };
  const credits = [];
  let tool = sharp;
  for (const p of manifest.photos ?? []) {
    const file = path.join(outDir, p.file);
    const thumb = path.join(outDir, 'thumbs', p.file);
    try {
      if (!p.file || !(p.title || (p.observation && p.photoId))) throw new Error('the manifest entry needs a file and a Commons title or an iNaturalist observation and photo');
      const inat = p.source === 'iNaturalist';
      const info = inat ? await inatInfo(p.observation, p.photoId, { fetchImpl }) : await commonsInfo(p.title, { fetchImpl });
      const licence = allowedLicence(info.licence) && licenceName(allowedLicence(info.licence));
      if (!licence) throw new Error(`licence not allowed or unclear ("${info.licence || 'none'}")`);
      if (Math.max(info.width, info.height) < MIN_LONG_SIDE) throw new Error(`too small (${info.width}×${info.height})`);
      const credit = { file: p.file, thumb: `thumbs/${p.file}`, species: p.species, scientific: p.scientific ?? '', author: info.author || p.author || 'Unknown', licence, licenceUrl: info.licenceUrl || p.licenceUrl || '', page: info.page || p.page, original: info.url, source: inat ? 'iNaturalist' : 'Wikimedia Commons', ...(p.note ? { changes: p.note } : {}) };
      if (!force && fs.existsSync(file) && fs.existsSync(thumb)) {
        result.skipped.push(p.slug);
        credits.push(credit);
        continue;
      }
      tool ??= await loadSharp();
      const cached = path.join(cacheDir, `${p.slug}${path.extname(new URL(info.thumb2000).pathname) || '.jpg'}`);
      let buf;
      if (fs.existsSync(cached)) buf = fs.readFileSync(cached);
      else {
        await sleep(delayMs);
        buf = await download([info.thumb2000, info.url].filter((u, i, a) => u && a.indexOf(u) === i), { fetchImpl, delayMs });
        fs.writeFileSync(cached, buf);
      }
      const size = imageSize(buf);
      if (size && Math.max(size.width, size.height) < MIN_LONG_SIDE) throw new Error(`the downloaded image is too small (${size.width}×${size.height})`);
      fs.writeFileSync(file, await toWebp(tool, buf, TARGET_LONG_SIDE, MAX_BYTES, p.crop));
      fs.writeFileSync(thumb, await toWebp(tool, buf, THUMB_LONG_SIDE, 60 * 1024, p.crop));
      credits.push(credit);
      result.done.push(p.slug);
      log(`  saved ${p.file} (${licence}, ${credit.author})`);
    } catch (err) {
      result.failed.push({ slug: p.slug, reason: err.message });
      log(`  FAILED ${p.slug}: ${err.message}`);
    }
    await sleep(delayMs);
  }
  fs.writeFileSync(path.join(outDir, 'credits.json'), `${JSON.stringify({ note: 'Photo credits for the Module 3 Pest Identification game (written by backend/scripts/fetch-entomology-photos.js).', photos: credits }, null, 2)}\n`);
  return result;
}

/**
 * Checks the photos folder against the credits and the game data. Returns a
 * list of problems (empty when everything is in order).
 */
export function checkPhotos({ outDir = PHOTO_DIR, specimens = [] } = {}) {
  const problems = [];
  const creditsFile = path.join(outDir, 'credits.json');
  const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, 'utf8')).photos ?? [] : [];
  if (!fs.existsSync(creditsFile)) problems.push('credits.json is missing.');
  const byFile = new Map(credits.map((c) => [c.file, c]));
  for (const c of credits) {
    if (!allowedLicence(c.licence)) problems.push(`${c.file}: licence "${c.licence}" is not allowed.`);
    if (!c.author || !c.page) problems.push(`${c.file}: the credit needs an author and a page.`);
    const file = path.join(outDir, c.file);
    if (!fs.existsSync(file)) {
      problems.push(`${c.file}: the photo is missing.`);
      continue;
    }
    const buf = fs.readFileSync(file);
    const size = imageSize(buf);
    if (!size || Math.max(size.width, size.height) < MIN_LONG_SIDE) problems.push(`${c.file}: must be at least ${MIN_LONG_SIDE} px on the long side (${size ? `${size.width}×${size.height}` : 'unknown size'}).`);
    if (buf.length > MAX_BYTES) problems.push(`${c.file}: ${Math.round(buf.length / 1024)} KB is over ${MAX_BYTES / 1024} KB.`);
    if (!fs.existsSync(path.join(outDir, 'thumbs', c.file))) problems.push(`${c.file}: the 480 px thumbnail is missing.`);
  }
  for (const s of specimens) {
    if (s.photo?.file) {
      if (!byFile.has(s.photo.file)) problems.push(`Specimen "${s.id}" uses ${s.photo.file}, which has no photo or credit.`);
    } else if (!s.illustration) problems.push(`Specimen "${s.id}" has neither a photo nor an illustration.`);
  }
  return problems;
}
