/**
 * The safe lesson video: poster first, the second address after an error or a
 * 10 second wait, then a friendly card with "Try again". Never a raw address or
 * browser error text, and no link that sends the student to YouTube.
 * The YouTube API is replaced by a stand-in that follows a plan per player.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const machine = await import(pathToFileURL(path.join(FRONTEND, 'src/utils/videoLoad.js')).href);
const { videoReducer, initialVideoState, VIDEO_HOSTS, READY_TIMEOUT_MS, VIDEO_FAILED_TEXT, videoThumbnail } = machine;

describe('the video load steps', () => {
  const run = (...actions) => actions.reduce(videoReducer, initialVideoState);
  test('poster, then loading on the privacy enhanced address, then ready', () => {
    assert.deepEqual(initialVideoState, { phase: 'poster', attempt: 0 });
    assert.deepEqual(run({ type: 'play' }), { phase: 'loading', attempt: 0 });
    assert.deepEqual(run({ type: 'play' }, { type: 'ready', attempt: 0 }), { phase: 'ready', attempt: 0 });
    assert.deepEqual(VIDEO_HOSTS, ['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
    assert.equal(READY_TIMEOUT_MS, 10000);
  });
  test('an error or a timeout tries the second address once, then the friendly card', () => {
    for (const type of ['error', 'timeout']) {
      assert.deepEqual(run({ type: 'play' }, { type, attempt: 0 }), { phase: 'loading', attempt: 1 });
      assert.deepEqual(run({ type: 'play' }, { type, attempt: 0 }, { type, attempt: 1 }), { phase: 'failed', attempt: 1 });
    }
    // An error after the player was ready (a video that cannot play) also moves on.
    assert.deepEqual(run({ type: 'play' }, { type: 'ready', attempt: 0 }, { type: 'error', attempt: 0 }), { phase: 'loading', attempt: 1 });
  });
  test('late events from an old player change nothing; a ready player ignores the timer', () => {
    assert.deepEqual(run({ type: 'play' }, { type: 'error', attempt: 0 }, { type: 'timeout', attempt: 0 }), { phase: 'loading', attempt: 1 });
    assert.deepEqual(run({ type: 'play' }, { type: 'ready', attempt: 0 }, { type: 'timeout', attempt: 0 }), { phase: 'ready', attempt: 0 });
  });
  test('Try again starts over on the first address; the end of the video brings the poster back', () => {
    const failed = run({ type: 'play' }, { type: 'error', attempt: 0 }, { type: 'error', attempt: 1 });
    assert.deepEqual(videoReducer(failed, { type: 'retry' }), { phase: 'loading', attempt: 0 });
    assert.deepEqual(run({ type: 'play' }, { type: 'ready', attempt: 0 }, { type: 'ended' }), initialVideoState);
  });
  test('the thumbnail comes from the video id only', () => {
    assert.equal(videoThumbnail('05ITJlgPcR0'), 'https://i.ytimg.com/vi/05ITJlgPcR0/hqdefault.jpg');
    assert.equal(videoThumbnail('bad"id'), null);
  });
});

test('lesson pages never send students to YouTube and never show raw error text', () => {
  const files = ['components/common/lesson/YouTubePlayer.jsx', 'components/common/lesson/WatchCard.jsx', 'components/common/VideoEmbed.jsx', 'components/common/lesson/PlayerFrame.jsx', 'components/common/lesson/PlayerControls.jsx'];
  for (const file of files) {
    const text = fs.readFileSync(path.join(FRONTEND, 'src', file), 'utf8');
    assert.ok(!/Watch on YouTube/i.test(text), `${file}: Watch on YouTube`);
    assert.ok(!/href=\{?["'`]https?:\/\/(www\.)?(youtube|youtu\.be|vimeo)/i.test(text), `${file}: a link to a video site`);
    assert.ok(!/might be temporarily down|could not play|error\.message|err\.message/i.test(text), `${file}: raw error text`);
  }
  const player = fs.readFileSync(path.join(FRONTEND, 'src/components/common/lesson/YouTubePlayer.jsx'), 'utf8');
  assert.ok(!player.includes('source'), 'the YouTube player has no source link');
  const card = fs.readFileSync(path.join(FRONTEND, 'src/components/common/lesson/WatchCard.jsx'), 'utf8');
  assert.match(card, /const source = media\.kind === 'video-file' \? item\.creditUrl : ''/);
  assert.match(fs.readFileSync(path.join(FRONTEND, 'vercel.json'), 'utf8'), /frame-src 'self' blob: https:\/\/www\.youtube-nocookie\.com https:\/\/www\.youtube\.com https:\/\/player\.vimeo\.com/);
});

const SOURCE = `import { createRoot } from 'react-dom/client';
import WatchCard from '${SRC}/components/common/lesson/WatchCard.jsx';
window.plan = ['ready'];
window.hosts = [];
window.calls = [];
window.YT = { Player: class {
  constructor(node, options) {
    const step = window.plan.shift() ?? 'ready';
    window.hosts.push(options.host);
    this.events = options.events;
    const frame = document.createElement('iframe');
    node.replaceWith(frame);
    this.frame = frame;
    window.player = this;
    if (step === 'ready') setTimeout(() => this.events.onReady({ target: this }), 0);
    if (step === 'error') setTimeout(() => this.events.onError({ data: 150, target: this }), 0);
  }
  getIframe() { return this.frame; }
  getDuration() { return 65; }
  getCurrentTime() { return 0; }
  playVideo() { window.calls.push('play'); this.events.onStateChange({ data: 1, target: this }); }
  pauseVideo() {}
  seekTo() {}
  destroy() { window.calls.push('destroy'); this.frame.remove(); }
} };
createRoot(document.getElementById('root')).render(
  <WatchCard item={{ assetId: 'watch-x', title: 'Signs that a plant is sick', url: 'https://www.youtube.com/watch?v=05ITJlgPcR0', creditUrl: 'https://www.youtube.com/watch?v=05ITJlgPcR0', credit: 'Video by Somebody' }} />,
);
`;

describe('the safe YouTube card in a browser', { skip: !CHROME }, () => {
  let page;
  before(async () => { page = await openPage('video-states', SOURCE, ['components/common/lesson/watch-card.css']); });
  after(async () => { await page?.browser.close(); });

  const state = (tab) => tab.$eval('.watch-card__screen', (n) => n.dataset.videoState);
  const box = (tab) => tab.$eval('.watch-card__screen', (n) => { const r = n.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; });

  test('poster with the thumbnail, a play button and the title; nothing loads before the tap', async () => {
    const tab = await page.tab();
    await tab.waitForSelector('.watch-card__poster');
    assert.equal(await state(tab), 'poster');
    assert.equal(await tab.$eval('.watch-card__poster img', (i) => i.getAttribute('src')), 'https://i.ytimg.com/vi/05ITJlgPcR0/hqdefault.jpg');
    assert.equal(await tab.$eval('.watch-card__poster-title', (n) => n.textContent), 'Signs that a plant is sick');
    assert.equal(await tab.$$eval('iframe', (f) => f.length), 0);
    assert.equal(await tab.evaluate(() => window.hosts.length), 0);
    const links = await tab.$$eval('a', (a) => a.map((x) => x.href));
    assert.deepEqual(links.filter((h) => /youtube|youtu\.be|vimeo/.test(h)), [], 'no link to the video site');
    assert.ok(!(await tab.evaluate(() => document.body.innerText)).match(/Watch on YouTube|Open the source/));
    await tab.close();
  });

  test('loading, then playing on the first address', async () => {
    const tab = await page.tab();
    await tab.evaluate(() => { window.plan = ['silent']; });
    await tab.click('.watch-card__poster');
    await tab.waitForFunction(() => document.querySelector('.watch-card__screen').dataset.videoState === 'loading');
    assert.ok(await tab.$('.watch-card__loading .watch-card__spinner'));
    await tab.evaluate(() => window.player.events.onReady({ target: window.player }));
    await tab.waitForFunction(() => window.calls.includes('play'));
    assert.equal(await state(tab), 'ready');
    assert.deepEqual(await tab.evaluate(() => window.hosts), ['https://www.youtube-nocookie.com']);
    await tab.close();
  });

  test('an error on the first address retries on www.youtube.com, a second error shows the friendly card in the same size, Try again starts over', async () => {
    const tab = await page.tab();
    const before = await box(tab);
    await tab.evaluate(() => { window.plan = ['error', 'error', 'ready']; });
    await tab.click('.watch-card__poster');
    await tab.waitForSelector('.watch-card__failed');
    assert.deepEqual(await tab.evaluate(() => window.hosts), ['https://www.youtube-nocookie.com', 'https://www.youtube.com']);
    assert.equal(await state(tab), 'failed');
    assert.equal(await box(tab), before, 'the 16:9 box keeps its size');
    const text = await tab.$eval('.watch-card__failed', (n) => n.innerText);
    assert.ok(text.includes(VIDEO_FAILED_TEXT));
    assert.ok(!/https?:|youtube|might be temporarily down|ERR_/i.test(text), 'no raw address or error text');
    const again = await tab.$eval('.watch-card__again', (b) => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, text: b.innerText.trim() }; });
    assert.equal(again.text, 'Try again');
    assert.ok(again.h >= 44 && again.w >= 44);
    assert.equal(await tab.$$eval('iframe', (f) => f.length), 0, 'the failed frames are removed');
    await tab.click('.watch-card__again');
    await tab.waitForFunction(() => window.calls.includes('play'));
    assert.equal((await tab.evaluate(() => window.hosts))[2], 'https://www.youtube-nocookie.com');
    await tab.close();
  });

  test('a player that never becomes ready moves to the second address after 10 seconds', { timeout: 30000 }, async () => {
    const tab = await page.tab();
    await tab.evaluate(() => { window.plan = ['silent', 'ready']; });
    await tab.click('.watch-card__poster');
    await new Promise((r) => setTimeout(r, 9000));
    assert.deepEqual(await tab.evaluate(() => window.hosts), ['https://www.youtube-nocookie.com'], 'still waiting before 10 seconds');
    await tab.waitForFunction(() => window.hosts.length === 2, { timeout: 4000 });
    assert.equal((await tab.evaluate(() => window.hosts))[1], 'https://www.youtube.com');
    await tab.waitForFunction(() => window.calls.includes('play'));
    assert.equal(await state(tab), 'ready');
    await tab.close();
  });
});
