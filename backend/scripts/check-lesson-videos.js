/**
 * check:lesson-videos: lists every YouTube video used in the lessons and flags
 * the ones that cannot play inside a lesson (deleted, private, or the owner
 * turned off embedding). Read only: it never changes the database.
 *
 *   npm run check:lesson-videos            the lesson data files (no database)
 *   npm run check:lesson-videos -- --db    the lessons and every lesson version in MONGODB_URI
 *
 * Each id is checked with YouTube's public oEmbed address
 * (https://www.youtube.com/oembed?url=...&format=json): 200 = can be embedded,
 * 401 or 403 = embedding turned off or private, 404 = not found.
 * Exit code 1 when a video is flagged, 2 when the check could not run.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(BACKEND, '..');
const useDb = process.argv.includes('--db');
const ID = '[A-Za-z0-9_-]{11}';

/** Every YouTube id in a piece of text: links, embeds and the editor's video placeholder. */
export function youtubeIds(text) {
  const s = String(text ?? '').replace(/\\"/g, '"');
  const found = new Set();
  const patterns = [
    new RegExp(`youtube(?:-nocookie)?\\.com/(?:watch\\?(?:[^"'\\s]*&)?v=|embed/|shorts/|v/)(${ID})`, 'g'),
    new RegExp(`youtu\\.be/(${ID})`, 'g'),
    new RegExp(`data-video="youtube"[^>]*?data-id="(${ID})"`, 'g'),
    new RegExp(`data-id="(${ID})"[^>]*?data-video="youtube"`, 'g'),
  ];
  for (const re of patterns) for (const m of s.matchAll(re)) found.add(m[1]);
  return [...found];
}

/** What oEmbed says about one id. */
export async function checkVideo(id, fetcher = fetch) {
  const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`;
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(15000) });
    if (res.status === 200) return { ok: true, status: 200, why: 'can be embedded' };
    const why = res.status === 401 || res.status === 403 ? 'embedding turned off or private' : res.status === 404 ? 'not found (deleted or wrong id)' : `answer ${res.status}`;
    return { ok: false, status: res.status, why };
  } catch {
    return { ok: null, status: 0, why: 'no answer from YouTube (network)' };
  }
}

/** Lesson videos from the data files: the Watch and learn cards, then any other link in the content files. */
async function fromFiles() {
  const uses = [];
  const cards = (await import(pathToFileURL(path.join(BACKEND, 'content/animations.js')).href)).default;
  for (const c of cards) for (const id of youtubeIds(`https://www.youtube.com/watch?v=${c.videoId}`)) uses.push({ lesson: `Module ${c.moduleNumber} lesson ${c.lessonNumber}`, title: c.title, id, where: 'Watch and learn card' });
  const seen = new Set(uses.map((u) => u.id));
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const dir of [path.join(BACKEND, 'content'), path.join(ROOT, 'frontend/src/data')]) {
    if (!fs.existsSync(dir)) continue;
    for (const file of walk(dir).filter((f) => /\.(js|json)$/.test(f) && !f.endsWith('animations.js'))) {
      for (const id of youtubeIds(fs.readFileSync(file, 'utf8'))) {
        if (seen.has(id)) continue;
        seen.add(id);
        uses.push({ lesson: path.relative(ROOT, file).replace(/\\/g, '/'), title: '(content file)', id, where: 'file' });
      }
    }
  }
  return uses;
}

/** Lesson videos from the database: each lesson now, and every saved version (read only). */
async function fromDb() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  try {
    const { Lesson, Module } = await import('../models/index.js');
    const { LessonVersion } = await import('../models/ContentVersion.js');
    const modules = new Map((await Module.find().select('moduleNumber').lean()).map((m) => [String(m._id), m.moduleNumber]));
    const lessons = await Lesson.find().select('moduleId lessonNumber title contentBody fourAs mediaAssets').lean();
    const name = new Map(lessons.map((l) => [String(l._id), { lesson: `Module ${modules.get(String(l.moduleId)) ?? '?'} lesson ${l.lessonNumber}`, title: l.title }]));
    const uses = [];
    for (const l of lessons) for (const id of youtubeIds(JSON.stringify({ c: l.contentBody, f: l.fourAs, m: l.mediaAssets }))) uses.push({ ...name.get(String(l._id)), id, where: 'current lesson' });
    for (const v of await LessonVersion.find().select('lessonId versionNumber contentBody fourAs mediaAssets').lean()) {
      for (const id of youtubeIds(JSON.stringify({ c: v.contentBody, f: v.fourAs, m: v.mediaAssets }))) uses.push({ ...(name.get(String(v.lessonId)) ?? { lesson: 'deleted lesson', title: '' }), id, where: `version ${v.versionNumber}` });
    }
    return uses;
  } finally {
    await mongoose.disconnect();
  }
}

async function main() {
  const uses = useDb ? await fromDb() : await fromFiles();
  const ids = [...new Set(uses.map((u) => u.id))];
  const results = new Map();
  for (const id of ids) results.set(id, await checkVideo(id));
  const flagged = uses.filter((u) => results.get(u.id).ok !== true);
  const shown = new Set();
  console.log(`check:lesson-videos (${useDb ? 'database' : 'data files'}): ${ids.length} different videos in ${uses.length} places.`);
  for (const u of uses) {
    const key = `${u.lesson}|${u.id}`;
    if (shown.has(key)) continue;
    shown.add(key);
    const r = results.get(u.id);
    console.log(`${r.ok === true ? 'OK  ' : r.ok === false ? 'FLAG' : '??  '} ${u.lesson} | ${u.title} | ${u.id} | ${r.why}${u.where.startsWith('version') ? ` (${u.where})` : ''}`);
  }
  if (flagged.length) {
    console.log(`\n${new Set(flagged.map((u) => u.id)).size} video(s) cannot play inside a lesson. Replace them with videos that allow embedding.`);
    process.exitCode = flagged.some((u) => results.get(u.id).ok === false) ? 1 : 2;
  } else console.log('Every lesson video can be embedded.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    // Never print a database address or password.
    console.error(`check:lesson-videos could not run: ${String(err.message).replace(/mongodb(\+srv)?:\/\/\S+/g, "<database>")}`);
    process.exitCode = 2;
  });
}
