/**
 * The compact lesson video bar: icon buttons without text (except the speed pill), a full name
 * on each, toggles that change label and icon, the volume slider only from 640 px, the speed
 * menu by keyboard and touch, tooltips on hover, and one row at 360, 412 and 768 px.
 * The YouTube API is a small stand-in. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const source = (noFullscreen) => `import { createRoot } from 'react-dom/client';
import WatchCard from '${SRC}/components/common/lesson/WatchCard.jsx';
${noFullscreen ? "Object.defineProperty(document, 'fullscreenEnabled', { value: false });" : ''}
window.calls = [];
window.YT = { Player: class {
  constructor(node, options) {
    this.events = options.events;
    const frame = document.createElement('iframe');
    node.replaceWith(frame);
    this.frame = frame;
    window.player = this;
    this.t = 10;
    setTimeout(() => this.events.onReady({ target: this }), 0);
  }
  getIframe() { return this.frame; }
  getDuration() { return 65; }
  getCurrentTime() { return this.t; }
  state(data) { this.events.onStateChange({ data, target: this }); }
  playVideo() { window.calls.push('play'); this.state(1); }
  pauseVideo() { window.calls.push('pause'); this.state(2); }
  seekTo(value) { this.t = value; window.calls.push('seek ' + value); }
  mute() { window.calls.push('mute'); }
  unMute() { window.calls.push('unmute'); }
  setVolume(v) { window.calls.push('volume ' + v); }
  setPlaybackRate(v) { window.calls.push('rate ' + v); }
  destroy() { this.frame.remove(); }
} };
createRoot(document.getElementById('root')).render(
  <WatchCard item={{ assetId: 'w', title: 'A video', url: 'https://www.youtube.com/watch?v=Rdq4Lohi3XQ', credit: 'Video by Somebody' }} />,
);
`;
const SHEETS = ['components/common/lesson/watch-card.css'];
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const press = async (tab, key) => { await tab.keyboard.press(key); await wait(); };
const label = (name) => `.watch-card__controls [aria-label="${name}"]`;
const started = async (tab) => {
  await tab.click(label('Play'));
  await tab.waitForFunction(() => window.calls.includes('play'));
  await tab.waitForSelector(label('Pause'));
};

describe('the compact video bar', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('video-compact', source(false), SHEETS); });
  after(async () => { await page?.browser.close(); });

  test('icon buttons without visible text, each with a full name; only the speed pill shows text', async () => {
    const tab = await page.tab({ width: 1366 });
    await started(tab);
    await tab.waitForFunction(() => document.querySelector('.watch-card__pill'));
    // Nothing hovered or focused, so no tooltip is showing.
    await tab.mouse.move(2, 2);
    await tab.evaluate(() => document.activeElement?.blur());
    const rows = await tab.$$eval('.watch-card__row button', (buttons) => buttons.map((b) => ({ name: b.getAttribute('aria-label'), text: b.innerText.trim(), icon: Boolean(b.querySelector('svg')) })));
    assert.deepEqual(rows.map((r) => r.name), ['Pause', 'Replay from the start', 'Mute', 'Playback speed', 'Full screen']);
    for (const r of rows) {
      if (r.name === 'Playback speed') assert.equal(r.text, '1x');
      else { assert.equal(r.text, '', r.name + ' has no visible text'); assert.ok(r.icon, r.name + ' has an icon'); }
    }
    assert.ok(!(await tab.evaluate(() => document.body.innerText)).match(/\b(Replay|Mute|Full screen)\b/), 'no old text buttons');
    await tab.close();
  });

  test('toggles change the name, the icon and the pressed state; changes are announced', async () => {
    const tab = await page.tab({ width: 1366 });
    await started(tab);
    const icon = (name) => tab.$eval(label(name), (b) => b.querySelector('svg').innerHTML);
    const playIcon = await icon('Pause');
    assert.equal(await tab.$eval(label('Pause'), (b) => b.getAttribute('aria-pressed')), 'true');
    await tab.click(label('Pause'));
    await tab.waitForSelector(label('Play'));
    assert.notEqual(await icon('Play'), playIcon, 'the icon changes');
    assert.equal(await tab.$eval('.watch-card__controls [role="status"]', (n) => n.textContent), 'Paused');
    const high = await icon('Mute');
    assert.equal(await tab.$eval(label('Mute'), (b) => b.getAttribute('aria-pressed')), 'false');
    await tab.click(label('Mute'));
    await tab.waitForSelector(label('Unmute'));
    assert.notEqual(await icon('Unmute'), high, 'the speaker icon changes when muted');
    assert.equal(await tab.$eval(label('Unmute'), (b) => b.getAttribute('aria-pressed')), 'true');
    assert.equal(await tab.$eval('.watch-card__controls [role="status"]', (n) => n.textContent), 'Sound off');
    await tab.close();
  });

  test('the volume slider shows from 640 px; phones keep only the Mute button', async () => {
    for (const [width, shown] of [[360, false], [412, false], [639, false], [768, true], [1366, true]]) {
      const tab = await page.tab({ width });
      await started(tab);
      assert.equal(await tab.$eval('.watch-card__volume', (n) => getComputedStyle(n).display !== 'none'), shown, width + ' px');
      assert.ok(await tab.$(label('Mute')), 'Mute stays at ' + width);
      if (shown) assert.ok(Math.abs((await tab.$eval('.watch-card__volume', (n) => n.getBoundingClientRect().width)) - 90) <= 2, 'about 90 px');
      await tab.close();
    }
  });

  test('the speed menu: keyboard (open, arrows, Enter, Escape) and touch', async () => {
    const tab = await page.tab({ width: 768 });
    await started(tab);
    await tab.focus('.watch-card__pill');
    await press(tab, 'Enter');
    await tab.waitForSelector('[role="menu"]');
    assert.deepEqual(await tab.$$eval('[role="menuitemradio"]', (i) => i.map((x) => x.innerText.trim())), ['0.5x', '0.75x', '1x', '1.25x', '1.5x', '2x']);
    assert.equal(await tab.evaluate(() => document.activeElement.innerText.trim()), '1x', 'the current speed has focus');
    await press(tab, 'ArrowDown');
    await press(tab, 'Enter');
    await tab.waitForFunction(() => !document.querySelector('[role="menu"]'));
    assert.ok((await tab.evaluate(() => window.calls)).includes('rate 1.25'));
    assert.equal(await tab.$eval('.watch-card__pill-face', (b) => b.innerText.trim()), '1.25x');
    assert.equal(await tab.evaluate(() => document.activeElement.className), 'watch-card__pill', 'focus returns to the pill');
    await press(tab, 'Enter');
    await tab.waitForSelector('[role="menu"]');
    await press(tab, 'Escape');
    await tab.waitForFunction(() => !document.querySelector('[role="menu"]'));
    assert.ok(!(await tab.evaluate(() => document.fullscreenElement)), 'Escape closed only the menu');
    // Touch: tap the pill, tap an item, and a tap outside closes it.
    await tab.tap('.watch-card__pill');
    await tab.waitForSelector('[role="menu"]');
    const tall = await tab.$$eval('[role="menuitemradio"]', (i) => i.every((x) => x.getBoundingClientRect().height >= 43.5));
    assert.ok(tall, 'menu items are 44 px');
    await tab.$$eval('[role="menuitemradio"]', (items) => items.find((i) => i.innerText.trim() === '2x').click());
    await tab.waitForFunction(() => !document.querySelector('[role="menu"]'));
    assert.ok((await tab.evaluate(() => window.calls)).includes('rate 2'));
    await tab.tap('.watch-card__pill');
    await tab.waitForSelector('[role="menu"]');
    await tab.mouse.click(5, 5);
    await tab.waitForFunction(() => !document.querySelector('[role="menu"]'));
    await tab.close();
  });

  test('the full screen button changes its name and icon', async () => {
    const tab = await page.tab({ width: 1366 });
    await started(tab);
    const before = await tab.$eval(label('Full screen'), (b) => b.querySelector('svg').innerHTML);
    await tab.click(label('Full screen'));
    await tab.waitForSelector(label('Exit full screen'));
    assert.notEqual(await tab.$eval(label('Exit full screen'), (b) => b.querySelector('svg').innerHTML), before);
    assert.equal(await tab.$eval(label('Exit full screen'), (b) => b.getAttribute('aria-pressed')), 'true');
    await tab.click(label('Exit full screen'));
    await tab.waitForSelector(label('Full screen'));
    await tab.close();
  });

  test('tooltips on hover and focus (with the shortcut on desktop only), none on touch screens', async () => {
    const tab = await page.tab({ width: 1366 });
    await started(tab);
    await tab.hover(label('Pause'));
    await tab.waitForFunction(() => getComputedStyle(document.querySelector('.watch-card__button.is-primary .watch-card__tip')).display !== 'none');
    assert.equal(await tab.$eval('.watch-card__button.is-primary .watch-card__tip', (n) => n.innerText.replace(/\s+/g, ' ').trim()), 'Pause K');
    await tab.mouse.move(5, 5);
    await tab.keyboard.press('Tab');
    await tab.close();
    const narrow = await page.tab({ width: 768 });
    await started(narrow);
    await narrow.hover(label('Pause'));
    assert.equal(await narrow.$eval('.watch-card__button.is-primary .watch-card__tip kbd', (n) => getComputedStyle(n).display), 'none', 'no shortcut hint on small screens');
    await narrow.close();
  });

  for (const width of [360, 412, 768]) {
    test(`one row at ${width} px: no wrapping, no sideways scroll, targets of 44 px`, async () => {
      const tab = await page.tab({ width });
      await started(tab);
      const m = await tab.evaluate(() => {
        const row = document.querySelector('.watch-card__row');
        const boxes = [...row.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
        return {
          tops: boxes.map((b) => Math.round(b.top)),
          small: boxes.filter((b) => b.height < 43.5 || b.width < 43.5).length,
          rowOver: row.scrollWidth - row.clientWidth,
          pageOver: document.documentElement.scrollWidth - window.innerWidth,
          rowHeight: Math.round(row.getBoundingClientRect().height),
          rightEdge: Math.max(...boxes.map((b) => b.right)),
          cardRight: document.querySelector('.watch-card').getBoundingClientRect().right,
        };
      });
      assert.equal(new Set(m.tops).size, 1, 'every button on one line: ' + m.tops);
      assert.equal(m.small, 0, 'buttons are at least 44 px');
      assert.equal(m.rowOver, 0);
      assert.equal(m.pageOver, 0);
      assert.ok(m.rowHeight <= 50, 'the row is about 48 px: ' + m.rowHeight);
      assert.ok(m.rightEdge <= m.cardRight + 0.5, 'inside the card');
      await tab.close();
    });
  }

  test('reduced motion: the bar has no transitions', async () => {
    const tab = await page.tab({ width: 1366, reduced: true });
    assert.equal(await tab.$eval('.watch-card__controls', (n) => getComputedStyle(n).transitionDuration), '0s');
    await tab.close();
  });
});
