/**
 * Lesson editor parity in the browser: what students see can be made with the
 * toolbar and the Insert menu, and saves the same markup as published and AI
 * made lessons. Runs the real RichTextEditor. Skipped without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
export const EDITOR_SOURCE = `import { createRoot } from 'react-dom/client';
import RichTextEditor from '${SRC}/components/instructor/RichTextEditor.jsx';
import { ToastProvider } from '${SRC}/context/ToastContext.jsx';
import { sanitizeRichHtml } from '${SRC}/utils/richText.js';
const root = createRoot(document.getElementById('root'));
window.html = '';
window.show = (html, props = {}) => {
  window.html = html;
  root.render(<ToastProvider><div className="doc-page"><RichTextEditor key={Math.random()} documentKey="t" initialHtml={html} allowFullscreen={false} onChange={(h) => { window.html = h; }} {...props} /></div></ToastProvider>);
};
window.ed = () => document.querySelector('.ProseMirror').editor;
/** Select the given words (first match) inside the editor. */
window.selectWords = (words) => {
  const editor = window.ed();
  let from = null;
  editor.state.doc.descendants((node, pos) => {
    if (from !== null || !node.isText) return;
    const at = node.text.indexOf(words);
    if (at > -1) from = pos + at;
  });
  if (from === null) throw new Error('not found: ' + words);
  editor.commands.focus();
  editor.commands.setTextSelection({ from, to: from + words.length });
  return [from, from + words.length];
};
// The HTML as it is saved: the editor's output through the same allow-list the server applies.
window.getHtml = () => sanitizeRichHtml(window.ed().getHTML());
`;
export const EDITOR_SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/instructor/instructor.css', 'components/common/lesson/lesson.css', 'components/instructor/docEditor.css'];
export const pause = (ms = 120) => new Promise((r) => setTimeout(r, ms));

const WORLD = '<p>World population is the total number of people living on Earth at a given time.</p><p>Current world population: 8.3 billion</p>';

describe('highlight styles', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('editor-parity-styles', EDITOR_SOURCE, EDITOR_SHEETS); });
  after(async () => { await page?.browser.close(); });

  const openMenu = async (tab) => {
    await tab.click('.hl-menu .rte-color__chevron');
    await pause();
  };
  const pick = (tab, name) => tab.evaluate((n) => [...document.querySelectorAll('.hl-menu__item')].find((b) => b.querySelector('.hl-menu__name')?.textContent === n).click(), name);

  test('the menu names every style the lessons use, each with its real look, and Remove highlight', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), WORLD);
    await pause(300);
    await openMenu(tab);
    const items = await tab.$$eval('.hl-menu__item', (nodes) => nodes.map((n) => ({ name: n.querySelector('.hl-menu__name').textContent, title: n.title, bg: getComputedStyle(n.querySelector('.hl-sample')).backgroundColor, img: getComputedStyle(n.querySelector('.hl-sample')).backgroundImage })));
    assert.deepEqual(items.map((i) => i.name), ['Yellow highlight', 'Key term', 'Green highlight', 'Blue highlight', 'Pink highlight', 'Remove highlight']);
    assert.equal(items[0].bg, 'rgb(253, 233, 176)', 'Yellow shows #fde9b0');
    assert.match(items[1].img, /linear-gradient/, 'Key term shows the tan label wash');
    assert.equal(items[0].title, 'Yellow highlight (Ctrl+Shift+H)');
    assert.equal(items[1].title, 'Key term (Ctrl+Shift+K)');
    const focused = await tab.evaluate(() => document.activeElement?.querySelector('.hl-menu__name')?.textContent);
    assert.equal(focused, 'Yellow highlight', 'focus moves into the menu');
    await tab.keyboard.press('ArrowDown');
    assert.equal(await tab.evaluate(() => document.activeElement?.querySelector('.hl-menu__name')?.textContent), 'Key term');
    await tab.keyboard.press('Escape');
    await pause();
    assert.equal(await tab.$('.hl-menu__list'), null, 'Esc closes the menu');
  });

  test('Key term on a phrase gives the same HTML as the AI made lesson, and the same tan look', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), WORLD);
    await pause(300);
    await tab.evaluate(() => window.selectWords('World population'));
    await openMenu(tab);
    await pick(tab, 'Key term');
    await pause();
    const html = await tab.evaluate(() => window.getHtml());
    assert.match(html, /^<p><strong>World population<\/strong> is the total number/);
    const look = await tab.$eval('.ProseMirror p strong', (n) => getComputedStyle(n).backgroundImage);
    assert.match(look, /linear-gradient/);
  });

  test('Yellow highlight marks exactly the selected words; another style changes it; Remove highlight clears it', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), WORLD);
    await pause(300);
    await tab.evaluate(() => window.selectWords('total number'));
    await openMenu(tab);
    await pick(tab, 'Yellow highlight');
    await pause();
    assert.match(await tab.evaluate(() => window.getHtml()), /is the <mark style="background-color: #fde9b0">total number<\/mark> of people/);
    await tab.evaluate(() => window.selectWords('total number'));
    await openMenu(tab);
    assert.equal(await tab.$eval('.hl-menu__item[aria-checked="true"] .hl-menu__name', (n) => n.textContent), 'Yellow highlight', 'the style in use is ticked');
    await pick(tab, 'Key term');
    await pause();
    let html = await tab.evaluate(() => window.getHtml());
    assert.match(html, /is the <strong>total number<\/strong> of people/);
    assert.doesNotMatch(html, /<mark/);
    await tab.evaluate(() => window.selectWords('total number'));
    await openMenu(tab);
    await pick(tab, 'Green highlight');
    await pause();
    html = await tab.evaluate(() => window.getHtml());
    assert.match(html, /<mark style="background-color: #c8f0cf">total number<\/mark>/);
    assert.doesNotMatch(html, /<strong>/);
    await tab.evaluate(() => window.selectWords('total number'));
    await openMenu(tab);
    await pick(tab, 'Remove highlight');
    await pause();
    html = await tab.evaluate(() => window.getHtml());
    assert.doesNotMatch(html, /<mark|<strong>/);
  });

  test('Blue and Pink keep the older highlight colours', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), WORLD);
    await pause(300);
    for (const [name, hex] of [['Blue highlight', '#c9dcfb'], ['Pink highlight', '#fbc9dd']]) {
      await tab.evaluate(() => window.selectWords('people'));
      await openMenu(tab);
      await pick(tab, name);
      await pause();
      assert.match(await tab.evaluate(() => window.getHtml()), new RegExp(`<mark style="background-color: ${hex}">people</mark>`));
    }
  });

  test('keyboard shortcuts: Ctrl+Shift+K for Key term, Ctrl+Shift+H for Yellow highlight; the main button repeats the last style', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), WORLD);
    await pause(300);
    await tab.evaluate(() => window.selectWords('Current world population:'));
    await tab.keyboard.down('Control'); await tab.keyboard.down('Shift'); await tab.keyboard.press('KeyK'); await tab.keyboard.up('Shift'); await tab.keyboard.up('Control');
    await pause();
    assert.match(await tab.evaluate(() => window.getHtml()), /<p><strong>Current world population:<\/strong> 8\.3 billion<\/p>/);
    await tab.evaluate(() => window.selectWords('8.3 billion'));
    await tab.keyboard.down('Control'); await tab.keyboard.down('Shift'); await tab.keyboard.press('KeyH'); await tab.keyboard.up('Shift'); await tab.keyboard.up('Control');
    await pause();
    assert.match(await tab.evaluate(() => window.getHtml()), /<mark style="background-color: #fde9b0">8\.3 billion<\/mark>/);
    assert.equal(await tab.$eval('.hl-menu .rte-color__main', (n) => n.title), 'Yellow highlight (Ctrl+Shift+H)');
    await tab.evaluate(() => window.selectWords('people'));
    await tab.click('.hl-menu .rte-color__main');
    await pause();
    assert.match(await tab.evaluate(() => window.getHtml()), /<mark style="background-color: #fde9b0">people<\/mark>/);
  });

  test('on a phone the menu stays on screen with 44px rows', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.evaluate((h) => window.show(h), WORLD);
    await pause(300);
    await tab.evaluate(() => document.querySelector('.hl-menu').scrollIntoView({ inline: 'center' }));
    await openMenu(tab);
    const box = await tab.$eval('.hl-menu__list', (n) => { const r = n.getBoundingClientRect(); return { left: r.left, right: r.right }; });
    assert.ok(box.left >= 0 && box.right <= 360, JSON.stringify(box));
    const rows = await tab.$$eval('.hl-menu__item', (nodes) => nodes.map((n) => n.getBoundingClientRect().height));
    assert.ok(rows.every((h) => h >= 44), String(rows));
  });
});
