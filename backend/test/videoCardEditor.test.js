/**
 * The video card block in the real lesson editor: add, edit, size, move (buttons,
 * arrow keys, dragging), remove, the limit of three, only in the Abstraction;
 * older cards open as blocks exactly where students see them, in every lesson;
 * students see the same card at the chosen place and size. Then the Look button
 * and the small instruction box.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import cards from '../content/animations.js';
import { sanitizeLessonHtml } from '../utils/lessonHtml.js';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { EDITOR_SHEETS, EDITOR_SOURCE, pause } from './editorHarness.js';
import { lessonSections } from './lessonSections.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import { cardsToBlocks } from '${SRC}/components/common/lesson/lessonContent.jsx';
import LessonDocument from '${SRC}/components/common/lesson/LessonDocument.jsx';
import LessonLook from '${SRC}/components/instructor/LessonLook.jsx';
import { StepText } from '${SRC}/components/instructor/StepInstruction.jsx';
import { readInstruction } from '${SRC}/utils/stepInstruction.js';
${EDITOR_SOURCE}
window.cardsToBlocks = cardsToBlocks;
window.readInstruction = readInstruction;
window.asked = [];
window.answer = { ok: true, provider: 'youtube', id: 'AAAAAAAAAAA', title: 'Title from YouTube', author: 'Farm Channel' };
window.checkVideo = async (url) => { window.asked.push(url); return window.answer; };
window.edit = (html, props = {}) => window.show(html, { allowVideoCards: true, checkVideo: window.checkVideo, ...props });
window.student = (html, mediaAssets = [], theme) => {
  const box = document.createElement('div');
  document.body.append(box);
  const fourAs = { activity: { contentBody: '', questions: [] }, analysis: { contentBody: '', questions: [] }, abstraction: { contentBody: html, questions: [] }, application: { contentBody: '', questions: [] } };
  flushSync(() => createRoot(box).render(<MemoryRouter><LessonDocument kicker="M" title="L" fourAs={fourAs} mediaAssets={mediaAssets} theme={theme} /></MemoryRouter>));
  return box;
};
function Look() {
  const [theme, setTheme] = useState('classic');
  return <ToastProvider><LessonLook value={theme} onChange={setTheme} /><div className="doc-page"><RichTextEditor documentKey="t" initialHtml={'<h2>Pests</h2><p>Text</p>'} allowFullscreen={false} onChange={() => {}} theme={theme} /></div></ToastProvider>;
}
window.look = () => root.render(<Look />);
function Step({ html }) {
  const [value, setValue] = useState(html);
  window.stepValue = value; window.setStep = setValue;
  return <ToastProvider><div className="doc-page"><StepText value={value} onChange={setValue}><p id="rich">full editor</p></StepText></div></ToastProvider>;
}
window.step = (html) => root.render(<Step key={Math.random()} html={html} />);
`;
const card = (id = 'BBBBBBBBBBB', extra = '') => `<div data-video="youtube" data-id="${id}" data-card="true" data-size="medium" data-title="Old title" data-notice="Look at the wings."${extra}></div>`;
const shape = (tab) => tab.evaluate(() => { const out = []; window.ed().state.doc.forEach((n) => out.push(n.type.name === 'videoCard' ? `[${n.attrs.videoId}]` : n.textContent)); return out.join('|').replace(/\|$/, ''); });
const press = (tab, label) => tab.evaluate((l) => [...document.querySelectorAll('button')].filter((b) => b.offsetParent).find((b) => b.textContent.trim() === l || b.getAttribute('aria-label') === l).click(), label);
const fill = (tab, label, value) => tab.evaluate((l, v) => {
  const field = [...document.querySelectorAll('.vc-form .field, .vc-form label')].map((x) => [x.textContent, x.querySelector('input, textarea') ?? document.getElementById(x.getAttribute('for'))]).find(([t, i]) => t.startsWith(l) && i)[1];
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, v);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}, label, value);

describe('video cards in the editor', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('video-card-editor', SOURCE, [...EDITOR_SHEETS, 'components/instructor/lessonThemes.css']); });
  after(async () => { await page?.browser.close(); });
  const open = async (html, { width = 1366, props = {} } = {}) => {
    const tab = await page.tab({ width });
    await tab.evaluate((h, p) => window.edit(h, p), html, props);
    await tab.waitForSelector('.ProseMirror');
    await pause(150);
    return tab;
  };
  const insertMenu = (tab) => tab.evaluate(async () => {
    document.querySelector('.rte-insert__button').click();
    await new Promise((r) => setTimeout(r, 80));
    return [...document.querySelectorAll('.rte-insert__item strong')].map((n) => n.textContent);
  });

  test('Insert, Video card: a wrong or blocked video is refused kindly, a good one lands after the paragraph', async () => {
    const tab = await open('<p>One.</p><p>Two.</p><p>Three.</p>');
    await tab.evaluate(() => window.selectWords('Two'));
    assert.ok((await insertMenu(tab)).includes('Video card'));
    await tab.evaluate(() => [...document.querySelectorAll('.rte-insert__item')].find((n) => n.textContent.startsWith('Video card')).click());
    await tab.waitForSelector('.vc-form');
    await fill(tab, 'Video link', 'https://example.com/movie');
    await press(tab, 'Add');
    await pause();
    assert.match(await tab.$eval('.vc-form', (n) => n.textContent), /Paste a YouTube or Vimeo link/);
    assert.deepEqual(await tab.evaluate(() => window.asked), [], 'another site is not even asked');
    await tab.evaluate(() => { window.answer = { ok: false, message: 'This video cannot play inside a lesson.' }; });
    await fill(tab, 'Video link', 'https://youtu.be/AAAAAAAAAAA');
    await press(tab, 'Add');
    await pause();
    assert.match(await tab.$eval('.vc-form', (n) => n.textContent), /cannot play inside a lesson/);
    assert.equal(await shape(tab), 'One.|Two.|Three.');
    await tab.evaluate(() => { window.answer = { ok: true, provider: 'youtube', id: 'AAAAAAAAAAA', title: 'Title from YouTube', author: 'Farm Channel' }; });
    await fill(tab, 'What to notice', 'See the <b>eggs</b>.');
    await press(tab, 'Add');
    await pause(300);
    assert.equal(await shape(tab), 'One.|Two.|[AAAAAAAAAAA]|Three.');
    const html = await tab.evaluate(() => window.getHtml());
    assert.equal(html, '<p>One.</p><p>Two.</p><div data-video="youtube" data-id="AAAAAAAAAAA" data-card="true" data-size="medium" data-title="Title from YouTube" data-notice="See the beggs/b." data-credit="Video by Farm Channel"></div><p>Three.</p>');
    assert.equal(sanitizeLessonHtml(html), html, 'the server stores the same bytes');
    await tab.close();
  });

  test('size, edit, undo and remove', async () => {
    const tab = await open(`<p>One.</p>${card('BBBBBBBBBBB', ' data-about="Old words" data-credit="Video by Old"')}<p>Two.</p>`);
    const width = () => tab.$eval('.vc .watch-card', (n) => Math.round(n.getBoundingClientRect().width));
    const widths = [];
    for (const size of ['small', 'medium', 'large', 'full']) {
      await tab.select('.vc-bar__size select', size);
      await pause(60);
      widths.push(await width());
      assert.ok((await tab.evaluate(() => window.getHtml())).includes(`data-size="${size}"`));
    }
    assert.deepEqual([...widths].sort((a, b) => a - b), widths);
    assert.equal(new Set(widths).size, 4, `four different widths: ${widths}`);

    await press(tab, 'Edit');
    await tab.waitForSelector('.vc-popover');
    await fill(tab, 'What to notice', 'Count the legs.');
    await press(tab, 'Save');
    await pause();
    assert.deepEqual(await tab.evaluate(() => window.asked), [], 'the same video is not checked again');
    let html = await tab.evaluate(() => window.getHtml());
    assert.ok(html.includes('data-notice="Count the legs."') && html.includes('data-about="Old words"'));
    await press(tab, 'Edit');
    await tab.waitForSelector('.vc-popover');
    await fill(tab, 'Video link', 'https://youtu.be/AAAAAAAAAAA');
    await press(tab, 'Save');
    await pause();
    html = await tab.evaluate(() => window.getHtml());
    assert.ok(html.includes('data-id="AAAAAAAAAAA"') && !html.includes('Old words') && html.includes('data-credit="Video by Farm Channel"'));
    assert.equal(await tab.evaluate(() => window.asked.length), 1);

    await press(tab, 'Remove the video card');
    await pause(250);
    await press(tab, 'Remove');
    await pause(200);
    assert.equal(await shape(tab), 'One.|Two.');
    await tab.evaluate(() => window.ed().commands.undo());
    await pause();
    assert.equal(await shape(tab), 'One.|[AAAAAAAAAAA]|Two.');
    await tab.close();
  });

  test('moves with the buttons and with the arrow keys on the handle; Enter edits; the focus stays on the handle', async () => {
    const tab = await open(`<p>One.</p><h2>Two</h2><ul><li><p>Three</p></li></ul>${card()}<p>Four.</p>`);
    await press(tab, 'Move up');
    await pause();
    assert.equal(await shape(tab), 'One.|Two|[BBBBBBBBBBB]|Three|Four.');
    await tab.focus('.vc-bar__handle');
    for (const want of ['One.|[BBBBBBBBBBB]|Two|Three|Four.', '[BBBBBBBBBBB]|One.|Two|Three|Four.', '[BBBBBBBBBBB]|One.|Two|Three|Four.']) {
      await tab.keyboard.press('ArrowUp');
      await pause(160);
      assert.equal(await shape(tab), want);
      assert.ok(await tab.evaluate(() => document.activeElement.classList.contains('vc-bar__handle')), 'the handle keeps the focus');
    }
    assert.ok(await tab.$eval('.vc-bar [aria-label="Move up"]', (b) => b.disabled));
    for (let i = 0; i < 5; i += 1) { await tab.keyboard.press('ArrowDown'); await pause(160); }
    assert.equal(await shape(tab), 'One.|Two|Three|Four.|[BBBBBBBBBBB]');
    assert.ok(await tab.$eval('.vc-bar [aria-label="Move down"]', (b) => b.disabled));
    assert.match(await tab.$eval('.rte__said', (n) => n.textContent), /moved down\. It is block 5 of 5/);
    await tab.keyboard.press('Enter');
    await tab.waitForSelector('.vc-popover');
    assert.equal(await tab.evaluate(() => document.activeElement.value), 'Old title', 'the title field has the focus');
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => !document.querySelector('.vc-popover') && document.activeElement.dataset?.vc === 'edit', { timeout: 5000 });
    await tab.close();
  });

  test('dragging the handle puts the card between two paragraphs, with a line that shows where', async () => {
    const tab = await open(`${card()}<p>One.</p><p>Two.</p><p>Three.</p>`);
    await tab.setViewport({ width: 1366, height: 1300 });
    const at = (selector) => tab.$eval(selector, (n) => { const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, bottom: r.bottom }; });
    const from = await at('.vc-bar__handle');
    const two = await tab.evaluate(() => { const r = [...document.querySelectorAll('.ProseMirror > p')].find((p) => p.textContent === 'Two.').getBoundingClientRect(); return { x: r.x + 20, y: r.bottom - 2 }; });
    await tab.mouse.move(from.x, from.y);
    await tab.mouse.down();
    await tab.mouse.move(two.x, two.y - 40, { steps: 5 });
    await tab.mouse.move(two.x, two.y, { steps: 3 });
    assert.equal(await tab.$$eval('.vc-drop-line', (n) => n.length), 1);
    await tab.mouse.up();
    await pause(200);
    assert.equal(await shape(tab), 'One.|Two.|[BBBBBBBBBBB]|Three.');
    assert.equal(await tab.$('.vc-drop-line'), null);
    await tab.close();
  });

  test('three cards at most, also when pasting; a pasted card keeps everything', async () => {
    const tab = await open(`<p>One.</p>${card('BBBBBBBBBB1')}${card('BBBBBBBBBB2')}<p>Two.</p>`);
    await tab.evaluate(() => window.ed().commands.focus('end'));
    await tab.evaluate((h) => window.pasteData({ 'text/html': h, 'text/plain': 'x' }), card('BBBBBBBBBB3'));
    await pause();
    assert.equal((await shape(tab)).match(/\[/g).length, 3);
    assert.ok((await tab.evaluate(() => window.getHtml())).includes(card('BBBBBBBBBB3')));
    await tab.evaluate((h) => { window.ed().commands.focus('start'); window.pasteData({ 'text/html': h, 'text/plain': 'x' }); }, card('BBBBBBBBBB4'));
    await pause();
    assert.equal((await shape(tab)).match(/\[/g).length, 3);
    assert.match(await tab.evaluate(() => document.body.innerText), /up to 3 video cards/);
    await press(tab, 'Video card');
    await pause();
    assert.equal(await tab.$('.vc-form'), null);
    await tab.close();
  });

  test('pasting a video link opens the form in the Abstraction and stays a link elsewhere; other steps have no video tools', async () => {
    const inside = await open('<p>One.</p>');
    await inside.evaluate(() => { window.ed().commands.focus('end'); window.pasteData({ 'text/plain': 'https://youtu.be/AAAAAAAAAAA' }); });
    await inside.waitForSelector('.vc-form');
    assert.equal(await inside.$eval('.vc-form input', (n) => n.value), 'https://youtu.be/AAAAAAAAAAA');
    await inside.close();
    const other = await open('<p>One.</p>', { props: { allowVideoCards: false } });
    assert.ok(!(await insertMenu(other)).some((name) => /video/i.test(name)));
    assert.equal(await other.$('.rte__tool[aria-label="Video card"]'), null);
    await other.evaluate((h) => { window.ed().commands.focus('end'); window.pasteData({ 'text/html': h, 'text/plain': 'x' }); }, card());
    await other.evaluate(() => window.pasteData({ 'text/plain': 'https://youtu.be/AAAAAAAAAAA' }));
    await pause();
    const html = await other.evaluate(() => window.getHtml());
    assert.ok(!html.includes('data-video'), html);
    assert.ok(html.includes('https://youtu.be/AAAAAAAAAAA'));
    await other.close();
  });

  test('an old plain video still opens and is saved unchanged', async () => {
    const old = '<p>One.</p><div data-video="youtube" data-id="AAAAAAAAAAA"></div><p>Two.</p>';
    const tab = await open(old);
    assert.equal(await tab.evaluate(() => window.getHtml()), old);
    await tab.close();
  });

  test('the editor and the student page draw the same card, at the same size; phones get the full width', async () => {
    const html = `<p>One.</p>${card()}<p>Two.</p>`;
    for (const width of [1366, 360]) {
      const tab = await open(html, { width });
      const result = await tab.evaluate((h) => {
        const box = window.student(h);
        const clean = (n) => { const c = n.cloneNode(true); c.removeAttribute('inert'); c.removeAttribute('aria-labelledby'); c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); return c.outerHTML; };
        const a = document.querySelector('.vc .watch-card');
        const b = box.querySelector('.watch-card');
        return { same: clean(a) === clean(b), before: b.previousElementSibling.textContent, after: b.nextElementSibling.textContent, share: b.getBoundingClientRect().width / b.parentElement.getBoundingClientRect().width, links: [...b.querySelectorAll('a')].length, play: Boolean(b.querySelector('button')), inert: b.hasAttribute('inert') };
      }, html);
      assert.deepEqual({ ...result, share: Math.round(result.share * 100) }, { same: true, before: 'One.', after: 'Two.', share: width === 360 ? 100 : 70, links: 0, play: true, inert: false });
      await tab.close();
    }
  });

  test('older cards: students still see them, and the editor opens them as a block at the same place, in all 27 lessons that have one', async () => {
    const all = await lessonSections();
    const tab = await open('<p></p>');
    let found = 0;
    for (const entry of cards) {
      const named = (kind) => all.find((s) => s.name === `M${entry.moduleNumber} L${entry.lessonNumber} ${kind}`);
      const section = named('expanded (Abstraction)') ?? named('seed lesson');
      found += 1;
      const figure = { assetId: 'f1', type: 'image', url: '/images/x.jpg', title: 'Photo', caption: '', anchor: '' };
      const result = await tab.evaluate((html, media) => {
        const words = (box) => [...box.querySelectorAll('.lesson-prose > *')].map((n) => (n.classList.contains('watch-card') ? `CARD ${n.dataset.size} ${n.textContent}` : n.textContent));
        const opened = window.cardsToBlocks(html, media);
        const again = window.cardsToBlocks(opened.html, opened.mediaAssets);
        const old = window.student(html, media);
        const now = window.student(opened.html, opened.mediaAssets);
        const both = window.student(opened.html, media);
        const out = { old: words(old), now: words(now), both: words(both), converted: opened.converted, left: opened.mediaAssets.map((m) => m.assetId), again: again.converted };
        for (const box of [old, now, both]) box.remove();
        return out;
      }, section.html, [entry.asset, figure]);
      assert.equal(result.converted, 1, section.name);
      assert.equal(result.again, 0);
      assert.deepEqual(result.left, ['f1'], 'the photos stay in the media list');
      assert.equal(result.old.filter((w) => w.startsWith('CARD')).length, 1, `${section.name}: shown once from the old fields`);
      assert.deepEqual(result.now, result.old, `${section.name}: the same place and words`);
      assert.deepEqual(result.both, result.old, `${section.name}: never shown twice`);
    }
    assert.equal(found, 27);
    await tab.close();
  });

  test('all 28 lessons open in the editor with their card, and nothing is lost', async () => {
    const all = await lessonSections();
    const sections = all.filter((s) => s.name.includes('expanded (Abstraction)'));
    const names = new Set(all.map((s) => s.name.match(/^M\d+ L\d+/)?.[0]).filter(Boolean));
    assert.equal(names.size, 28);
    const tab = await page.tab({ width: 1366 });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e)));
    for (const name of names) {
      const section = sections.find((s) => s.name.startsWith(`${name} `)) ?? all.find((s) => s.name === `${name} seed lesson`);
      const entry = cards.find((c) => `M${c.moduleNumber} L${c.lessonNumber}` === name);
      const result = await tab.evaluate(async (html, media) => {
        const opened = window.cardsToBlocks(html, media);
        window.edit(opened.html);
        await new Promise((r) => setTimeout(r, 120));
        const words = (h) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.textContent.replace(/\s+/g, ''); };
        return { same: words(window.getHtml()) === words(html), cards: document.querySelectorAll('.vc').length, blocks: window.ed().state.doc.childCount };
      }, section.html, entry ? [entry.asset] : []);
      assert.ok(result.same, `${name}: the same words`);
      assert.equal(result.cards, entry ? 1 : 0, name);
      assert.ok(result.blocks > 1, name);
    }
    assert.deepEqual(errors, []);
    await tab.close();
  });

  test('the Look button changes the writing page right away and works with the keyboard', async () => {
    for (const width of [1366, 360]) {
      const tab = await page.tab({ width });
      await tab.evaluate(() => window.look());
      await tab.waitForSelector('.ProseMirror');
      assert.equal(await tab.$eval('.lesson-look__button', (n) => n.textContent), 'Look: Classic');
      const style = () => tab.evaluate(() => { const s = document.querySelector('.rte__surface'); const h = s.querySelector('h2'); return [s.dataset.lessonTheme, getComputedStyle(s).backgroundColor, getComputedStyle(h).fontFamily, getComputedStyle(h).color].join(' / '); });
      const before = await style();
      await tab.focus('.lesson-look__button');
      await tab.keyboard.press('Enter');
      await tab.waitForSelector('.lesson-look__popover');
      assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-checked')), 'true');
      await tab.keyboard.press('ArrowRight');
      await tab.keyboard.press('Enter');
      await pause();
      const next = await style();
      assert.notEqual(next, before);
      assert.match(next, /^meadow/);
      assert.equal(await tab.$eval('.lesson-look__button', (n) => n.textContent), 'Look: Meadow');
      const fits = await tab.evaluate(() => { const r = document.querySelector('.lesson-look__popover').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; });
      assert.ok(fits, `${width}: the window fits`);
      await tab.keyboard.press('Escape');
      assert.equal(await tab.$('.lesson-look__popover'), null);
      assert.ok(await tab.evaluate(() => document.activeElement.classList.contains('lesson-look__button')));
      await tab.close();
    }
  });

  test('the other steps have a small plain box that keeps the text; a formatted text keeps the full editor', async () => {
    const tab = await page.tab({ width: 1366 });
    const openStep = async (html) => { await tab.evaluate((h) => window.step(h), html); await pause(80); };
    await openStep('<p>Look at R&amp;D, 5 &lt; 6.</p><p>Then answer.</p>');
    assert.equal(await tab.$eval('textarea', (n) => n.value), 'Look at R&D, 5 < 6.\nThen answer.');
    assert.match(await tab.$eval('.step-instruction', (n) => n.textContent), /Short instruction for students \(optional\)/);
    assert.equal(await tab.$('.rte'), null, 'no big editor');
    assert.deepEqual(await tab.$eval('textarea', (n) => [n.rows, n.maxLength]), [3, 300]);
    assert.equal(await tab.evaluate(() => window.stepValue), '<p>Look at R&amp;D, 5 &lt; 6.</p><p>Then answer.</p>', 'opening changes nothing');
    await tab.focus('textarea');
    await tab.keyboard.press('End');
    await tab.keyboard.down('Control'); await tab.keyboard.press('End'); await tab.keyboard.up('Control');
    await tab.keyboard.type(' <b>Go</b> now ');
    assert.equal(await tab.evaluate(() => window.stepValue), '<p>Look at R&amp;D, 5 &lt; 6.</p><p>Then answer. &lt;b&gt;Go&lt;/b&gt; now</p>');
    assert.match(await tab.$eval('textarea', (n) => n.value), / now $/, 'typing a space is not eaten');
    assert.equal(sanitizeLessonHtml(await tab.evaluate(() => window.stepValue)), await tab.evaluate(() => window.stepValue));
    await openStep(`<p>${'long words '.repeat(40)}</p>`);
    assert.ok((await tab.$eval('textarea', (n) => n.value)).length > 300, 'an older long text stays whole');
    for (const html of ['<ul><li><p>a</p></li></ul>', '<p>a <strong>b</strong></p>', '<p>a</p><img src="/x.png" alt="">', '<h2>a</h2>', '<p data-align="center">a</p>']) {
      await openStep(html);
      assert.ok(await tab.$('#rich'), `full editor for ${html}`);
    }
    await openStep('');
    assert.ok(await tab.$('textarea'));
    // No shipped lesson needs the full editor in these steps.
    const intros = (await lessonSections()).filter((s) => /^M\d+ L\d+ (activity|analysis|application)$/.test(s.name));
    assert.equal(intros.length, 84);
    assert.deepEqual(await tab.evaluate((list) => list.filter((s) => !window.readInstruction(s.html).isPlain).map((s) => s.name), intros), []);
    await tab.close();
  });
});
