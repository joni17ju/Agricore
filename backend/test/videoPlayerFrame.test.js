/**
 * The shared video frame: full screen and the expanded mode open and close,
 * the bar fades while playing and comes back, speed and shortcuts reach the
 * player, and the card keeps its size. The YouTube API is a small stand-in.
 * Skipped without Chrome.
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
const box = (tab, sel) => tab.$eval(sel, (n) => { const r = n.getBoundingClientRect(); return { height: r.height, width: r.width }; });
const press = async (tab, key) => { await tab.keyboard.press(key); await new Promise((r) => setTimeout(r, 60)); };
const started = async (tab) => {
  await tab.click('.watch-card__button.is-primary');
  await tab.waitForFunction(() => window.calls.includes('play'));
};

describe('video frame with full screen', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('video-frame', source(false), SHEETS); });
  after(async () => { await page?.browser.close(); });

  test('full screen opens on the wrapper with our bar inside, and closes', async () => {
    const tab = await page.tab({ width: 1366 });
    await started(tab);
    await tab.click('.watch-card__full');
    await new Promise((r) => setTimeout(r, 500));
    await tab.waitForFunction(() => document.fullscreenElement?.classList.contains('watch-card__stage'));
    assert.ok(await tab.evaluate(() => document.fullscreenElement.contains(document.querySelector('.watch-card__controls'))));
    await tab.click('.watch-card__full');
    await tab.waitForFunction(() => !document.fullscreenElement);
    await tab.close();
  });

  test('the bar fades while playing, never while paused, and comes back on movement; no layout shift', async () => {
    const tab = await page.tab({ width: 1366 });
    const before = await box(tab, '.watch-card');
    await started(tab);
    await tab.waitForSelector('.watch-card__stage.is-idle', { timeout: 5000 });
    await tab.waitForFunction(() => getComputedStyle(document.querySelector('.watch-card__controls')).opacity === '0');
    assert.deepEqual(await box(tab, '.watch-card'), before, 'the card keeps its size');
    const bar = await tab.$eval('.watch-card__scrub', (n) => { const r = n.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
    await tab.mouse.move(bar.x, bar.y);
    await tab.mouse.move(bar.x + 30, bar.y);
    await tab.waitForFunction(() => !document.querySelector('.watch-card__stage.is-idle'));
    await press(tab, 'k');
    assert.ok((await tab.evaluate(() => window.calls)).includes('pause'));
    await new Promise((r) => setTimeout(r, 3000));
    assert.equal(await tab.$('.watch-card__stage.is-idle'), null, 'never hides while paused');
    await tab.close();
  });

  test('speed menu and shortcuts reach the player', async () => {
    const tab = await page.tab({ width: 1366 });
    await started(tab);
    await tab.waitForFunction(() => document.body.innerText.includes('0:10 /'));
    await tab.click('.watch-card__pill');
    await tab.$$eval('[role="menuitemradio"]', (items) => items.find((i) => i.innerText.trim() === '1.5x').click());
    await tab.focus('.watch-card__button.is-primary');
    await press(tab, 'm');
    await press(tab, 'ArrowRight');
    await press(tab, 'ArrowLeft');
    await press(tab, ',');
    await press(tab, 'k');
    const calls = await tab.evaluate(() => window.calls);
    for (const call of ['rate 1.5', 'mute', 'seek 15', 'rate 1.25', 'pause']) assert.ok(calls.includes(call), `${call} in ${calls}`);
    assert.ok(calls.some((c) => /^seek (10|5)$/.test(c)), 'left arrow seeks back');
    assert.ok(await tab.$eval('.watch-card__keys', (n) => getComputedStyle(n).display !== 'none'), 'hint on wide screens');
    await tab.close();
  });
});

describe('video frame without full screen (expanded mode)', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('video-expand', source(true), SHEETS); });
  after(async () => { await page?.browser.close(); });

  test('F opens the expanded overlay with Close, scroll locked; Escape and Close leave it', async () => {
    const tab = await page.tab({ width: 360 });
    const before = await box(tab, '.watch-card');
    await started(tab);
    await tab.focus('.watch-card__button.is-primary');
    await press(tab, 'f');
    await tab.waitForSelector('.watch-card__stage.is-expanded');
    const overlay = await box(tab, '.watch-card__stage');
    assert.equal(overlay.width, 360);
    assert.equal(await tab.evaluate(() => document.documentElement.style.overflow), 'hidden');
    assert.ok(await tab.$('.watch-card__close'));
    assert.ok(await tab.$eval('.watch-card__turn', (n) => getComputedStyle(n).display !== 'none'), 'landscape hint on phones');
    assert.equal(await tab.$eval('.watch-card__keys', (n) => getComputedStyle(n).display), 'none', 'no shortcut hint on phones');
    await press(tab, 'Escape');
    await tab.waitForFunction(() => !document.querySelector('.watch-card__stage.is-expanded'));
    assert.equal(await tab.evaluate(() => document.documentElement.style.overflow), '');
    await tab.click('.watch-card__full');
    await tab.waitForSelector('.watch-card__close');
    await tab.click('.watch-card__close');
    await tab.waitForFunction(() => !document.querySelector('.watch-card__stage.is-expanded'));
    assert.deepEqual(await box(tab, '.watch-card'), before, 'the card is back at its size');
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    const small = await tab.$$eval('.watch-card__controls button', (b) => b.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).length);
    assert.equal(small, 0);
    await tab.close();
  });
});
