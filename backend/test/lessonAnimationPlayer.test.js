/**
 * The animation player: paused on the first step, play, pause, replay and step
 * controls work, reduced motion shows still steps with no Play, and it fits a
 * 360 px screen. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, openPage } from './browserPage.js';

const SOURCE = `import { createRoot } from 'react-dom/client';
import WatchCard from '../../../src/components/common/lesson/WatchCard.jsx';
createRoot(document.getElementById('root')).render(
  <WatchCard item={{ assetId: 'watch-m1l1', type: 'animation', placement: 'watch', animationId: 'm1l1', title: 'Food', description: 'People.', credit: 'Animation drawn for AgriCore', url: null }} />,
);
`;

describe('lesson animation player', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('animation-player', SOURCE, ['components/common/lesson/watch-card.css', 'components/common/lesson/lesson-animation.css']); });
  after(async () => { await page?.browser.close(); });

  const step = (tab) => tab.$eval('.lesson-anim__step', (el) => el.innerText.match(/Step (\d+)/)?.[1]);
  const press = (tab, name) => tab.$eval(`[data-anim=${name}]`, (b) => b.click());
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  test('starts paused, then play, pause, step and replay work', async () => {
    const tab = await page.tab();
    await tab.waitForFunction(() => document.querySelector('.lesson-anim__step')?.innerText.includes('Step 1'));
    await wait(3500);
    assert.equal(await step(tab), '1');
    await press(tab, 'play');
    await wait(3500);
    assert.equal(await step(tab), '2');
    await press(tab, 'play');
    await wait(3500);
    assert.equal(await step(tab), '2');
    await press(tab, 'next');
    assert.equal(await step(tab), '3');
    await press(tab, 'previous');
    assert.equal(await step(tab), '2');
    await press(tab, 'replay');
    assert.equal(await step(tab), '1');
    assert.equal(await tab.$$eval('.watch-card__button', (b) => b.filter((x) => x.getBoundingClientRect().height < 48).length), 0);
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    assert.ok(await tab.evaluate(() => document.body.innerText.includes('What you will see:')));
    await tab.close();
  });

  test('reduced motion: still steps, a Next button and no Play', async () => {
    const tab = await page.tab({ reduced: true });
    await tab.waitForSelector('.lesson-anim.is-still [data-anim=next]:not([disabled])');
    assert.equal(await tab.$('[data-anim=play]'), null);
    await press(tab, 'next');
    assert.equal(await step(tab), '2');
    await press(tab, 'replay');
    await wait(3500);
    assert.equal(await step(tab), '1');
    assert.equal(await tab.$eval('.lesson-anim__item', (el) => getComputedStyle(el).transitionDuration), '0s');
    await tab.close();
  });
});
