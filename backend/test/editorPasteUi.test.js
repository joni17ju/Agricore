/**
 * Copy and paste in the lesson editor keeps the lesson's look: inside the
 * editor, from the Preview, from Google Docs and Word, as plain text, picture
 * files, and "Copy lesson content from another lesson". Runs the real editor
 * in Chrome; skipped without it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { EDITOR_SHEETS, EDITOR_SOURCE, pause } from './editorHarness.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAE0lEQVR42mNk2PWfARswwSYoBQBdtwIFqv2v4AAAAABJRU5ErkJggg==';
const SRC = FRONTEND.replace(/\\/g, '/') + '/src';

/** One of every block a lesson can hold. */
const EVERYTHING = [
  '<h2>World population</h2>',
  '<ul class="lesson-objectives"><li><p>Define world population.</p></li><li><p>Explain why it grows.</p></li></ul>',
  '<p><strong>World population</strong> is the <em>total</em> number of <u>people</u> on Earth; see <a href="https://example.org/pop">the data</a> and <mark style="background-color: #fde9b0">8.3 billion</mark>.</p>',
  '<h3>Food supply</h3>',
  '<ul><li><p>Notes</p><ul><li><p>Rice is a staple food.</p></li></ul></li></ul>',
  '<ul class="lesson-key-terms"><li><p><strong>Food security</strong>: enough safe food for everyone.</p></li></ul>',
  '<div data-callout="tip"><p>Grow more food on the same land.</p></div>',
  '<table><thead><tr><th>Year</th><th>People</th></tr></thead><tbody><tr><td>2025</td><td>8.2 billion</td></tr></tbody></table>',
  `<figure data-layout="center" data-size="medium" data-align="left" data-credit="Photo: DOrSU farm" data-href="https://example.org/rice"><img src="${PNG}" alt="Rice field"><figcaption>Rice field before harvest.</figcaption></figure>`,
  '<div data-video="youtube" data-id="dQw4w9WgXcQ"></div>',
  '<p>End of the section.</p>',
].join('');

describe('copy and paste keeps the lesson look', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  let saved;
  before(async () => {
    page = await openPage('editor-paste', EDITOR_SOURCE, EDITOR_SHEETS);
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), EVERYTHING);
    await pause(300);
    saved = await tab.evaluate(() => window.getHtml());
    await tab.close();
  });
  after(async () => { await page?.browser.close(); });

  test('the sample holds every block and loads without change', () => {
    for (const part of ['lesson-objectives', 'lesson-key-terms', 'data-callout="tip"', '<table>', 'data-size="medium"', 'data-credit=', 'data-video="youtube"', '<mark style="background-color: #fde9b0">', '<u>', '<a href=']) {
      assert.ok(saved.includes(part), `kept ${part}`);
    }
  });

  test('copy puts the editor HTML and plain text on the clipboard, and a paste gives the same lesson back', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => window.show(h), EVERYTHING);
    await pause(300);
    await tab.evaluate(() => { window.ed().commands.focus(); window.ed().commands.selectAll(); });
    const clip = await tab.evaluate(() => window.copyData());
    assert.match(clip.html, /data-pm-slice/, 'the editor marks its own HTML');
    assert.match(clip.html, /data-callout="tip"/);
    assert.match(clip.html, /data-size="medium"/);
    assert.match(clip.text, /World population is the total number of people/);
    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    await tab.evaluate((c) => window.pasteData({ 'text/html': c.html, 'text/plain': c.text }), clip);
    await pause(300);
    assert.equal(await tab.evaluate(() => window.getHtml()), saved);
  });

  test('a section copied from the Preview pastes back as editor blocks', async () => {
    const tab = await page.tab({ width: 1366 });
    const rendered = await tab.evaluate((h) => {
      const box = window.preview(h);
      const out = { html: box.innerHTML, text: box.innerText };
      box.remove();
      return out;
    }, saved);
    assert.match(rendered.html, /lesson-box|callout__label|lesson-table-scroll|video-embed/, 'the Preview draws its own markup');
    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    await tab.evaluate((c) => window.pasteData({ 'text/html': c.html, 'text/plain': c.text }), rendered);
    await pause(300);
    assert.equal(await tab.evaluate(() => window.getHtml()), saved);
  });

  test('Google Docs keeps headings, bold, italic, lists and tables, and drops fonts and colours', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    const docs = '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b"><h1 dir="ltr" style="line-height:1.38"><span style="font-size:20pt;font-family:Arial;color:#ff0000">Soil types</span></h1>'
      + '<p dir="ltr"><span style="font-family:Arial;font-weight:700;color:#333333">Loam</span><span style="font-style:italic"> holds water</span><span style="background-color:#00ff00"> well</span>.</p>'
      + '<ul><li dir="ltr" style="list-style-type:disc"><p dir="ltr"><span style="font-family:Arial">Sand drains fast</span></p></li></ul>'
      + '<div dir="ltr"><table style="border:none"><colgroup><col width="100"></colgroup><tbody><tr><td style="border:1px solid"><p><span>Type</span></p><p><span>Clay</span></p></td></tr></tbody></table></div></b>';
    await tab.evaluate((html) => window.pasteData({ 'text/html': html, 'text/plain': 'Soil types' }), docs);
    await pause(300);
    const html = await tab.evaluate(() => window.getHtml());
    assert.match(html, /^<h2>Soil types<\/h2><p><strong>Loam<\/strong><em> holds water<\/em> well\.<\/p>/);
    assert.match(html, /<ul><li><p>Sand drains fast<\/p><\/li><\/ul>/);
    assert.match(html, /<table><tbody><tr><td>Type<br>Clay<\/td><\/tr><\/tbody><\/table>/);
    assert.doesNotMatch(html, /style=|Arial|font|color|#00ff00/);
  });

  test('Word keeps a table, and a picture saved on the author computer is dropped with a friendly message', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    const word = '<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p class="MsoNormal"><b><span style="font-family:Calibri">Pests</span></b> eat leaves.<o:p></o:p></p>'
      + '<table class="MsoTableGrid"><tr><td><p class="MsoNormal">Aphid<o:p></o:p></p></td><td><p class="MsoNormal">Sucks sap<o:p></o:p></p></td></tr></table>'
      + '<p class="MsoNormal"><img src="file:///C:/Users/x/pic.png" alt="Aphid"></p></body></html>';
    await tab.evaluate((html) => window.pasteData({ 'text/html': html, 'text/plain': 'Pests eat leaves.' }), word);
    await pause(400);
    const html = await tab.evaluate(() => window.getHtml());
    assert.match(html, /<p><strong>Pests<\/strong> eat leaves\.<\/p>/);
    assert.match(html, /<table><tbody><tr><td>Aphid<\/td><td>Sucks sap<\/td><\/tr><\/tbody><\/table>/);
    assert.doesNotMatch(html, /<img|file:/);
    assert.match(await tab.evaluate(() => document.body.innerText), /1 picture could not be pasted because it is saved on another computer/);
  });

  test('Ctrl+Shift+V pastes plain text', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    await tab.evaluate(() => window.pasteData({ 'text/html': '<h2><strong>Big</strong> <mark style="background-color:#fde9b0">title</mark></h2>', 'text/plain': 'Big title' }, true));
    await pause(200);
    assert.equal(await tab.evaluate(() => window.getHtml()), '<p>Big title</p>');
  });

  test('a picture from another website is kept in place, with a message when it cannot be copied in', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    await tab.evaluate(() => window.pasteData({ 'text/html': '<p>Look:</p><img src="https://example.invalid/rice.png" alt="Rice">', 'text/plain': 'Look:' }));
    await pause(1500);
    assert.match(await tab.evaluate(() => window.getHtml()), /<img src="https:\/\/example\.invalid\/rice\.png" alt="Rice"/);
    assert.match(await tab.evaluate(() => document.body.innerText), /1 picture could not be copied from its website/);
  });

  test('a pasted picture file goes through the upload and asks for alt text', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate((h) => { window.uploads = 0; window.show(h, { uploadPicture: async () => { window.uploads += 1; return { pictureId: 'b'.repeat(24) }; } }); }, '<p>One</p>');
    await pause(300);
    await tab.evaluate(async (png) => {
      const blob = await (await fetch(png)).blob();
      const view = window.ed().view;
      view.focus();
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], 'screenshot.png', { type: 'image/png' }));
      view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
    }, PNG);
    await pause(500);
    assert.equal(await tab.evaluate(() => window.uploads), 1);
    assert.match(await tab.evaluate(() => window.getHtml()), /\/lesson-pictures\/b{24}" alt="" data-layout="center">/);
    assert.equal(await tab.evaluate(() => document.activeElement?.closest('.field')?.textContent), 'Alt text (required)');
  });
});

const COPY_SOURCE = `import { createRoot } from 'react-dom/client';
import CopyLessonContent from '${SRC}/components/instructor/CopyLessonContent.jsx';
const LESSON = { _id: 'L2', title: 'Soil and Water', contentFormat: 'four-a', fourAs: { abstraction: { contentBody: '<h2>Soil</h2><p>Loam holds water.</p>' }, activity: { contentBody: '' } } };
window.fetch = async (url) => {
  window.asked = String(url);
  return new Response(JSON.stringify(LESSON), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const structure = [{ module: { _id: 'M1', moduleNumber: 1 }, lessons: [
  { lesson: { _id: 'L1', title: 'World Population', lessonNumber: 1, contentFormat: 'four-a' } },
  { lesson: { _id: 'L2', title: 'Soil and Water', lessonNumber: 2, contentFormat: 'four-a' } },
] }];
window.copied = null;
window.didClose = false;
createRoot(document.getElementById('root')).render(
  <CopyLessonContent isOpen structure={structure} currentLessonId="L1" onClose={() => { window.didClose = true; }} onCopy={(html, where, source) => { window.copied = { html, where, source }; return true; }} />,
);
`;

describe('Copy lesson content from another lesson', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('copy-lesson-content', COPY_SOURCE, EDITOR_SHEETS); });
  after(async () => { await page?.browser.close(); });

  const choose = (tab, label, value) => tab.evaluate((l, v) => {
    const select = [...document.querySelectorAll('select')].find((s) => s.closest('.field')?.textContent.startsWith(l));
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    set.call(select, v);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, label, value);
  const press = (tab, words) => tab.evaluate((w) => [...document.querySelectorAll('.modal button')].find((b) => b.textContent.trim() === w).click(), words);

  test('lists the other lessons, copies the chosen section to the cursor or the end, and explains an empty section', async () => {
    const tab = await page.tab({ width: 360 });
    await pause(300);
    const options = await tab.evaluate(() => [...document.querySelector('select').options].map((o) => o.textContent));
    assert.deepEqual(options, ['Choose a lesson', '1.2 Soil and Water'], 'the lesson being edited is not listed');
    assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('select')[1].options].map((o) => o.textContent)), ['Activity', 'Analysis', 'Abstraction', 'Application']);
    await press(tab, 'Copy here');
    await pause();
    assert.match(await tab.$eval('.modal [role="alert"]', (n) => n.textContent), /Choose a lesson/);
    await choose(tab, 'Lesson', 'L2');
    await choose(tab, 'Section', 'activity');
    await press(tab, 'Copy here');
    await pause(300);
    assert.match(await tab.$eval('.modal [role="alert"]', (n) => n.textContent), /That section is empty/);
    await choose(tab, 'Section', 'abstraction');
    await choose(tab, 'Put the copy', 'end');
    await press(tab, 'Copy here');
    await pause(300);
    assert.match(await tab.evaluate(() => window.asked), /\/lessons\/L2$/);
    assert.deepEqual(await tab.evaluate(() => window.copied), { html: '<h2>Soil</h2><p>Loam holds water.</p>', where: 'end', source: { title: 'Soil and Water', section: 'Abstraction' } });
    assert.equal(await tab.evaluate(() => window.didClose), true, 'closes after copying');
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll at 360 px: ' + await tab.evaluate(() => document.documentElement.scrollWidth));
  });
});

describe('Copy lesson content: wired into the lesson menu', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const page = fs.readFileSync(path.join(here, '../../frontend/src/pages/instructor/LessonEditorPage.jsx'), 'utf8');
  test('the "..." menu opens it and the copy goes into the open section editor', () => {
    assert.match(page, /label: 'Copy lesson content from another lesson'/);
    assert.match(page, /<CopyLessonContent isOpen[\s\S]{0,200}onCopy=\{insertCopied\}/);
    assert.equal(page.match(/editorHandle=\{editorHandle\}/g)?.length, 2, 'both editors (4 A\'s and one page) report themselves');
    assert.match(page, /insertContentAt\(instance\.state\.doc\.content\.size, copied\)/);
  });
});
