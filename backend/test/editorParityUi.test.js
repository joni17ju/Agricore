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
import { editorHtml } from '${SRC}/components/instructor/editorBlocks.jsx';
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
window.getHtml = () => sanitizeRichHtml(editorHtml(window.ed()));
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

describe('blocks from the Insert menu', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('editor-parity-blocks', EDITOR_SOURCE, EDITOR_SHEETS); });
  after(async () => { await page?.browser.close(); });

  const insert = async (tab, label) => {
    await tab.click('.rte-insert__button');
    await pause();
    await tab.evaluate((l) => [...document.querySelectorAll('.rte-insert__item')].find((b) => b.textContent.startsWith(l)).click(), label);
    await pause();
  };
  const barClick = (tab, label) => tab.evaluate((l) => {
    const button = [...document.querySelectorAll('.block-bar button')].find((b) => b.getAttribute('aria-label') === l);
    if (!button) throw new Error('no button ' + l);
    button.click();
  }, label);
  const fresh = async (tab, html = '<p>Start</p>') => {
    await tab.evaluate((h) => window.show(h), html);
    await pause(300);
    await tab.evaluate(() => { window.ed().commands.focus('end'); });
  };

  test('every block has an icon and a one line description', async () => {
    const tab = await page.tab({ width: 1366 });
    await fresh(tab);
    await tab.click('.rte-insert__button');
    await pause();
    const items = await tab.$$eval('.rte-insert__item', (nodes) => nodes.map((n) => ({ text: n.textContent, icon: Boolean(n.querySelector('svg')), hint: n.querySelector('small')?.textContent ?? '' })));
    const names = items.map((i) => i.text);
    for (const name of ['Learning objectives', 'Numbered section', 'Notes list', 'Key terms', 'Table', 'Picture', 'Video', 'Divider line']) assert.ok(names.some((n) => n.startsWith(name)), `${name} in ${names}`);
    assert.ok(items.every((i) => i.icon && i.hint.length > 5), 'icon and description on each');
  });

  test('Learning objectives: created like the AI box, then objectives are added, reordered and removed inside it', async () => {
    const tab = await page.tab({ width: 1366 });
    await fresh(tab, '<p></p>');
    await insert(tab, 'Learning objectives');
    await tab.keyboard.type('Explain the relationship of world population and food supply.');
    assert.equal(await tab.evaluate(() => window.getHtml()), '<ul class="lesson-objectives"><li><p>Explain the relationship of world population and food supply.</p></li></ul>');
    assert.match(await tab.$eval('.block-bar', (n) => n.textContent), /Learning objectives/);
    await barClick(tab, 'Add objective');
    await pause();
    await tab.keyboard.type('Describe food security.');
    await barClick(tab, 'Move objective up');
    await pause();
    assert.equal(await tab.evaluate(() => window.getHtml()), '<ul class="lesson-objectives"><li><p>Describe food security.</p></li><li><p>Explain the relationship of world population and food supply.</p></li></ul>');
    await barClick(tab, 'Remove this objective');
    await pause();
    assert.equal(await tab.evaluate(() => window.getHtml()), '<ul class="lesson-objectives"><li><p>Explain the relationship of world population and food supply.</p></li></ul>');
    const look = await tab.$eval('.ProseMirror ul.lesson-objectives', (n) => ({ label: getComputedStyle(n, '::before').content, top: getComputedStyle(n).borderTopWidth }));
    assert.match(look.label, /Learning objectives/i, 'the box shows its title');
  });

  test('Numbered section: auto numbered, and the numbers follow when sections move', async () => {
    const tab = await page.tab({ width: 1366 });
    await fresh(tab, '<h2>Food security</h2><p>Text</p>');
    await insert(tab, 'Numbered section');
    await tab.keyboard.type('Population growth');
    let html = await tab.evaluate(() => window.getHtml());
    assert.equal(html, '<h2>Food security</h2><p>Text</p><h2>Population growth</h2>');
    const before = await tab.$$eval('.ProseMirror h2', (nodes) => nodes.map((n) => getComputedStyle(n, '::before').content));
    assert.ok(before.every((c) => /counter/.test(c)), `numbered by counters: ${before}`);
    await barClick(tab, 'Move up (Alt+Up)');
    await barClick(tab, 'Move up (Alt+Up)');
    await pause();
    html = await tab.evaluate(() => window.getHtml());
    assert.match(html, /^<h2>Population growth<\/h2><h2>Food security<\/h2>/);
  });

  test('Notes list: a bold label with notes under it, drawn with the left rule', async () => {
    const tab = await page.tab({ width: 1366 });
    await fresh(tab, '<p></p>');
    await insert(tab, 'Notes list');
    await tab.keyboard.type('Availability');
    assert.equal(await tab.evaluate(() => window.getHtml()), '<ul><li><p><strong>Availability</strong></p><ul><li><p>First note</p></li></ul></li></ul>');
    const rule = await tab.$eval('.ProseMirror ul ul', (n) => getComputedStyle(n).borderLeftStyle);
    assert.equal(rule, 'solid');
  });

  test('Table: header row, Tab through cells, a row at the end, add and remove rows and columns', async () => {
    const tab = await page.tab({ width: 1366 });
    await fresh(tab, '<p></p>');
    await insert(tab, 'Table');
    await tab.keyboard.type('Group');
    await tab.keyboard.press('Tab');
    await tab.keyboard.type('Example');
    for (let i = 0; i < 2; i += 1) await tab.keyboard.press('Tab');
    await tab.keyboard.type('Insect');
    let html = await tab.evaluate(() => window.getHtml());
    assert.equal(html, '<table><thead><tr><th>Group</th><th>Example</th><th>Column 3</th></tr></thead><tbody><tr><td>Insect</td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></tbody></table>');
    for (let i = 0; i < 6; i += 1) await tab.keyboard.press('Tab');
    assert.equal(await tab.$$eval('.ProseMirror tbody tr', (r) => r.length), 3, 'Tab in the last cell adds a row');
    await barClick(tab, 'Remove this row');
    await tab.evaluate(() => window.selectWords('Column 3'));
    await pause();
    await barClick(tab, 'Remove this column');
    await pause();
    html = await tab.evaluate(() => window.getHtml());
    assert.equal(html, '<table><thead><tr><th>Group</th><th>Example</th></tr></thead><tbody><tr><td>Insect</td><td></td></tr><tr><td></td><td></td></tr></tbody></table>');
    await barClick(tab, 'Add column to the right');
    await pause();
    assert.equal(await tab.$$eval('.ProseMirror thead th', (r) => r.length), 3);
  });

  test('a stored table opens and saves unchanged (it used to turn into loose paragraphs)', async () => {
    const tab = await page.tab({ width: 1366 });
    const stored = '<table><thead><tr><th>Group</th><th>Example</th><th>Crop</th></tr></thead><tbody><tr><td>Insect</td><td>Cacao pod borer</td><td>Cacao</td></tr><tr><td><strong>Pathogen</strong></td><td>Rice blast (fungus)</td><td>Rice</td></tr></tbody></table>';
    await fresh(tab, stored);
    assert.equal(await tab.evaluate(() => window.getHtml()), stored);
  });

  test('any block moves, duplicates, removes, and the caret gets out above and below', async () => {
    const tab = await page.tab({ width: 1366 });
    await fresh(tab, '<p>One</p><div data-callout="tip"><p>Remember this</p></div><p>Two</p>');
    await tab.evaluate(() => window.selectWords('Remember'));
    await pause();
    assert.match(await tab.$eval('.block-bar', (n) => n.getAttribute('aria-label')), /Box tools/);
    await barClick(tab, 'Move up (Alt+Up)');
    await pause();
    assert.match(await tab.evaluate(() => window.getHtml()), /^<div data-callout="tip"><p>Remember this<\/p><\/div><p>One<\/p>/);
    await barClick(tab, 'Duplicate');
    await pause();
    assert.equal((await tab.evaluate(() => window.getHtml())).match(/data-callout/g).length, 2);
    await barClick(tab, 'Remove box');
    await pause();
    assert.equal((await tab.evaluate(() => window.getHtml())).match(/data-callout/g).length, 1);
    await tab.evaluate(() => window.selectWords('Remember'));
    await barClick(tab, 'Add a line above');
    await pause();
    await tab.keyboard.type('Above the box');
    assert.match(await tab.evaluate(() => window.getHtml()), /^<p>Above the box<\/p><div data-callout="tip">/);
    await tab.evaluate(() => window.selectWords('Remember'));
    await tab.keyboard.down('Alt'); await tab.keyboard.press('ArrowDown'); await tab.keyboard.up('Alt');
    await pause();
    assert.match(await tab.evaluate(() => window.getHtml()), /<p>One<\/p><div data-callout="tip">/, 'Alt+Down moves it');
    const sizes = await tab.$$eval('.block-bar button', (nodes) => nodes.map((n) => Math.min(n.getBoundingClientRect().width, n.getBoundingClientRect().height)));
    assert.ok(sizes.every((s) => s >= 44), `44px targets: ${sizes}`);
  });

  test('on a phone the block bar stays inside the page', async () => {
    const tab = await page.tab({ width: 360 });
    await fresh(tab, '<p>One</p><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table><p>Two</p>');
    await tab.evaluate(() => window.selectWords('1'));
    await pause();
    const box = await tab.$eval('.block-bar', (n) => { const r = n.getBoundingClientRect(); return { left: r.left, right: r.right }; });
    assert.ok(box.left >= 0 && box.right <= 360, JSON.stringify(box));
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways page scroll');
  });
});
