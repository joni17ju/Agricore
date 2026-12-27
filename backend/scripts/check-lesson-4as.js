/**
 * Checks the 4 A's lesson format:   npm run check:lesson-4as   (from backend/)
 *
 * 1. every lesson in backend/content/four-as has the four sections in order,
 *    with 2 to 3 Activity, 3 to 4 Analysis and 1 to 2 Application cards;
 * 2. every card has a source anchor (a heading or figure of the lesson) and
 *    its evidence quote appears in the lesson text (seed data in frontend/src/data);
 * 3. every Application "Play the mission" level is a real level of that lesson;
 * 4. no answer key reaches the browser: the student view (publicFourAs) has no
 * *    key fields, and no card explanation (the answer text) is in frontend/src or the
 *    built bundle (frontend/dist, when present);
 * 5. lesson XP: each step pays once (the update filter) and a lesson pays 40 at most;
 * 6. old lessons without sections still render (the legacy branch of LessonDocument);
 * 7. no long dashes in the 4 A's files;
 * 8. tap targets in the shared 4 A's styles are at least 48 px with 8 px gaps;
 * 9. the four sections are stacked on one page, in order, each scrolling below
 *    the sticky step bar, showing one question card at a time with 48 px dots.
 * Exit code 1 when anything fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { anchorExists, buildFourAs, hasEvidence, lessonAnchors, plainText } from '../content/four-as/helpers.js';
import { cleanFourAs, cleanQuestions, publicFourAs } from '../utils/fourAs.js';
import { LESSON_STEP_XP, LESSON_XP_CAP } from '../utils/lessonXp.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const FRONT = path.join(ROOT, 'frontend');
const DATA = path.join(FRONT, 'src', 'data');
const CONTENT = path.join(ROOT, 'backend', 'content', 'four-as');
const load = async (file) => (await import(pathToFileURL(file).href)).default;
const problems = [];
const fail = (message) => problems.push(message);

const modules = await load(path.join(DATA, 'modules.js'));
const lessons = await load(path.join(DATA, 'lessons.js'));
const missions = await load(path.join(DATA, 'missions.js'));
const files = fs.readdirSync(CONTENT).filter((name) => /^module-\d+\.js$/.test(name)).sort();
const RANGES = { activity: [2, 3], analysis: [3, 4], application: [1, 2] };
const secretTexts = [];
let cardCount = 0;
let lessonCount = 0;

for (const file of files) {
  const content = await load(path.join(CONTENT, file));
  const module = modules.find((item) => item.moduleNumber === content.moduleNumber);
  if (!module) { fail(`${file}: module ${content.moduleNumber} not in the seed data`); continue; }
  for (const entry of content.lessons) {
    const where = `M${content.moduleNumber} L${entry.lessonNumber}`;
    const lesson = lessons.find((item) => item.moduleId === module._id && item.lessonNumber === entry.lessonNumber);
    if (!lesson || lesson.title !== entry.title) { fail(`${where}: no seed lesson titled "${entry.title}"`); continue; }
    lessonCount += 1;
    const lessonPlain = plainText(lesson.contentBody);
    const anchors = lessonAnchors(lesson.contentBody, lesson.mediaAssets ?? []);
    for (const [stage, [min, max]] of Object.entries(RANGES)) {
      const cards = entry[stage] ?? [];
      if (cards.length < min || cards.length > max) fail(`${where} ${stage}: ${cards.length} cards (expected ${min} to ${max})`);
      for (const card of cards) {
        cardCount += 1;
        if (!card.sourceAnchor || !anchorExists(card.sourceAnchor, anchors)) fail(`${where} ${stage} ${card.id}: source anchor "${card.sourceAnchor}" is not a heading or figure of the lesson`);
        if (!hasEvidence(lessonPlain, card.answerEvidence)) fail(`${where} ${stage} ${card.id}: evidence is not in the lesson text`);
        if (!card.options.some((option) => option.id === card.correctOptionId)) fail(`${where} ${stage} ${card.id}: no correct choice`);
        // An explanation that is plain lesson text is public anyway; only our own wording is a secret.
        if (!hasEvidence(lessonPlain, card.explanation)) secretTexts.push(card.explanation);
      }
    }
    const levels = missions.filter((mission) => mission.lessonId === lesson._id).map((mission) => mission.levelNumber);
    if (entry.missionLevelNumber !== null && entry.missionLevelNumber !== undefined && !levels.includes(entry.missionLevelNumber)) {
      fail(`${where}: Play button level ${entry.missionLevelNumber} is not a level of this lesson (${levels.join(', ') || 'none'})`);
    }
    const { fourAs } = buildFourAs(lesson.contentBody, entry, lesson.mediaAssets ?? []);
    const order = Object.keys(fourAs).join(',');
    if (order !== 'activity,analysis,abstraction,application') fail(`${where}: sections out of order (${order})`);
    let published;
    try {
      published = cleanFourAs(fourAs);
    } catch (error) {
      fail(`${where}: would not publish (${error.message})`);
      continue;
    }
    const view = JSON.stringify(publicFourAs(published));
    for (const key of ['correctOptionId', 'correctOptionIds', 'explanation', 'answerEvidence', 'sourceAnchor', 'feedbackCorrect', 'feedbackIncorrect']) {
      if (view.includes(`"${key}"`)) fail(`${where}: the student view contains ${key}`);
    }
  }
}

// 3b. Visual and game cards (content/four-as/visuals.js): each replaces a card,
// names a real anchor, quotes the lesson, uses the lesson's own terms and only
// the lesson's own pictures, and publishes cleanly.
const visuals = await load(path.join(CONTENT, 'visuals.js'));
const seen = new Set();
for (const entry of visuals) {
  const where = `visuals M${entry.module} L${entry.lesson} ${entry.stage} ${entry.card?.id}`;
  const content = await load(path.join(CONTENT, `module-${entry.module}.js`));
  const seed = content.lessons.find((item) => item.lessonNumber === entry.lesson);
  const module = modules.find((item) => item.moduleNumber === entry.module);
  const lesson = module && lessons.find((item) => item.moduleId === module._id && item.lessonNumber === entry.lesson);
  if (!seed || !lesson) { fail(`${where}: no such lesson`); continue; }
  if (!['activity', 'analysis'].includes(entry.stage)) fail(`${where}: only Activity and Analysis cards change`);
  if (!(seed[entry.stage] ?? []).some((card) => card.id === entry.replaces)) fail(`${where}: replaces "${entry.replaces}", which is not a card of that step`);
  if (entry.removes && !(seed[entry.stage] ?? []).some((card) => card.id === entry.removes)) fail(`${where}: removes "${entry.removes}", which is not a card of that step`);
  if (entry.removes) {
    const left = (seed[entry.stage] ?? []).length - visuals.filter((other) => other.module === entry.module && other.lesson === entry.lesson && other.stage === entry.stage && other.removes).length;
    if (left < RANGES[entry.stage][0]) fail(`${where}: the step would keep only ${left} cards`);
  }
  if (!entry.card) { fail(`${where}: the cards it is built from were not found`); continue; }
  const key = `${entry.module}:${entry.lesson}:${entry.stage}:${entry.replaces}`;
  if (seen.has(key)) fail(`${where}: replaces the same card twice (the card count would change)`);
  seen.add(key);
  const card = entry.card ?? {};
  const lessonPlain = plainText(lesson.contentBody);
  const anchors = lessonAnchors(lesson.contentBody, lesson.mediaAssets ?? []);
  if (!card.sourceAnchor || !anchorExists(card.sourceAnchor, anchors)) fail(`${where}: source anchor "${card.sourceAnchor}" is not a heading or figure of the lesson`);
  if (!hasEvidence(lessonPlain, card.answerEvidence)) fail(`${where}: evidence is not in the lesson text`);
  const terms = [...(card.left ?? []), ...(card.cards ?? []), ...(card.steps ?? [])].map((item) => item.text).filter(Boolean);
  for (const term of terms) if (!lessonPlain.toLowerCase().includes(term.toLowerCase())) fail(`${where}: "${term}" is not a term of the lesson text`);
  const pictures = [card.picture?.assetId, ...(card.options ?? []).map((o) => o.assetId), ...[...(card.left ?? []), ...(card.right ?? []), ...(card.cards ?? []), ...(card.steps ?? [])].map((i) => i.assetId)].filter(Boolean);
  for (const id of pictures) if (!(lesson.mediaAssets ?? []).some((asset) => asset.assetId === id && asset.type === 'image')) fail(`${where}: picture "${id}" is not an image of the lesson`);
  if (/[\u2013\u2014]/.test(JSON.stringify(card))) fail(`${where}: long dash`);
  try {
    const [clean] = cleanQuestions([card], entry.stage);
    if (clean.kind !== 'spot' && clean.kind !== 'picture-choice' && clean.kind && !clean.explanation) fail(`${where}: no explanation`);
  } catch (error) {
    fail(`${where}: would not publish (${error.message})`);
  }
  if (!hasEvidence(lessonPlain, card.explanation)) secretTexts.push(card.explanation);
}

// 4. No answer key text in the client source or bundle.
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) walk(full, out);
    else if (/\.(js|jsx|mjs|json|html)$/.test(item.name)) out.push(full);
  }
  return out;
}
const clientFiles = [...walk(path.join(FRONT, 'src')), ...walk(path.join(FRONT, 'dist'))];
const secrets = [...new Set(secretTexts.filter((text) => text && text.length > 30))];
for (const file of clientFiles) {
  const text = fs.readFileSync(file, 'utf8');
  if (/content[\\/]four-as/.test(text)) fail(`${path.relative(ROOT, file)} imports the 4 A's answer content`);
  const hit = secrets.find((secret) => text.includes(secret));
  if (hit) fail(`${path.relative(ROOT, file)} contains answer text: "${hit.slice(0, 60)}"`);
}

// 5. XP rules.
const total = Object.values(LESSON_STEP_XP).reduce((sum, xp) => sum + xp, 0);
if (total > LESSON_XP_CAP || LESSON_XP_CAP > 40) fail(`lesson XP adds up to ${total} (cap ${LESSON_XP_CAP}); must be 40 at most`);
const xpSource = fs.readFileSync(path.join(ROOT, 'backend', 'utils', 'lessonXp.js'), 'utf8');
if (!/fourAStages: \{ \$ne: step \}/.test(xpSource) || !/LESSON_XP_CAP - xp/.test(xpSource)) fail('lessonXp.js: the once-per-step or cap filter is missing');

// 6. Old lessons still render.
const doc = fs.readFileSync(path.join(FRONT, 'src', 'components', 'common', 'lesson', 'LessonDocument.jsx'), 'utf8');
if (!doc.includes('<div className="rich-text lesson-prose">{content}</div>')) fail('LessonDocument.jsx: the legacy lesson branch is missing');

// 7. No long dashes in the 4 A's files (comments included).
const own = [
  ...walk(CONTENT),
  path.join(ROOT, 'backend', 'utils', 'lessonXp.js'),
  path.join(ROOT, 'backend', 'scripts', 'migrate-lessons-4as.js'),
  path.join(FRONT, 'src', 'components', 'common', 'lesson', 'FourASteps.jsx'),
  path.join(FRONT, 'src', 'components', 'common', 'lesson', 'four-a-steps.css'),
  path.join(ROOT, 'docs', 'lesson-4as-review.md'),
];
for (const file of own) {
  if (fs.existsSync(file) && /[–—]/.test(fs.readFileSync(file, 'utf8'))) fail(`${path.relative(ROOT, file)} has a long dash`);
}

// 4b. The game keys are never named in the client, and no card needs dragging.
for (const file of clientFiles) {
  const body = fs.readFileSync(file, 'utf8');
  for (const name of ['matchKey', 'sortKey', 'orderKey', 'spotRegions']) if (body.includes(name)) fail(`${path.relative(ROOT, file)}: names ${name} (an answer key)`);
}
const kindsJsx = fs.readFileSync(path.join(FRONT, 'src', 'components', 'common', 'lesson', 'QuestionKinds.jsx'), 'utf8');
if (/onDrag|draggable=\{?["']?true|draggable(?!=)/.test(kindsJsx.replace(/draggable="false"/g, ''))) fail('QuestionKinds.jsx: no card may need dragging');
const kindsCss = fs.readFileSync(path.join(FRONT, 'src', 'components', 'common', 'lesson', 'question-kinds.css'), 'utf8');
for (const rule of ['.qk-item {', '.qk-pic__label {', '.qk-group__head {', '.qk-picture__zoom {']) {
  const body = kindsCss.slice(kindsCss.indexOf(rule), kindsCss.indexOf('}', kindsCss.indexOf(rule)));
  if (!/min-height: 48px/.test(body)) fail(`question-kinds.css: ${rule.replace(' {', '')} needs a 48px tap target`);
}

// 8. Tap targets.
const css = fs.readFileSync(path.join(FRONT, 'src', 'components', 'common', 'lesson', 'four-a-steps.css'), 'utf8');
const px = (value) => (value.endsWith('rem') ? parseFloat(value) * 16 : parseFloat(value));
const target = /--four-a-target:\s*([\d.]+(?:px|rem))/.exec(css);
if (!target || px(target[1]) < 48) fail('four-a-steps.css: --four-a-target must be at least 48px');
for (const selector of ['.four-a-option', '.four-a-stepbar__step']) {
  const block = new RegExp(`\\n${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const minHeight = /min-height:\s*([^;]+);/.exec(block)?.[1]?.trim() ?? '';
  const value = minHeight === 'var(--four-a-target)' ? px(target?.[1] ?? '0') : px(minHeight);
  if (!(value >= 48)) fail(`four-a-steps.css: ${selector} min-height is ${minHeight || 'missing'} (needs 48px)`);
}
for (const selector of ['.four-a-card__options', '.four-a-stepbar ol', '.four-a-card__actions']) {
  const block = new RegExp(`\\n${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const gap = /gap:\s*([\d.]+(?:px|rem))/.exec(block)?.[1];
  if (!gap || px(gap) < 8) fail(`four-a-steps.css: ${selector} gap must be at least 8px`);
}
if (!/\.four-a-steps \.btn[\s\S]*?min-height: var\(--four-a-target\)/.test(css)) fail('four-a-steps.css: buttons inside the steps must be 48px high');

// 9. One continuous page.
const steps = fs.readFileSync(path.join(FRONT, 'src', 'components', 'common', 'lesson', 'FourASteps.jsx'), 'utf8');
if (!/STAGE_KEYS\.map\(\(key\) => \{[\s\S]*?<section key=\{key\} id=\{key\}/.test(steps)) fail('FourASteps.jsx: all four sections must render on one page');
const stageOrder = fs.readFileSync(path.join(FRONT, 'src', 'constants', 'fourAs.js'), 'utf8').match(/key: '(activity|analysis|abstraction|application)'/g)?.map((hit) => hit.slice(6, -1)).join(',');
if (stageOrder !== 'activity,analysis,abstraction,application') fail(`constants/fourAs.js: sections out of order (${stageOrder})`);
if (!/\.four-a-steps \.four-a-step,[\s\S]*?scroll-margin-top:/.test(css)) fail('four-a-steps.css: sections need scroll-margin-top below the step bar');
if (/\.four-a-stepbar__label[^}]*text-overflow/.test(css)) fail('four-a-steps.css: step names must not be truncated');
const pager = fs.readFileSync(path.join(FRONT, 'src', 'components', 'common', 'lesson', 'QuestionPager.jsx'), 'utf8');
if (!/<QuestionPager[\s\S]*?<QuestionCard/.test(steps)) fail('FourASteps.jsx: question cards must be shown through QuestionPager');
if (!/\.four-a-pager__slide \{[^}]*display: none/.test(css)) fail('four-a-steps.css: only the current question card may be visible');
// The dots are a shortcut (Back and Next are the main way): a tap area of at least 24 by 32px each.
if (!/\.four-a-dot \{[^}]*width: (2[4-9]|[3-9]\d)px;[^}]*height: (3[2-9]|[4-9]\d)px/.test(css)) fail('four-a-steps.css: each dot needs a tap area of at least 24 by 32px');
if (!/\.four-a-card__back/.test(css) || !pager.includes("'Next'") || !pager.includes('>Back</Button>')) fail('QuestionPager.jsx: Back and Next must stay (in the card, beside Check)');
if (/[–—]/.test(pager)) fail('QuestionPager.jsx has a long dash');

// 10. Game editor types (utils/fourAGames.js): a sample of every type publishes and
// reaches students without a key; a broken game cannot be published.
{
  const { STAGE_GAMES } = await import('../utils/fourAGames.js');
  const { sampleGameFourAs } = await import('../utils/fourAGameSamples.js');
  const combos = [
    ...STAGE_GAMES.activity.map((activity) => ({ activity })),
    ...STAGE_GAMES.analysis.map((analysis) => ({ analysis })),
    ...STAGE_GAMES.application.map((application) => ({ application })),
  ];
  for (const combo of combos) {
    let published;
    try {
      published = cleanFourAs(sampleGameFourAs(combo));
    } catch (error) {
      fail(`game ${JSON.stringify(combo)}: would not publish (${error.message})`);
      continue;
    }
    const view = JSON.stringify(publicFourAs(published));
    for (const key of ['correctOptionId', 'matchKey', 'sortKey', 'orderKey', 'explanation', '"feedback"']) {
      if (view.includes(key.startsWith('"') ? key : `"${key}"`)) fail(`game ${JSON.stringify(combo)}: the student view contains ${key}`);
    }
    if (!/"gameType"/.test(view)) fail(`game ${JSON.stringify(combo)}: the student view lost the practice type`);
  }
  const broken = sampleGameFourAs({ activity: 'match' });
  broken.activity.questions[0].left = broken.activity.questions[0].left.slice(0, 1);
  try {
    cleanFourAs(broken);
    fail('game: a match game with 1 pair was accepted');
  } catch { /* refused, as it should be */ }
}

console.log(`4 A's: ${lessonCount} lessons, ${cardCount} cards, ${clientFiles.length} client files scanned.`);
for (const message of problems) console.log(`  FAIL ${message}`);
console.log(problems.length ? `${problems.length} problem(s).` : 'All 4 A\'s checks passed.');
process.exit(problems.length ? 1 : 0);
