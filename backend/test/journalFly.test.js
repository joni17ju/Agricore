/**
 * Add to journal: the clue chip flies into the journal once per clue, the
 * journal bounces and onLand runs once; with reduced motion there is no
 * flight and onLand runs at once. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { flyToJournal, journalTarget } from '${SRC}/components/missions/clinic/journalFly.js';
document.getElementById('root').innerHTML = '<button id="pin" style="margin:300px 0 0 20px">Add to journal</button><div id="hidden" data-journal-target style="display:none">x</div><div id="book" data-journal-target style="position:fixed;right:10px;top:10px;width:120px;height:80px">Journal</div>';
window.lands = 0;
window.fly = () => flyToJournal({ from: document.getElementById('pin'), text: 'Brown rings with a yellow edge on the oldest leaves', onLand: () => { window.lands += 1; } });
window.target = () => journalTarget()?.id;
`;
const SHEETS = ['components/missions/clinic/clinic.css'];

describe('journal fly animation', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('journal-fly', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  test('a chip flies to the visible journal, lands once, the journal bounces', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.waitForFunction(() => typeof window.fly === 'function');
    assert.equal(await tab.evaluate(() => window.target()), 'book', 'the hidden target is skipped');
    await tab.evaluate(() => window.fly());
    const chip = await tab.evaluate(() => { const c = document.querySelector('.pc-flychip'); return c ? { text: c.textContent, fixed: getComputedStyle(c).position } : null; });
    assert.ok(chip, 'a chip is in the air');
    assert.equal(chip.fixed, 'fixed');
    assert.ok(chip.text.length <= 36 && chip.text.startsWith('Brown rings'));
    assert.equal(await tab.evaluate(() => window.lands), 0, 'not landed yet');
    await tab.waitForFunction(() => window.lands === 1, { timeout: 2000 });
    assert.equal(await tab.evaluate(() => document.querySelector('.pc-flychip')), null, 'the chip is gone');
    assert.ok(await tab.evaluate(() => document.getElementById('book').classList.contains('is-bounce')));
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(await tab.evaluate(() => window.lands), 1, 'lands only once');
    await tab.close();
  });

  test('reduced motion: no flight, it lands at once', async () => {
    const tab = await page.tab({ width: 360, reduced: true });
    await tab.waitForFunction(() => typeof window.fly === 'function');
    await tab.evaluate(() => window.fly());
    assert.equal(await tab.evaluate(() => document.querySelector('.pc-flychip')), null);
    assert.equal(await tab.evaluate(() => window.lands), 1);
    await tab.close();
  });
});
