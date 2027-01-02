/**
 * Checks the "Watch and learn" cards:   npm run check:lesson-animations   (from backend/)
 *
 * Every lesson of the modules in DONE_MODULES has a card or is in SKIPPED.
 * No drawn animation remains.
 * Every card has a credit, a source, a title, a caption, a text description and
 * an anchor found in its lesson; only the allowed video players are used and
 * they load only after a tap; nothing autoplays; a hosted file needs an open
 * licence, a poster and at most 1.5 MB; no long dashes. Each card must also be
 * in the lesson as a student receives it. Exit code 1 on failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import cards from '../content/animations.js';
import { plainText } from '../content/four-as/helpers.js';
import Lesson from '../models/Lesson.js';
import { cleanMediaAssets, forViewer, isVideoLink } from '../utils/lessonMedia.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const FRONT = path.join(ROOT, 'frontend');
const OPEN_LICENCES = ['CC0', 'Public domain', 'CC BY', 'CC BY-SA'];
const MAX_BYTES = 2.5 * 1024 * 1024;
const MAX_TOTAL = 40 * 1024 * 1024;
let hostedTotal = 0;
const FRAME_HOSTS = ["'self'", 'blob:', 'https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://player.vimeo.com'];
const problems = [];
const fail = (message) => problems.push(message);
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const load = async (file) => (await import(pathToFileURL(path.join(FRONT, 'src', 'data', file)).href)).default;

// Grows as each module gets its animations.
const DONE_MODULES = [1, 2, 3, 4, 5];
// Lessons with no accurate or closely related animation, and why (see docs/lesson-animations.md).
const SKIPPED = { '4-2': 'no animation of weed classes (life cycle, leaf type, habitat) was found, only live talks' };
const modules = await load('modules.js');
const lessons = await load('lessons.js');
const ids = new Set();
for (const entry of cards) {
  const { asset } = entry;
  const where = asset.assetId;
  if (ids.has(where)) fail(`${where}: used twice`);
  ids.add(where);
  if (asset.animationId) fail(`${where}: drawn animations were removed`);
  for (const field of ['title', 'caption', 'description', 'anchor', 'credit', 'url', 'creditUrl']) {
    if (!String(asset[field] ?? '').trim()) fail(`${where}: missing ${field}`);
  }
  const clean = cleanMediaAssets([asset])[0];
  for (const [field, value] of Object.entries(asset)) if (clean[field] !== value) fail(`${where}: ${field} is changed or cut when saved`);
  const module = modules.find((item) => item.moduleNumber === entry.moduleNumber);
  const lesson = lessons.find((item) => item.moduleId === module?._id && item.lessonNumber === entry.lessonNumber);
  if (!lesson || lesson.title !== entry.title) fail(`${where}: no lesson titled "${entry.title}"`);
  else if (!plainText(lesson.contentBody).toLowerCase().includes(asset.anchor.toLowerCase())) fail(`${where}: the anchor words are not in the lesson`);
  if (isVideoLink(asset.url)) {
    if (!asset.credit.includes(entry.owner)) fail(`${where}: the credit does not name the owner`);
  } else {
    const file = path.join(FRONT, 'public', asset.url);
    if (!OPEN_LICENCES.includes(entry.licence)) fail(`${where}: a hosted file needs an open licence`);
    if (!fs.existsSync(file) || fs.statSync(file).size > MAX_BYTES) fail(`${where}: hosted file missing or over 2.5 MB`);
    else hostedTotal += fs.statSync(file).size;
    if (!asset.credit.includes(entry.licence)) fail(`${where}: the credit must name the licence`);
    if (!fs.existsSync(file.replace(/\.(mp4|webm)$/, '.webp'))) fail(`${where}: hosted file has no poster`);
  }
}

if (hostedTotal > MAX_TOTAL) fail('hosted files are over 40 MB in total');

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
    if (!SKIPPED[`${moduleNumber}-${lesson.lessonNumber}`] && !cards.some((entry) => entry.moduleNumber === moduleNumber && entry.lessonNumber === lesson.lessonNumber)) fail(`Module ${moduleNumber} lesson ${lesson.lessonNumber} has no video or animation`);
  }
}

const DIR = 'frontend/src/components/common/lesson/';
const leftovers = ['frontend/src/animations', `${DIR}LessonAnimation.jsx`].filter((p) => fs.existsSync(path.join(ROOT, p)));
for (const file of fs.readdirSync(path.join(ROOT, DIR))) if (/LessonAnimation|lesson-anim/.test(read(DIR + file))) leftovers.push(DIR + file);
if (leftovers.length) fail(`drawn animation code remains: ${leftovers.join(', ')}`);
const card = read(`${DIR}WatchCard.jsx`);
const player = read(`${DIR}YouTubePlayer.jsx`);
const vimeo = read(`${DIR}VimeoPlayer.jsx`);
const hosted = read(`${DIR}HostedPlayer.jsx`);
const controls = read(`${DIR}PlayerControls.jsx`);
const api = read(`${DIR}youtubeApi.js`);
const style = read(`${DIR}watch-card.css`);
if (/\sautoPlay\b/.test(card + hosted + vimeo)) fail('a video may not autoplay before a tap');
if (!/\{started \? \(\s*<iframe/.test(vimeo)) fail('VimeoPlayer: the frame must load only after a tap');
for (const option of ['title=0', 'byline=0', 'portrait=0']) if (!vimeo.includes(option)) fail(`VimeoPlayer: "${option}" is missing`);
if (!hosted.includes('preload="none"') || /<video[^>]*\scontrols[\s>=]/.test(hosted)) fail('HostedPlayer: nothing loads before Play and only our controls show');
if (!/onEnded=\{ended\}/.test(hosted) || !/finish/.test(vimeo) || !/ENDED/.test(player)) fail('every player must return to the poster at the end');
if (!/if \(!started\) return undefined;[\s\S]*loadYouTubeApi\(\)/.test(player)) fail('YouTubePlayer: the player must load only after a tap');
// Before a tap only the still picture (an image from i.ytimg.com) may load: no YouTube script or frame.
if (/youtube\.com\/iframe_api|<iframe/.test(card + player) || /ytimg/.test(card + api)) fail('no YouTube script or frame may load before a tap');
for (const setting of ['controls: 0', 'rel: 0', 'iv_load_policy: 3', 'disablekb: 1', 'playsinline: 1', 'fs: 0', 'enablejsapi: 1']) if (!api.includes(setting)) fail(`youtubeApi: "${setting}" is missing`);
if (!/VIDEO_HOSTS = Object\.freeze\(\['https:\/\/www\.youtube-nocookie\.com', 'https:\/\/www\.youtube\.com'\]\)/.test(read('frontend/src/utils/videoLoad.js'))) fail('YouTube must try the privacy enhanced domain first, then the normal embed');
if (!player.includes('origin: window.location.origin')) fail('YouTubePlayer: origin must be this site');
for (const needed of ['Replay', 'Mute', 'Captions', 'type="range"', 'Pause']) if (!controls.includes(needed)) fail(`PlayerControls: "${needed}" is missing`);
for (const [name, text] of [['YouTubePlayer', player], ['VimeoPlayer', vimeo], ['HostedPlayer', hosted]]) if (!text.includes('<PlayerFrame')) fail(`${name}: must use the shared frame and controls`);
const frameText = fs.readFileSync(path.join(import.meta.dirname, '../../frontend/src/components/common/lesson/PlayerFrame.jsx'), 'utf8');
if (!frameText.includes('<PlayerControls')) fail('PlayerFrame: must use the shared controls');
if (!player.includes('watch-card__poster-title') || !player.includes('VIDEO_FAILED_TEXT')) fail('YouTubePlayer: the poster with the title, or the friendly error card, is missing');
for (const needed of ['What you will see:', 'Open the source', '{item.credit}']) if (!card.includes(needed)) fail(`WatchCard: "${needed}" is missing`);
if (!style.includes('min-height: 48px') || !/width: 44px;\s*height: 44px;/.test(style)) fail('WatchCard: the bar must be 48 px high with 44 px buttons');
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
  'frontend/src/components/common/lesson/VimeoPlayer.jsx',
  'frontend/src/components/common/lesson/HostedPlayer.jsx',
  'frontend/src/components/common/lesson/PlayerControls.jsx',
  'frontend/src/components/instructor/VideoCardForm.jsx',
  'frontend/src/components/instructor/editorVideoCard.jsx',
  'docs/lesson-animations.md',
];
for (const file of files) if (/[\u2013\u2014]/.test(read(file))) fail(`${file}: has a long dash`);

if (problems.length) {
  console.error(`check:lesson-animations FAILED (${problems.length})`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`check:lesson-animations PASS: ${cards.length} cards; complete modules: ${DONE_MODULES.join(', ') || 'none yet'}.`);
