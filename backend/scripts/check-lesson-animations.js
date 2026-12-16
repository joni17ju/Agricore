/**
 * Checks the "Watch and learn" cards:   npm run check:lesson-animations   (from backend/)
 *
 * Every lesson of the modules in DONE_MODULES has a card. A drawn animation is
 * registered, has 4 to 10 captioned steps of known shapes and is under 15 KB
 * gzip.
 * Every card has a credit, a source, a title, a caption, a text description and
 * an anchor found in its lesson; only the allowed video players are used and
 * they load only after a tap; nothing autoplays; a hosted file needs an open
 * licence, a poster and at most 1.5 MB; no long dashes. Each card must also be
 * in the lesson as a student receives it. Exit code 1 on failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import cards from '../content/animations.js';
import { plainText } from '../content/four-as/helpers.js';
import Lesson from '../models/Lesson.js';
import { cleanMediaAssets, forViewer, isVideoLink } from '../utils/lessonMedia.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const FRONT = path.join(ROOT, 'frontend');
const OPEN_LICENCES = ['CC0', 'Public domain', 'CC BY', 'CC BY-SA'];
const MAX_BYTES = 1.5 * 1024 * 1024;
const FRAME_HOSTS = ["'self'", 'blob:', 'https://www.youtube-nocookie.com', 'https://player.vimeo.com'];
const problems = [];
const fail = (message) => problems.push(message);
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const load = async (file) => (await import(pathToFileURL(path.join(FRONT, 'src', 'data', file)).href)).default;

// Grows as each module gets its animations.
const DONE_MODULES = [1, 2, 3, 4, 5];
const MAX_ANIMATION_GZIP = 15 * 1024;
const ANIM = path.join(FRONT, 'src', 'animations');
const shapes = new Set([...fs.readFileSync(path.join(ANIM, 'draw.jsx'), 'utf8').matchAll(/^  ([a-z]+)(?::|,)/gm)].map((m) => m[1]));
const { ANIMATIONS } = await import(pathToFileURL(path.join(ANIM, 'index.js')).href);
const modules = await load('modules.js');
const lessons = await load('lessons.js');
const ids = new Set();
for (const entry of cards) {
  const { asset } = entry;
  const where = asset.assetId;
  if (ids.has(where)) fail(`${where}: used twice`);
  ids.add(where);
  const animated = Boolean(asset.animationId);
  for (const field of ['title', 'caption', 'description', 'anchor', 'credit', ...(animated ? [] : ['url', 'creditUrl'])]) {
    if (!String(asset[field] ?? '').trim()) fail(`${where}: missing ${field}`);
  }
  const clean = cleanMediaAssets([asset])[0];
  for (const [field, value] of Object.entries(asset)) if (clean[field] !== value) fail(`${where}: ${field} is changed or cut when saved`);
  const module = modules.find((item) => item.moduleNumber === entry.moduleNumber);
  const lesson = lessons.find((item) => item.moduleId === module?._id && item.lessonNumber === entry.lessonNumber);
  if (!lesson || lesson.title !== entry.title) fail(`${where}: no lesson titled "${entry.title}"`);
  else if (!plainText(lesson.contentBody).toLowerCase().includes(asset.anchor.toLowerCase())) fail(`${where}: the anchor words are not in the lesson`);
  if (animated) {
    const file = path.join(ANIM, `${asset.animationId}.js`);
    if (!ANIMATIONS[asset.animationId] || !fs.existsSync(file)) {
      fail(`${where}: animation ${asset.animationId} is not registered or has no file`);
      continue;
    }
    if (zlib.gzipSync(fs.readFileSync(file)).length > MAX_ANIMATION_GZIP) fail(`${where}: animation is over 15 KB gzip`);
    if (/[\u2013\u2014]/.test(fs.readFileSync(file, 'utf8'))) fail(`${where}: animation has a long dash`);
    const { steps = [] } = (await ANIMATIONS[asset.animationId]()).default;
    if (steps.length < 4 || steps.length > 10) fail(`${where}: ${steps.length} steps (4 to 10 is 12 to 30 seconds)`);
    steps.forEach(([caption, items], i) => {
      if (!String(caption ?? '').trim()) fail(`${where}: step ${i + 1} has no caption`);
      const keys = items.map((item) => item[0]);
      if (new Set(keys).size !== keys.length) fail(`${where}: step ${i + 1} uses a key twice`);
      for (const [key, name, x, y] of items) if (!shapes.has(name) || !Number.isFinite(x) || !Number.isFinite(y)) fail(`${where}: step ${i + 1}: bad item ${key}`);
    });
  } else if (isVideoLink(asset.url)) {
    if (!asset.credit.includes(entry.owner)) fail(`${where}: the credit does not name the owner`);
  } else {
    const file = path.join(FRONT, 'public', asset.url);
    if (!OPEN_LICENCES.includes(entry.licence)) fail(`${where}: a hosted file needs an open licence`);
    if (!fs.existsSync(file) || fs.statSync(file).size > MAX_BYTES) fail(`${where}: hosted file missing or over 1.5 MB`);
    if (!fs.existsSync(file.replace(/\.(mp4|webm)$/, '.webp'))) fail(`${where}: hosted file has no poster`);
  }
}

// The student view: the stored lesson, serialized the way the lesson API sends it.
for (const { asset } of cards) {
  const stored = new Lesson({ title: 'x', contentFormat: 'four-a', mediaAssets: cleanMediaAssets([asset]) });
  const sent = JSON.parse(JSON.stringify(forViewer(stored, { role: 'student' })));
  const found = sent.mediaAssets?.find((item) => item.assetId === asset.assetId);
  if (!found) fail(`${asset.assetId}: the student view drops the card`);
  else for (const [field, value] of Object.entries(asset)) if (found[field] !== value) fail(`${asset.assetId}: the student view drops or changes ${field}`);
}

for (const moduleNumber of DONE_MODULES) {
  const module = modules.find((item) => item.moduleNumber === moduleNumber);
  for (const lesson of lessons.filter((item) => item.moduleId === module._id)) {
    if (!cards.some((entry) => entry.moduleNumber === moduleNumber && entry.lessonNumber === lesson.lessonNumber)) fail(`Module ${moduleNumber} lesson ${lesson.lessonNumber} has no video or animation`);
  }
}

const DIR = 'frontend/src/components/common/lesson/';
const animation = read(`${DIR}LessonAnimation.jsx`);
if (!animation.includes('const [playing, setPlaying] = useState(false)') || /autoPlay|setPlaying\(true\)[^\n]*useEffect/.test(animation)) fail('LessonAnimation: it must start paused');
for (const control of ['play', 'previous', 'next', 'replay']) if (!animation.includes(`data-anim="${control}"`)) fail(`LessonAnimation: the ${control} control is missing`);
const card = read(`${DIR}WatchCard.jsx`);
const player = read(`${DIR}YouTubePlayer.jsx`);
const api = read(`${DIR}youtubeApi.js`);
const style = read(`${DIR}watch-card.css`);
if (/\sautoPlay\b/.test(card)) fail('WatchCard: a video may not autoplay');
if (!/\{started \? \(\s*<iframe/.test(card)) fail('WatchCard: a frame must load only after a tap');
if (!/if \(!started\) return undefined;[\s\S]*loadYouTubeApi\(\)/.test(player)) fail('YouTubePlayer: the player must load only after a tap');
if (/ytimg/.test(card + player + api)) fail('nothing may load from YouTube before a tap');
for (const setting of ['controls: 0', 'rel: 0', 'iv_load_policy: 3', 'disablekb: 1', 'playsinline: 1', 'fs: 0', 'enablejsapi: 1']) if (!api.includes(setting)) fail(`youtubeApi: "${setting}" is missing`);
if (!api.includes("'https://www.youtube-nocookie.com'")) fail('YouTube must use the privacy enhanced domain');
if (!player.includes('origin: window.location.origin')) fail('YouTubePlayer: origin must be this site');
for (const needed of ['Replay', 'Mute', 'Captions', 'type="range"', 'Tap to load the video']) if (!player.includes(needed)) fail(`YouTubePlayer: "${needed}" is missing`);
for (const needed of ['What you will see:', 'Open the source', '{item.credit}']) if (!card.includes(needed)) fail(`WatchCard: "${needed}" is missing`);
if (!style.includes('min-height: 48px')) fail('WatchCard: buttons must be 48 px');
for (const rule of style.match(/[^{}]*iframe[^{}]*\{[^}]*\}/g) ?? []) {
  if (/transform|scale|clip|margin|opacity|visibility|pointer-events|(?:top|left)\s*:\s*-|(?:width|height)\s*:\s*(?!100%)[0-9]/.test(rule.slice(rule.indexOf('{')))) fail(`watch-card.css: a rule changes or hides the video frame: ${rule.trim()}`);
}

const headers = JSON.parse(read('frontend/vercel.json')).headers.flatMap((item) => item.headers);
const policy = headers.find((item) => item.key === 'Content-Security-Policy')?.value ?? '';
const hosts = policy.replace(/^frame-src\s+/, '').split(/\s+/);
if (!policy.startsWith('frame-src ') || hosts.join(' ') !== FRAME_HOSTS.join(' ')) fail(`vercel.json: frame-src must be exactly ${FRAME_HOSTS.join(' ')}`);

const files = [
  'backend/content/animations.js',
  'backend/scripts/migrate-lesson-animations.js',
  'backend/scripts/check-lesson-animations.js',
  'frontend/src/components/common/lesson/WatchCard.jsx',
  'frontend/src/components/common/lesson/watch-card.css',
  'frontend/src/components/common/lesson/YouTubePlayer.jsx',
  'frontend/src/components/common/lesson/youtubeApi.js',
  'frontend/src/components/common/lesson/LessonAnimation.jsx',
  'frontend/src/components/common/lesson/lesson-animation.css',
  'frontend/src/animations/draw.jsx',
  'frontend/src/components/instructor/WatchCardEditor.jsx',
  'docs/lesson-animations.md',
];
for (const file of files) if (/[\u2013\u2014]/.test(read(file))) fail(`${file}: has a long dash`);

if (problems.length) {
  console.error(`check:lesson-animations FAILED (${problems.length})`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
const drawnCount = cards.filter((entry) => entry.asset.animationId).length;
console.log(`check:lesson-animations PASS: ${cards.length} cards (${cards.length - drawnCount} videos, ${drawnCount} animations); complete modules: ${DONE_MODULES.join(', ') || 'none yet'}.`);
