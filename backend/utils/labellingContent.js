/**
 * Reads photo-labelling content from frontend/public/images/labelling/<module>/
 * (used by scripts only: the checker and the install script; never by the API).
 *
 * A module folder holds:
 *   missions.json          which rounds make up each mission (see docs/photo-labelling.md)
 *   <round-id>.json        one round: title, intro, photo, credit, license, labels, decoys, status
 *   <round-id>.jpg|webp    the photo (named in the round file's "photo")
 *
 * A round is "ready" only when its photo exists, its status is "ready" (the
 * Calibrate tool sets it once the points are placed on the real photo) and it
 * passes the same validation the server uses.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLabellingScenario } from './photoLabelling.js';

export const LABELLING_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/public/images/labelling');
export const MAX_IMAGE_BYTES = 400 * 1024;
export const STATES = Object.freeze({ READY: 'ready', PENDING: 'pending photo', CALIBRATE: 'needs calibration', INVALID: 'invalid' });

/** Width and height from a JPEG, PNG or WebP header (null if unknown). */
export function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

/** JSON files in a module folder that are not rounds. */
const NOT_ROUNDS = ['missions.json', 'credits.json'];

/**
 * Licences a photo may have: public domain, CC0, CC BY or CC BY-SA (any
 * version). Never NC (non-commercial), ND (no changes) or "all rights reserved".
 */
export function isAllowedLicence(name) {
  const s = String(name ?? '').trim().toLowerCase();
  if (!s || /\b(nc|nd)\b|non-?commercial|no ?deriv|all rights/.test(s)) return false;
  return /^(cc0|public domain|cc by(-sa)?( \d(\.\d)?)?|public domain mark( \d\.\d)?)$/.test(s);
}

/** credits.json: one entry per photo file (author, source, licence). */
function readCredits(dir, problems) {
  const file = path.join(dir, 'credits.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    problems.push(`credits.json is not valid JSON (${e.message}).`);
    return null;
  }
}

/** Why a photo's credit entry is not good enough (empty list when it is). */
function licenceProblems(credits, photo) {
  if (!credits) return [];
  const c = credits[photo];
  if (!c) return [`credits.json has no entry for ${photo} (who took it, where it is from, its licence).`];
  const out = [];
  for (const k of ['author', 'source', 'license', 'licenseUrl', 'original']) if (!c[k]) out.push(`credits.json: ${photo} needs "${k}".`);
  if (c.license && !isAllowedLicence(c.license)) out.push(`credits.json: ${photo} has the licence "${c.license}"; only CC0, public domain, CC BY or CC BY-SA are allowed.`);
  return out;
}

/**
 * Points closer than 8% of the photo's long side: their pins would sit on top
 * of each other under a finger on a phone.
 */
export function crowdedPoints(labels, { width, height }) {
  const list = Array.isArray(labels) ? labels : [];
  const long = Math.max(width, height);
  const out = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    const d = Math.hypot(((a.x - b.x) * width) / 100, ((a.y - b.y) * height) / 100);
    if (d < 0.08 * long) out.push(`The points "${a.text}" and "${b.text}" are very close; move them apart so a finger can tell them apart.`);
  }));
  return out;
}

/** Everything about one module folder: its missions and the state of every round. */
export function loadLabellingModule(slug, root = LABELLING_ROOT) {
  const dir = path.join(root, slug);
  const out = { slug, dir, manifest: null, problems: [], rounds: {} };
  if (!fs.existsSync(dir)) {
    out.problems.push(`The folder ${dir} does not exist.`);
    return out;
  }
  try {
    out.manifest = JSON.parse(fs.readFileSync(path.join(dir, 'missions.json'), 'utf8'));
  } catch (e) {
    out.problems.push(`missions.json is missing or not valid JSON (${e.message}).`);
  }
  out.credits = readCredits(dir, out.problems);
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !NOT_ROUNDS.includes(f)).sort()) {
    const id = file.replace(/\.json$/, '');
    const info = { id, file, state: STATES.INVALID, problems: [], warnings: [], data: null, image: null };
    out.rounds[id] = info;
    let data;
    try {
      data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    } catch (e) {
      info.problems.push(`Not valid JSON: ${e.message}`);
      continue;
    }
    info.data = data;
    if (data.id !== id) info.problems.push(`"id" is "${data.id}" but the file is ${file}: they must match.`);
    const photo = typeof data.photo === 'string' ? data.photo : '';
    if (!/^[a-z0-9-]+\.(jpe?g|webp|png)$/i.test(photo)) info.problems.push('"photo" must be a file name like name.jpg or name.webp (lowercase letters, digits and dashes).');
    const imgPath = path.join(dir, photo);
    if (photo && fs.existsSync(imgPath)) {
      const buf = fs.readFileSync(imgPath);
      const size = imageSize(buf);
      info.image = { path: imgPath, bytes: buf.length, ...size };
      if (buf.length > MAX_IMAGE_BYTES) info.warnings.push(`The photo is ${Math.round(buf.length / 1024)} KB; aim for under 400 KB.`);
      if (size && Math.max(size.width, size.height) > 2400) info.warnings.push(`The photo is ${size.width}×${size.height}; about 1600 px on the long side is enough.`);
      if (size && Math.max(size.width, size.height) < 800) info.warnings.push(`The photo is only ${size.width}×${size.height}; labels may be hard to see.`);
      if (!size) info.warnings.push('Could not read the photo size (is it a real JPG, WebP or PNG?).');
    }
    const round = toRound(slug, data, info.image);
    const { errors, warnings } = validateLabellingScenario({ rounds: [round] });
    info.problems.push(...errors.map((e) => e.message));
    info.warnings.push(...warnings.filter((w) => w.path !== 'rounds' && !w.path.endsWith('.credit')).map((w) => w.message));
    // Credits matter once there is a photo to credit.
    if (info.image && !data.credit) info.warnings.push('No photo credit yet (who took the photo).');
    if (info.image && !data.license) info.warnings.push('No license yet (for example "CC BY 4.0" or "Used with permission").');
    if (info.image) info.problems.push(...licenceProblems(out.credits, photo));
    if (info.image?.width) info.warnings.push(...crowdedPoints(data.labels, info.image));
    if (info.problems.length) info.state = STATES.INVALID;
    else if (!info.image) info.state = STATES.PENDING;
    else if (data.status !== 'ready') info.state = STATES.CALIBRATE;
    else info.state = STATES.READY;
    if (info.image && data.status === 'pending photo') info.warnings.push('The photo is here: place the points with the Calibrate tool, then set "status": "ready".');
  }
  return out;
}

/**
 * A round file as it goes into scenarioData. The photo's width and height go
 * with it so the game can keep the right space for the photo before it loads.
 */
export function toRound(slug, data, image = null) {
  return {
    id: data.id,
    title: data.title,
    intro: data.intro ?? '',
    image: `/images/labelling/${slug}/${data.photo}`,
    ...(image?.width && image?.height ? { width: image.width, height: image.height } : {}),
    credit: data.credit ?? '',
    license: data.license ?? '',
    labels: Array.isArray(data.labels) ? data.labels : [],
    decoys: Array.isArray(data.decoys) ? data.decoys : [],
  };
}

/**
 * What one mission in missions.json would become: its ready rounds (at most
 * 6, in the listed order), the rounds still waiting, and the scenarioData if
 * it has at least `minRounds` ready rounds (otherwise null: leave it as it is).
 */
export function buildLabellingMission(mod, entry, { minRounds = 3 } = {}) {
  const listed = Array.isArray(entry.rounds) ? entry.rounds : [];
  const ready = listed.filter((id) => mod.rounds[id]?.state === STATES.READY).slice(0, 6);
  const waiting = listed.filter((id) => !ready.includes(id)).map((id) => ({ id, state: mod.rounds[id]?.state ?? 'missing round file' }));
  if (ready.length < minRounds) return { ready, waiting, scenarioData: null };
  const scenarioData = {
    title: entry.title,
    instructions: entry.instructions ?? 'Drag each word card to the right box, then press Check.',
    activityName: entry.title,
    subtitle: 'Labelling Activity',
    triesPerRound: entry.triesPerRound ?? 3,
    hintsPerRound: entry.hintsPerRound ?? 2,
    rounds: ready.map((id) => toRound(mod.slug, mod.rounds[id].data, mod.rounds[id].image)),
  };
  const { errors } = validateLabellingScenario(scenarioData);
  if (errors.length) return { ready, waiting, scenarioData: null, errors };
  return { ready, waiting, scenarioData };
}
