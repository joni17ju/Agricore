/**
 * The Application card and the step bar on phones (360, 390 and 412 px) and a
 * laptop: the card stacks (icon and title, then status and hint, then the
 * action full width), no word per line, nothing sticks out, the lock box shows
 * once per page, and the compact step bar is short and hides on scroll down.
 * Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import LessonDocument, { LessonFooter } from '${SRC}/components/common/lesson/LessonDocument.jsx';
import ReadingLock from '${SRC}/components/student/ReadingLock.jsx';
import Button from '${SRC}/components/common/Button.jsx';
const reading = { read: 2, total: 6, nextLessonId: 'l3', unlocked: false };
const long = (w, n) => Array.from({ length: n }, () => '<p>' + (w + ' ').repeat(60) + '</p>').join('');
const fourAs = {
  activity: { contentBody: '<p>Warm up.</p>', questions: [] },
  analysis: { contentBody: long('look', 4), questions: [] },
  abstraction: { contentBody: long('crop', 10), questions: [] },
  application: { contentBody: '<p>Use it.</p>', questions: [] },
};
const lockInCard = true;
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <LessonDocument kicker="Module 1" title="Introduction to crop protection"
      playMission={{ to: '/play', label: 'Level 1: Introduction to Crop Protection and Pest Concepts', locked: true, reading, hint: 'Unlocks after you finish every topic in this module.', status: 'not-played' }}
      finalMission={{ to: '/final', locked: true, reading, hint: 'Unlocks after you finish every topic in this module.' }}
      footer={<LessonFooter previous={null} next={{ to: '/next', title: 'Next' }} action={lockInCard ? <Button icon="lock" variant="secondary" disabled>Read the module to unlock</Button> : <ReadingLock reading={reading} compact />} />}
      fourAs={fourAs}
      fourAProgress={{ stages: [], correct: [], xp: 0 }}
      onQuestionAnswer={async () => ({})}
      onReadEnd={async () => ({ xpAwarded: 0, progress: { stages: [], correct: [], xp: 0 } })} />
  </MemoryRouter>,
);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/student/student.css', 'components/common/lesson/lesson.css', 'components/common/lesson/lesson-layout.css', 'components/common/lesson/four-a-steps.css'];

describe('the Application card and step bar on phones', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('application-card', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  for (const width of [360, 390, 412, 1024]) {
    test(`${width}px: stacked card, no narrow text, one lock box`, async () => {
      const tab = await page.tab({ width });
      await tab.waitForSelector('.four-a-mission-card');
      const r = await tab.evaluate(() => {
        const card = document.querySelector('.four-a-mission-card');
        const title = card.querySelector('.four-a-mission-card__title').getBoundingClientRect();
        const action = card.querySelector('.four-a-mission-card__action').getBoundingClientRect();
        const box = card.getBoundingClientRect();
        const out = [...document.querySelectorAll('.four-a-missions *')].filter((el) => { const b = el.getBoundingClientRect(); return b.width && (b.right > box.right + 1 || b.left < box.left - 1); }).length;
        return {
          titleW: title.width, cardW: box.width, actionW: action.width, actionTop: action.top, titleBottom: title.bottom,
          locks: document.querySelectorAll('.reading-lock').length,
          lockedBtn: [...document.querySelectorAll('button')].filter((b) => b.textContent.includes('Read the module to unlock')).length,
          out, sideways: document.documentElement.scrollWidth - innerWidth,
          bar: document.querySelector('.four-a-stepbar').getBoundingClientRect().height,
        };
      });
      assert.equal(r.locks, 1, 'the lock box shows once per page');
      assert.equal(r.lockedBtn, 2, 'the final mission and the footer show a small locked button');
      assert.equal(r.out, 0, 'nothing sticks out of the card');
      assert.equal(r.sideways, 0, 'nothing scrolls sideways');
      if (width < 640) {
        assert.ok(r.titleW > r.cardW * 0.6, `the title uses the width (${r.titleW} of ${r.cardW})`);
        assert.ok(r.actionTop >= r.titleBottom, 'the action sits below the text');
        assert.ok(r.actionW > r.cardW * 0.85, 'the action is full width');
        assert.ok(r.bar <= 80, `the compact step bar is ${r.bar}px tall`);
      } else {
        assert.ok(r.titleW > 200, 'side by side, the title is still wide');
      }
      await tab.close();
    });
  }

  test('360px: the step bar hides on scroll down and comes back on scroll up', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector('.four-a-stepbar');
    const hidden = () => tab.$eval('.four-a-stepbar', (el) => el.classList.contains('is-hidden'));
    // A scroll by code (a step tap) keeps the bar.
    await tab.evaluate(() => window.scrollTo(0, 400));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(await hidden(), false, 'a scroll by code keeps the bar');
    // The student's own scroll down hides it; scrolling up brings it back.
    await tab.mouse.move(180, 400);
    await tab.mouse.wheel({ deltaY: 500 });
    await tab.waitForFunction(() => document.querySelector('.four-a-stepbar').classList.contains('is-hidden'));
    await tab.mouse.wheel({ deltaY: -200 });
    await tab.waitForFunction(() => !document.querySelector('.four-a-stepbar').classList.contains('is-hidden'));
    assert.equal(await hidden(), false);
    const sizes = await tab.$$eval('.four-a-stepbar__step', (n) => n.map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height]));
    assert.ok(sizes.every(([w, h]) => w >= 44 && h >= 44), JSON.stringify(sizes));
    await tab.close();
  });
});
