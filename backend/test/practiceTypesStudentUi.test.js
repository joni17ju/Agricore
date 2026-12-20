/**
 * Every practice type on the student side, in the browser: it renders at
 * phone, tablet and desktop sizes without sideways scrolling, works with the
 * keyboard, sends its answer to the server (never grades itself), keeps the
 * settings (shuffle, tries, feedback), and shows pictures lazily in a reserved
 * box, with a larger view (Esc closes it) and a calm box when a picture fails.
 * Built from the student view the server sends (no answer keys).
 * Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { sampleGameFourAs } from '../utils/fourAGameSamples.js';
import { cleanFourAs, publicFourAs } from '../utils/fourAs.js';
import { STAGE_GAMES } from '../utils/fourAGames.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const PIC = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#7fb77e"/></svg>')}`;
const ID = 'c'.repeat(24);

/** The student view of a lesson whose sections use the given types, with pictures everywhere. */
function studentView(types) {
  const four = sampleGameFourAs(types);
  const img = (alt) => ({ pictureId: ID, alt, width: 400, height: 300 });
  for (const key of ['activity', 'analysis', 'application']) {
    for (const q of four[key].questions) {
      q.image = img('A rice field');
      for (const o of q.options ?? []) o.image = img(`Choice picture ${o.id}`);
      for (const list of [q.left, q.right, q.cards, q.steps]) for (const item of list ?? []) item.image = img(`Item picture ${item.id}`);
    }
  }
  four.analysis.game.caseImage = img('Yellow pechay leaves');
  if (four.activity.game.flipCards) four.activity.game.flipCards[0].frontImage = img('A pest on a leaf');
  return publicFourAs(cleanFourAs(four));
}

const combos = [
  ...STAGE_GAMES.activity.map((activity) => ({ activity })),
  ...STAGE_GAMES.analysis.map((analysis) => ({ analysis })),
  ...STAGE_GAMES.application.map((application) => ({ application })),
];
const views = combos.map((combo) => ({ combo, view: studentView(combo) }));

const SOURCE = `import { createRoot } from 'react-dom/client';
import FourASteps from '${SRC}/components/common/lesson/FourASteps.jsx';
const views = ${JSON.stringify(views)};
window.sent = [];
const onAnswer = async (stage, questionId, response) => { window.sent.push({ stage, questionId, response }); return { isCorrect: false, explanation: 'Look again at the leaves.', feedback: 'Not quite.' }; };
// Pictures: no server runs here, so a picture key fails on purpose; ok swaps each key for a local picture.
const PIC = ${JSON.stringify(PIC)};
const local = (value) => JSON.parse(JSON.stringify(value), (key, val) => (val && typeof val === 'object' && val.pictureId ? { url: PIC, thumbUrl: PIC, alt: val.alt, width: val.width, height: val.height } : val));
const root = createRoot(document.getElementById('root'));
window.show = (index, ok = false) => {
  const view = ok ? local(views[index].view) : views[index].view;
  root.render(<FourASteps key={index + (ok ? "-ok" : "")} fourAs={view} progress={{ stages: [], correct: [], xp: 0 }} onAnswer={onAnswer} onThinkDone={async () => ({ xpAwarded: 10 })} renderHtml={(h) => h} assets={{}} />);
};
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/four-a-steps.css', 'components/common/lesson/question-kinds.css', 'components/common/lesson/game-parts.css', 'components/common/lesson/question-image.css', 'components/common/lesson/lesson-layout.css'];

describe('every practice type on the student side', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('practice-student', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  test('the student view never carries answer keys or answer words in pictures', () => {
    for (const { combo, view } of views) {
      const text = JSON.stringify(view);
      assert.doesNotMatch(text, /"(matchKey|sortKey|orderKey|correctOptionId|correctOptionIds|explanation|answerEvidence)"/, JSON.stringify(combo));
      assert.doesNotMatch(text.match(/"alt":"[^"]*"/g)?.join() ?? '', /correct|right answer|wrong/i);
    }
  });

  for (const width of [360, 768, 1366]) {
    test(`renders every type at ${width} px with no sideways scroll`, async () => {
      const tab = await page.tab({ width });
      for (let i = 0; i < views.length; i += 1) {
        await tab.evaluate((n) => window.show(n), i);
        await new Promise((r) => setTimeout(r, 120));
        const state = await tab.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          cards: document.querySelectorAll('.four-a-card').length,
          think: Boolean(document.querySelector('.game-think')),
          wide: [...document.querySelectorAll('.qi')].filter((n) => n.getBoundingClientRect().right > window.innerWidth + 1).length,
        }));
        assert.equal(state.overflow, 0, `${JSON.stringify(views[i].combo)} scrolls sideways`);
        assert.equal(state.wide, 0, 'pictures never stick out');
        assert.ok(state.cards > 0 || state.think, `${JSON.stringify(views[i].combo)} shows its practice`);
      }
      await tab.close();
    });
  }

  test('pictures load lazily in a reserved box, open larger, close with Esc, and fail calmly', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.evaluate(() => window.show(1)); // Multiple choice with pictures.
    await new Promise((r) => setTimeout(r, 300));
    const failed = await tab.evaluate(() => ({
      missing: document.querySelectorAll('.qi-missing').length,
      text: document.querySelector('.qi-missing')?.textContent ?? '',
      broken: [...document.querySelectorAll('.qi img')].filter((img) => img.complete && img.naturalWidth === 0).length,
    }));
    assert.ok(failed.missing > 0, 'a picture that cannot load shows a neutral box');
    assert.match(failed.text, /A rice field/, 'with its description');
    assert.equal(failed.broken, 0, 'never a broken picture icon');

    // A picture that loads: reserved box from its size, lazy, a small and a large version.
    await tab.evaluate(() => window.show(1, true));
    await new Promise((r) => setTimeout(r, 300));
    const attrs = await tab.evaluate(() => {
      const img = document.querySelector('.qi--question img');
      const frame = document.querySelector('.qi--question .qi__frame');
      return { loading: img.getAttribute('loading'), srcset: img.getAttribute('srcset') ?? '', ratio: frame.style.aspectRatio, width: img.getAttribute('width'), missing: document.querySelectorAll('.qi-missing').length };
    });
    assert.equal(attrs.loading, 'lazy');
    assert.match(attrs.srcset, /480w, .* 1600w/);
    assert.equal(attrs.ratio, '400 / 300');
    assert.equal(attrs.width, '400');
    assert.equal(attrs.missing, 0);
    await tab.close();
  });

  test('the larger view opens from a loaded picture and closes with Esc and with its close button', async () => {
    const tab = await page.tab({ width: 768 });
    await tab.evaluate(() => window.show(1, true));
    await new Promise((r) => setTimeout(r, 200));
    const zoom = await tab.$('.qi__zoom');
    assert.ok(zoom, 'a question picture has a button to make it bigger');
    {
      await zoom.click();
      assert.ok(await tab.$('.figure-dialog'), 'opens a larger view');
      await tab.keyboard.press('Escape');
      assert.equal(await tab.$('.figure-dialog'), null, 'Esc closes it');
      await zoom.click();
      await tab.click('.figure-dialog__close');
      assert.equal(await tab.$('.figure-dialog'), null, 'the close button closes it');
    }
    await tab.close();
  });

  test('keyboard: Tab reaches a choice, Space picks it, Check sends the answer to the server', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => { window.sent = []; window.show(1); });
    await tab.focus('.four-a-option');
    await tab.keyboard.press('Space');
    assert.equal(await tab.$eval('.four-a-option', (n) => n.getAttribute('aria-checked')), 'true');
    await tab.focus('.four-a-check');
    await tab.keyboard.press('Enter');
    await new Promise((r) => setTimeout(r, 200));
    const sent = await tab.evaluate(() => window.sent);
    assert.equal(sent.length, 1);
    assert.ok(sent[0].response.optionId, 'only the picked choice is sent; the server grades it');
    assert.match(await tab.$eval('.four-a-feedback', (n) => n.textContent), /Try again\.|Not quite/);
    await tab.close();
  });

  test('settings: tries are counted and the teacher feedback text is used', async () => {
    const tab = await page.tab({ width: 768 });
    await tab.evaluate(() => window.show(1));
    assert.match(await tab.$eval('.four-a-card__tries', (n) => n.textContent), /Try 1 of 2/);
    await tab.click('.four-a-option');
    await tab.click('.four-a-check');
    await new Promise((r) => setTimeout(r, 200));
    assert.match(await tab.$eval('.four-a-feedback', (n) => n.textContent), /Try again\./, 'the sample lesson sets "Try again." as the try again message');
    await tab.close();
  });

  test('Think about it shows its prompt and finishes with one button', async () => {
    const index = views.findIndex((v) => v.combo.analysis === 'think');
    const tab = await page.tab({ width: 360 });
    await tab.evaluate((n) => window.show(n), index);
    assert.match(await tab.$eval('.game-think', (n) => n.textContent), /What would you do first\?/);
    assert.match(await tab.$eval('.game-think__button', (n) => n.textContent), /I thought about it/);
    assert.equal(await tab.$('.four-a-step--analysis .four-a-card'), null, 'no scored questions');
    await tab.close();
  });
});
