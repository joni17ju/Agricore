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
  <MemoryRouter><div id="shell"><div className="app-main"><main className="app-content"><div className="page lesson-page">
    <LessonDocument kicker="Module 1" title="Old lesson" html={html} />
  </div></main></div></div></MemoryRouter>,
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
    railWidth: railBox.width,
    rightGap: area.right - sheet.right,
    leftGap: sheet.left - area.left,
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

  const wide = [[1280, false], [1366, false], [1366, true], [1600, false], [1920, false]];
  for (const [width, collapsed] of wide) {
    test(`rail on the left, article centered at ${width} px${collapsed ? ' (sidebar collapsed)' : ''}`, async () => {
      const tab = await page.tab({ width });
      await tab.waitForSelector('.lesson-sheet');
      if (collapsed) await tab.evaluate(() => { document.getElementById('shell').className = 'sidebar-collapsed'; });
      await new Promise((r) => setTimeout(r, 100));
      const box = await measure(tab);
      console.log(`# ${width}${collapsed ? ' collapsed' : ''}: offset ${box.offset.toFixed(1)}px, rail ${box.railWidth}px, article ${Math.round(box.width)}px, right gap ${Math.round(box.rightGap)}px`);
      assert.ok(box.railShown && box.railInside, 'rail fully visible, left of the article');
      assert.ok(Math.abs(box.offset) <= 12, `off center by ${box.offset}px`);
      assert.ok(box.rightGap >= 24, `right gap ${box.rightGap}px`);
      assert.ok(box.leftGap - box.rightGap <= 24, 'left gutter not wider than the right one by more than 24px');
      assert.ok(box.railGap >= 20 && box.railGap <= 32, `rail ${box.railGap}px from the content edge`);
      assert.ok(box.railWidth >= 200 && box.railWidth <= 260, `rail width ${box.railWidth}`);
      assert.ok(box.width <= 1040, `width ${box.width}`);
      assert.equal(box.dropShown, false);
      assert.ok(box.text);
      assert.equal(box.overflow, 0);
      await tab.close();
    });
  }

  for (const width of [900, 360]) {
    test(`dropdown and centered article at ${width} px`, async () => {
      const tab = await page.tab({ width });
      await tab.waitForSelector('.lesson-sheet');
      const box = await measure(tab);
      assert.equal(box.railShown, false);
      assert.ok(box.dropShown, 'the dropdown instead');
      assert.ok(Math.abs(box.offset) <= 12, `off center by ${box.offset}px`);
      assert.equal(box.overflow, 0);
      await tab.close();
    });
  }
});
