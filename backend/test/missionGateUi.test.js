/**
 * The mission lock as students see it: the lock text, the lessons read count
 * and the button to the next unread lesson. Also the 4 A's mission cards.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ReadingLock from '${SRC}/components/student/ReadingLock.jsx';
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <div id="a"><ReadingLock reading={{ read: 3, total: 5, nextLessonId: 'L4', unlocked: false }} /></div>
    <div id="b"><ReadingLock compact reading={{ read: 5, total: 5, nextLessonId: null, unlocked: true }} /></div>
  </MemoryRouter>,
);`;

describe('mission lock', { skip: !CHROME && 'no Chrome' }, () => {
  let page;
  before(async () => { page = await openPage('reading-lock', SOURCE, ['styles/tokens.css', 'components/student/student.css']); });
  after(async () => { await page?.browser.close(); });

  test('lock, count and Continue reading render, with no sideways scroll at 360 px', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.waitForSelector('#a .reading-lock');
    const text = await tab.$eval('#a', (el) => el.innerText);
    assert.match(text, /Finish all topics of (Module \d+|this module) to unlock\./);
    assert.match(text, /3 of 5 topics done/);
    assert.equal(await tab.$eval('#a a', (a) => [a.textContent.trim(), a.getAttribute('href')].join(' ')), 'Continue reading /student/lessons/L4');
    assert.equal(await tab.$('#a .reading-lock__icon .icon, #a .reading-lock__icon svg') !== null, true);
    assert.equal(await tab.$('#b a'), null, 'no next lesson, no button');
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  });
});
