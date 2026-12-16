/**
 * The lesson article sits in the middle of the content area (the space beside
 * the app sidebar) at 1366, 1600 and 1920 px, the "On this page" rail is in the
 * left gutter near the content edge when there is room (a dropdown otherwise),
 * nothing overlaps or scrolls sideways, and old format lessons still render.
 * Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import LessonDocument from '${SRC}/components/common/lesson/LessonDocument.jsx';
const html = '<h2>One</h2>' + '<p>crop text </p>'.repeat(20) + '<h2>Two with a much longer heading that has to wrap inside the rail</h2><p>More.</p>';
createRoot(document.getElementById('root')).render(
  <MemoryRouter><div className="app-main"><main className="app-content"><div className="page lesson-page">
    <LessonDocument kicker="Module 1" title="Old lesson" html={html} />
  </div></main></div></MemoryRouter>,
);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/layout/layout.css', 'components/common/common.css', 'components/common/lesson/lesson.css', 'components/common/lesson/lesson-layout.css'];

const measure = (tab) => tab.evaluate(() => {
  document.body.style.padding = '0';
  const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
  const sheet = rect('.lesson-sheet');
  const area = rect('.app-main');
  const rail = document.querySelector('.lesson-doc__toc');
  const railBox = rail.getBoundingClientRect();
  const drop = document.querySelector('.lesson-toc--drop');
  return {
    offset: (sheet.left + sheet.right) / 2 - (area.left + area.right) / 2,
    width: sheet.width,
    railShown: getComputedStyle(rail).display !== 'none',
    railGap: railBox.left - area.left,
    railInside: railBox.left >= 0 && railBox.right <= innerWidth && railBox.right <= sheet.left,
    dropShown: getComputedStyle(drop).display !== 'none',
    text: document.body.innerText.includes('crop text'),
    overflow: document.documentElement.scrollWidth - innerWidth,
  };
});

describe('centered lesson', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('lesson-centered', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  for (const width of [1366, 1600, 1920]) {
    test(`article centered in the content area at ${width} px`, async () => {
      const tab = await page.tab({ width });
      await tab.waitForSelector('.lesson-sheet');
      const box = await measure(tab);
      assert.ok(Math.abs(box.offset) <= 8, `off center by ${box.offset}px`);
      assert.ok(box.text);
      assert.equal(box.overflow, 0);
      if (width >= 1600) {
        assert.ok(box.railShown && box.railInside, 'rail fully visible, left of the article');
        assert.ok(box.railGap >= 20 && box.railGap <= 32, `rail ${box.railGap}px from the content edge`);
        assert.ok(box.width >= 680 && box.width <= 1040, `width ${box.width}`);
        assert.equal(box.dropShown, false);
      } else {
        assert.equal(box.railShown, false, 'too narrow for even gutters: no rail');
        assert.ok(box.dropShown, 'the dropdown instead');
      }
      await tab.close();
    });
  }

  test('phone: article centered, no sideways scroll', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector('.lesson-sheet');
    const box = await measure(tab);
    assert.ok(Math.abs(box.offset) <= 8, `off center by ${box.offset}px`);
    assert.equal(box.overflow, 0);
    await tab.close();
  });
});
