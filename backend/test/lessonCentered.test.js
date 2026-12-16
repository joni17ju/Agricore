/**
 * The lesson article sits in the middle of the page at 1366 and 1920 px, with
 * the outline rail on its left, and old format lessons still render. Skipped
 * without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, openPage } from './browserPage.js';

const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import LessonDocument from '../../../src/components/common/lesson/LessonDocument.jsx';
const html = '<h2>One</h2>' + '<p>crop text </p>'.repeat(20) + '<h2>Two</h2><p>More.</p>';
createRoot(document.getElementById('root')).render(<MemoryRouter><LessonDocument kicker="Module 1" title="Old lesson" html={html} /></MemoryRouter>);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/common/lesson/lesson.css', 'components/common/lesson/lesson-layout.css'];

describe('centered lesson', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('lesson-centered', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  for (const width of [1366, 1920]) {
    test(`article centered at ${width} px`, async () => {
      const tab = await page.tab({ width });
      await tab.waitForSelector('.lesson-sheet');
      const box = await tab.evaluate(() => {
        const sheet = document.querySelector('.lesson-sheet').getBoundingClientRect();
        const doc = document.querySelector('.lesson-doc').getBoundingClientRect();
        const toc = document.querySelector('.lesson-doc__toc').getBoundingClientRect();
        return { offset: (sheet.left + sheet.right) / 2 - (doc.left + doc.right) / 2, width: sheet.width, tocLeft: toc.right <= sheet.left, text: document.body.innerText.includes('crop text'), overflow: document.documentElement.scrollWidth - innerWidth };
      });
      assert.ok(Math.abs(box.offset) < 4, `off center by ${box.offset}px`);
      assert.ok(box.width >= 700 && box.width <= 880, `width ${box.width}`);
      assert.ok(box.tocLeft && box.text);
      assert.equal(box.overflow, 0);
      await tab.close();
    });
  }
});
