/**
 * The 4 A's lesson as one continuous page, in headless Chrome with the real
 * component and CSS: four sections stacked in order, a step bar that scrolls
 * to each one, checks on finished sections, answers kept while scrolling, the
 * Abstraction end trigger, and old lessons as before.
 * Skipped when Chrome is not installed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const css = (rel) => fs.readFileSync(path.join(FRONTEND, 'src', rel), 'utf8');
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/lesson.css', 'components/common/lesson/lesson-layout.css', 'components/common/lesson/four-a-steps.css'];
const ORIGIN = 'http://agricore.test/lesson';

let html;
let browser;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'four-a-scroll-entry.jsx');
  fs.writeFileSync(entry, `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import LessonDocument, { LessonFooter } from '${SRC}/components/common/lesson/LessonDocument.jsx';
const card = (id) => ({ id, heading: 'Card ' + id, prompt: 'Pick one.', options: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }] });
const text = (word, n) => Array.from({ length: n }, () => '<p>' + (word + ' ').repeat(40) + '</p>').join('');
const fourAs = {
  activity: { contentBody: '<p>Warm up.</p>', questions: [card('x1')] },
  // Activity has one question (no dots); Analysis and Application are paged.
  analysis: { contentBody: '<p>Look closely.</p>', questions: [card('n1'), card('n2')] },
  abstraction: { contentBody: '<h2>Main idea</h2>' + text('crop', 8) + '<h2>More</h2>' + text('pest', 8) + '<h2>References</h2><ul><li>A book.</li></ul>', questions: [] },
  application: { contentBody: '<p>Use it.</p>', questions: [card('p1'), card('p2')] },
};
window.reads = 0;
const stages = ['activity'];
const progress = () => ({ stages: [...stages], correct: [], xp: stages.length * 5 });
const answer = async (stage, id, response) => {
  const right = response.optionId === 'a';
  if (right && stage === 'application') stages.push(stage);
  return { isCorrect: right, explanation: 'Because of the lesson.', xpAwarded: right ? 10 : 0, progress: progress() };
};
const legacy = location.search === '?legacy';
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <LessonDocument kicker="Module 1" title="Test lesson"
      html={legacy ? '<h2>Old heading</h2><p>Old lesson text.</p>' : ''}
      playMission={{ to: '/play', label: 'Level 1: Test', locked: false, hint: 'Practice.', status: location.search.slice(1) || 'not-played' }}
      footer={<LessonFooter previous={null} next={{ to: '/next', title: 'Next' }} action={<a className="btn" href="/student/modules/m1/mission">Open the module mission</a>} />}
      fourAs={legacy ? null : fourAs}
      fourAProgress={progress()}
      onQuestionAnswer={answer}
      onReadEnd={async () => { window.reads += 1; stages.push('abstraction'); return { xpAwarded: 5, progress: progress() }; }} />
  </MemoryRouter>,
);
`);
  const out = path.join(os.tmpdir(), `agricore-four-a-scroll-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '""', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  const script = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  const styles = SHEETS.map((f) => `<style>${css(f)}</style>`).join('\n');
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles}<style>body { padding-inline: 16px; }</style></head><body><div id="root"></div><script>${script.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => browser?.close());

async function open(width = 1366, suffix = '') {
  const tab = await browser.newPage();
  await tab.setViewport({ width, height: width < 500 ? 780 : 900 });
  await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await tab.setRequestInterception(true);
  tab.on('request', (request) => request.respond({ status: 200, contentType: 'text/html', body: html }));
  await tab.goto(ORIGIN + suffix, { waitUntil: 'load' });
  await tab.waitForSelector('.lesson-sheet');
  return tab;
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const step = (n) => `.four-a-stepbar li:nth-child(${n}) button`;
const current = (tab) => tab.$eval('[aria-current="step"] .four-a-stepbar__label', (el) => el.textContent);

describe('4 A\'s lesson on one page', { skip: !CHROME }, () => {
  test('all four sections render in order, with no cut names at 360 and 1366 px', async () => {
    for (const width of [360, 1366]) {
      const tab = await open(width);
      const view = await tab.evaluate(() => ({
        ids: [...document.querySelectorAll('.four-a-step')].map((el) => el.id),
        cards: document.querySelectorAll('.four-a-card').length,
        cut: [...document.querySelectorAll('.four-a-stepbar__label')].filter((el) => el.scrollWidth > el.clientWidth + 1).length,
        // 44px on phones and laptops (the compact bars), 48px between.
        low: [...document.querySelectorAll('.four-a-stepbar__step')].filter((el) => el.getBoundingClientRect().height < (window.innerWidth < 640 || window.innerWidth >= 1024 ? 43.5 : 47.5)).length,
        sideways: document.documentElement.scrollWidth - window.innerWidth,
      }));
      assert.deepEqual(view.ids, ['activity', 'analysis', 'abstraction', 'application']);
      assert.equal(view.cards, 5);
      assert.equal(view.cut, 0, `cut names at ${width}`);
      assert.equal(view.low, 0);
      assert.equal(view.sideways, 0, `sideways scroll at ${width}`);
      await tab.close();
    }
  });

  test('the step bar scrolls to a section below the bar, sets the hash and checks finished ones', async () => {
    const tab = await open(360);
    for (const [index, key] of ['activity', 'analysis', 'abstraction', 'application'].entries()) {
      await tab.click(step(index + 1));
      await wait(250);
      const place = await tab.evaluate((id) => ({
        hash: location.hash,
        gap: document.querySelector(`#${id} h2`).getBoundingClientRect().top - document.querySelector('.four-a-stepbar').getBoundingClientRect().bottom,
      }), key);
      assert.equal(place.hash, `#${key}`);
      // The first section may sit lower: the page does not scroll above its top.
      if (index > 0) assert.ok(place.gap >= 0 && place.gap < 120, `${key} lands below the bar (${place.gap}px)`);
    }
    assert.deepEqual(await tab.$$eval('.four-a-stepbar__step', (all) => all.map((el) => el.classList.contains('is-done'))), [true, false, false, false]);
    await tab.close();
  });

  test('answers stay while scrolling, and a finished section gets a check', async () => {
    const tab = await open();
    await tab.click('#application .is-current .four-a-option:nth-child(1)');
    await tab.click('#application .is-current .four-a-card__actions button');
    await tab.waitForSelector('#application .is-current .four-a-feedback.is-correct');
    await tab.click('#activity .four-a-option:nth-child(2)');
    await tab.click('#activity .four-a-card__actions button');
    await tab.waitForSelector('#activity .four-a-feedback.is-wrong');
    await tab.click(step(3));
    await tab.click(step(1));
    assert.ok(await tab.$('#activity .four-a-feedback.is-wrong'));
    assert.ok(await tab.$('#application .is-current .four-a-feedback.is-correct'));
    assert.ok(await tab.$(`${step(4)}.is-done`));
    await wait(250); // the step bar follows the scroll on the next frame
    assert.equal(await current(tab), 'Activity');
    await tab.close();
  });

  test('one card at a time, a dot per question, none for a single question', async () => {
    const tab = await open(360);
    const view = await tab.evaluate(() => [...document.querySelectorAll('.four-a-step')].map((section) => ({
      id: section.id,
      seen: [...section.querySelectorAll('.four-a-card')].filter((el) => getComputedStyle(el.closest('.four-a-pager__slide') ?? el).display !== 'none').length,
      dots: section.querySelectorAll('.four-a-dot').length,
      small: [...section.querySelectorAll('.four-a-dot')].filter((el) => el.offsetWidth < 24 || el.offsetHeight < 32).length,
    })));
    assert.deepEqual(view.map((v) => [v.seen, v.dots, v.small]), [[1, 0, 0], [1, 2, 0], [0, 0, 0], [1, 2, 0]]);
    assert.equal(await tab.$('#activity .four-a-pager[role="group"]'), null);
    const look = await tab.evaluate(() => {
      const marks = [...document.querySelectorAll('#analysis .four-a-dot__mark')].map((m) => m.getBoundingClientRect());
      const count = document.querySelector('#analysis .four-a-pager__count');
      return { sizes: marks.map((r) => Math.round(r.width)), gap: Math.round(marks[1].left - marks[0].right), font: getComputedStyle(count).fontSize, countToDots: Math.round(marks[0].top - count.getBoundingClientRect().bottom) };
    });
    assert.deepEqual(look.sizes, [10, 8], 'current dot 10px, others 8px');
    assert.ok(look.gap >= 6 && look.gap <= 12, `visible gap ${look.gap}px`);
    assert.equal(look.font, '14px');
    assert.ok(look.countToDots <= 12, `count to dots ${look.countToDots}px`);
    await tab.close();
  });

  test('dots, Next, Back and arrow keys move; answers are kept and nothing jumps', async () => {
    const tab = await open(360);
    const shown = () => tab.$eval('#analysis .four-a-pager__slide.is-current h3', (el) => el.textContent);
    const top = () => tab.$eval('#analysis .four-a-step__head', (el) => el.getBoundingClientRect().top + window.scrollY);
    const before = await top();
    assert.equal(await tab.$('#analysis .four-a-pager__next'), null, 'no Next before an answer');
    await tab.click('#analysis .four-a-dot[aria-label^="Question 2"]');
    assert.equal(await shown(), 'Card n2');
    assert.equal(await top(), before, 'the page above does not move');
    await tab.click('#analysis .four-a-dot[aria-label^="Question 1"]');
    await tab.click('#analysis .is-current .four-a-option:nth-child(2)');
    await tab.click('#analysis .is-current .four-a-card__actions button');
    await tab.waitForSelector('#analysis .four-a-pager__next');
    await tab.click('#analysis .four-a-pager__next');
    assert.equal(await shown(), 'Card n2');
    await tab.focus('#analysis .four-a-pager');
    await tab.keyboard.press('ArrowLeft');
    assert.equal(await shown(), 'Card n1');
    assert.ok(await tab.$('#analysis .is-current .four-a-feedback.is-wrong'), 'the answer is kept');
    await tab.close();
  });

  test('the question area is as tall as the current card, with the dots right under it', async () => {
    const tab = await open(1366);
    const m = await tab.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const pager = document.querySelector('#analysis .four-a-pager');
      const card = pager.querySelector('.is-current .four-a-card');
      const stack = pager.querySelector('.four-a-pager__stack');
      return {
        stack: r(stack).height, card: r(card).height,
        hidden: [...pager.querySelectorAll('.four-a-pager__slide:not(.is-current)')].map((el) => getComputedStyle(el).display),
        toDots: r(pager.querySelector('.four-a-pager__dots-area')).top - r(card).bottom,
        pad: parseFloat(getComputedStyle(card).paddingBottom),
        nav: Boolean(pager.querySelector('.four-a-pager__nav')),
        back: Boolean(card.querySelector('.four-a-card__back')),
      };
    });
    assert.ok(m.stack <= m.card + 6, `stack ${m.stack}px for a ${m.card}px card`);
    assert.deepEqual(m.hidden, ['none']);
    assert.ok(m.toDots <= 20, `card to dots ${m.toDots}px`);
    assert.ok(m.pad <= 24);
    assert.equal(m.nav, false, 'no separate button row under the dots');
    assert.equal(m.back, false, 'no Back on question 1');
    await tab.close();
  });

  test('the step bar is one slim row on a laptop; headings and cards keep room under it', async () => {
    const tab = await open(1366);
    await tab.evaluate(() => document.documentElement.style.setProperty('--topbar-total', '0px'));
    const m = await tab.evaluate(() => {
      const bar = document.querySelector('.four-a-stepbar');
      const style = getComputedStyle(bar);
      const margin = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).scrollMarginTop);
      return {
        height: bar.getBoundingClientRect().height,
        rows: new Set([...bar.querySelectorAll('.four-a-stepbar__step, .four-a-stepbar__progress')].map((el) => Math.round(el.getBoundingClientRect().top / 20))).size,
        xpInline: bar.querySelector('.four-a-stepbar__xp').getBoundingClientRect().top < bar.querySelector('.four-a-stepbar__step').getBoundingClientRect().bottom,
        solid: style.backgroundColor !== 'rgba(0, 0, 0, 0)', shadow: style.boxShadow !== 'none',
        margins: [margin('#analysis'), margin('#analysis .four-a-step__head'), margin('#analysis .four-a-card')],
      };
    });
    assert.ok(m.height <= 56, `bar ${m.height}px`);
    assert.ok(m.xpInline && m.rows <= 2, 'tabs and XP share one row');
    assert.ok(m.solid && m.shadow);
    for (const value of m.margins) assert.ok(value >= m.height + 16, `scroll margin ${value}px`);
    await tab.close();
  });

  test('moving to the next question keeps the page above in place; reduced motion sets no height animation', async () => {
    const tab = await open(1366);
    await tab.evaluate(() => document.querySelector('#analysis .four-a-pager').scrollIntoView({ block: 'center' }));
    const y = await tab.evaluate(() => window.scrollY);
    await tab.click('#analysis .four-a-dot[aria-label^="Question 2"]');
    assert.equal(await tab.evaluate(() => window.scrollY), y, 'scroll position kept');
    assert.equal(await tab.$eval('#analysis .four-a-pager__stack', (el) => el.style.transition || el.style.height), '', 'no inline height animation with reduced motion');
    await tab.close();
  });

  test('Back sits inside the card on the same row as Check (none on question 1), 48 px high, at 360 and 1366 px', async () => {
    for (const width of [360, 1366]) {
      const tab = await open(width);
      assert.equal(await tab.$('#application .is-current .four-a-card__back'), null, 'no Back on question 1');
      await tab.click('#application .four-a-dot[aria-label^="Question 2"]');
      await tab.waitForSelector('#application .is-current .four-a-card__back');
      const row = await tab.evaluate(() => {
        const card = document.querySelector('#application .is-current .four-a-card');
        const back = card.querySelector('.four-a-card__back').getBoundingClientRect();
        const check = card.querySelector('.four-a-check').getBoundingClientRect();
        return { sameRow: Math.abs((back.top + back.height / 2) - (check.top + check.height / 2)) <= 1, heights: [Math.round(back.height), Math.round(check.height)], backLeft: back.left < check.left, insideCard: card.contains(document.querySelector('#application .is-current .four-a-card__back')), oldRow: Boolean(document.querySelector('#application .four-a-pager__nav')) };
      });
      assert.deepEqual(row, { sameRow: true, heights: [48, 48], backLeft: true, insideCard: true, oldRow: false }, `at ${width}px`);
      await tab.close();
    }
  });

  test('On this page: numbers only for the 4 A\'s (a check when done), dots under them, a book for References; no numbers on body headings', async () => {
    const tab = await open(1366);
    const toc = await tab.evaluate(() => {
      const rail = document.querySelector('.lesson-toc--rail');
      return {
        steps: [...rail.querySelectorAll('li.is-step')].map((li) => li.querySelector('.lesson-toc__step').textContent.trim() || 'check'),
        stepDone: [...rail.querySelectorAll('li.is-step .lesson-toc__step')].map((el) => el.classList.contains('is-done')),
        subs: [...rail.querySelectorAll('li.is-sub')].map((li) => ({ text: li.innerText.trim(), dot: Boolean(li.querySelector('.lesson-toc__dot')), book: Boolean(li.querySelector('.lesson-toc__icon svg')) })),
        numbered: /\d+\.\d*/.test(rail.innerText),
        bodyBefore: getComputedStyle(document.querySelector('#abstraction h2'), '::before').content,
        title: rail.querySelector('li.is-sub a').getAttribute('title'),
      };
    });
    assert.deepEqual(toc.steps, ['check', '2', '3', '4'], 'Activity is done (a check); the others show their number');
    assert.deepEqual(toc.stepDone, [true, false, false, false]);
    assert.deepEqual(toc.subs, [{ text: 'Main idea', dot: true, book: false }, { text: 'More', dot: true, book: false }, { text: 'References', dot: false, book: true }]);
    assert.equal(toc.numbered, false, 'no "3." or "3.1" anywhere');
    assert.equal(toc.bodyBefore, 'none', 'body headings carry no number');
    assert.equal(toc.title, 'Main idea', 'the full title is on hover');
    await tab.close();
  });

  test('the last question continues to the next section, or to the topic links', async () => {
    const tab = await open(360);
    const answerHere = async (id) => {
      await tab.click(`#${id} .is-current .four-a-option:nth-child(1)`);
      await tab.click(`#${id} .is-current .four-a-card__actions .four-a-check`);
      await tab.waitForSelector(`#${id} .four-a-pager__next`);
    };
    const label = (id) => tab.$eval(`#${id} .four-a-pager__next`, (el) => el.textContent.trim());
    await answerHere('activity');
    assert.equal(await label('activity'), 'Continue to Analysis');
    await tab.click('#activity .four-a-pager__next');
    await wait(250);
    const gap = await tab.evaluate(() => document.querySelector('#analysis h2').getBoundingClientRect().top - document.querySelector('.four-a-stepbar').getBoundingClientRect().bottom);
    assert.ok(gap >= 0 && gap < 120, `analysis is ${gap}px below the bar`);
    await tab.click('#application .four-a-dot[aria-label^="Question 2"]');
    await answerHere('application');
    assert.equal(await label('application'), 'Finish lesson');
    await tab.click('#application .four-a-pager__next');
    await wait(250);
    assert.ok(await tab.$eval('.lesson-foot', (el) => el.getBoundingClientRect().top < window.innerHeight && el.getBoundingClientRect().bottom > 0));
    await tab.close();
  });

  test('jumping past the reading does not finish it; reading to the end does, once', async () => {
    const tab = await open();
    await wait(300);
    await tab.click(step(4));
    await wait(2500);
    assert.equal(await tab.evaluate(() => window.reads), 0, 'a jump past the reading');
    await tab.click(step(3));
    await wait(1800);
    assert.equal(await tab.evaluate(() => window.reads), 0, 'only the top was seen');
    await tab.evaluate(() => document.querySelector('.four-a-read-end').scrollIntoView({ block: 'center' }));
    await tab.waitForFunction(() => window.reads === 1, { timeout: 5000 });
    await tab.waitForSelector(`${step(3)}.is-done`);
    await wait(1200);
    assert.equal(await tab.evaluate(() => window.reads), 1);
    await tab.close();
  });

  test('a link with a section hash opens on that section', async () => {
    const tab = await open(1366, '#analysis');
    await wait(600);
    const top = await tab.$eval('#analysis', (el) => el.getBoundingClientRect().top);
    assert.ok(top > 0 && top < 300, `analysis is at ${top}px`);
    assert.equal(await current(tab), 'Analysis');
    await tab.close();
  });

  test('no practice side panel; the Application card shows the level status; one mission button', async () => {
    const page = fs.readFileSync(path.join(FRONTEND, 'src/pages/student/LessonViewerPage.jsx'), 'utf8');
    assert.doesNotMatch(page, /LessonMissionPanel|aside=/);
    for (const [suffix, text] of [['', 'Not played yet'], ['?in-progress', 'In progress'], ['?cleared', 'Cleared']]) {
      const tab = await open(1366, suffix);
      assert.equal(await tab.$eval('#application .four-a-status', (el) => el.textContent.trim()), text);
      assert.ok(await tab.$('#application .four-a-status svg'), 'an icon with the text');
      assert.equal(await tab.$('.mission-panel, .lesson-doc__aside'), null);
      assert.equal(await tab.$$eval('a, button', (all) => all.filter((el) => el.textContent.trim() === 'Open the module mission').length), 1);
      await tab.close();
    }
  });

  test('old lessons without sections render as before', async () => {
    const tab = await open(1366, '?legacy');
    assert.equal(await tab.$('.four-a-steps'), null);
    assert.match(await tab.$eval('.lesson-prose', (el) => el.textContent), /Old lesson text\./);
    await tab.close();
  });
});
