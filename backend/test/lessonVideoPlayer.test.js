/**
 * The clean YouTube card: nothing is made before a tap, our controls drive the
 * player, the poster returns at the end, and no style hides or crops the frame.
 * The YouTube API is replaced by a small stand-in. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SOURCE = `import { createRoot } from 'react-dom/client';
import WatchCard from '../../../src/components/common/lesson/WatchCard.jsx';
window.calls = [];
window.made = 0;
window.YT = { Player: class {
  constructor(node, options) {
    window.made += 1;
    window.options = options;
    this.events = options.events;
    const frame = document.createElement('iframe');
    node.replaceWith(frame);
    this.frame = frame;
    window.player = this;
    setTimeout(() => this.events.onReady({ target: this }), 0);
  }
  getIframe() { return this.frame; }
  getDuration() { return 65; }
  getCurrentTime() { return 3; }
  state(data) { this.events.onStateChange({ data, target: this }); }
  playVideo() { window.calls.push('play'); this.state(1); }
  pauseVideo() { window.calls.push('pause'); this.state(2); }
  seekTo(value) { window.calls.push('seek ' + value); }
  mute() { window.calls.push('mute'); }
  unMute() { window.calls.push('unmute'); }
  destroy() { window.calls.push('destroy'); this.frame.remove(); }
} };
createRoot(document.getElementById('root')).render(
  <WatchCard item={{ assetId: 'watch-x', title: 'A video', url: 'https://www.youtube.com/watch?v=Rdq4Lohi3XQ', credit: 'Video by Somebody', description: 'Plants.' }} />,
);
`;

test('no style hides, crops or covers the video frame', () => {
  const style = fs.readFileSync(path.join(FRONTEND, 'src/components/common/lesson/watch-card.css'), 'utf8');
  for (const rule of style.match(/[^{}]*iframe[^{}]*\{[^}]*\}/g) ?? []) {
    assert.doesNotMatch(rule.slice(rule.indexOf('{')), /transform|scale|clip|margin|opacity|visibility|pointer-events/);
  }
});

describe('clean YouTube card', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('video-card', SOURCE, ['components/common/lesson/watch-card.css']); });
  after(async () => { await page?.browser.close(); });

  test('controls drive the player and the poster returns at the end', async () => {
    const tab = await page.tab();
    const click = (text) => tab.$$eval('.watch-card__button', (buttons, label) => buttons.find((b) => b.innerText.trim().startsWith(label)).click(), text);
    await tab.waitForSelector('.watch-card__poster');
    assert.equal(await tab.evaluate(() => window.made), 0);
    assert.equal(await tab.$$eval('iframe', (f) => f.length), 0);

    await click('Play');
    await tab.waitForFunction(() => window.calls.includes('play'));
    const options = await tab.evaluate(() => ({ host: window.options.host, vars: window.options.playerVars }));
    assert.equal(options.host, 'https://www.youtube-nocookie.com');
    assert.equal(options.vars.controls, 0);
    assert.equal(options.vars.rel, 0);
    await tab.waitForFunction(() => document.body.innerText.includes('0:03 / 1:05'));

    await click('Pause');
    await click('Replay');
    await click('Mute');
    await click('Sound off');
    const calls = await tab.evaluate(() => window.calls);
    for (const call of ['pause', 'seek 0', 'mute', 'unmute']) assert.ok(calls.includes(call), call);
    const small = await tab.$$eval('.watch-card__button', (b) => b.filter((x) => x.getBoundingClientRect().height < 48).length);
    assert.equal(small, 0);
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    assert.equal(await tab.$$eval('.watch-card__button', (b) => b.some((x) => x.innerText.includes('Captions'))), false);

    await tab.evaluate(() => window.player.state(0));
    await tab.waitForSelector('.watch-card__poster');
    assert.ok((await tab.evaluate(() => window.calls)).includes('destroy'));
    assert.equal(await tab.$$eval('iframe', (f) => f.length), 0);
    assert.ok(await tab.evaluate(() => document.body.innerText.includes('Video by Somebody')));
    await tab.close();
  });
});
