/**
 * Golden round trip: every lesson section the app ships with (seed lessons,
 * their 4 A's sections, the expanded lesson text, AI made blocks) opens in
 * the editor and saves back unchanged. And the World Population Abstraction
 * section can be rebuilt with only the Insert menu, the toolbar, the picture
 * bar and typing. Runs the real editor in Chrome; skipped without it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { EDITOR_SHEETS, EDITOR_SOURCE, pause } from './editorHarness.js';
import { lessonSections } from './lessonSections.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `${EDITOR_SOURCE}
import { sanitizeRichHtml as cleanStored } from '${SRC}/utils/richText.js';
window.cleanStored = cleanStored;
`;

/*
 * Two differences that draw the same, and only these, are ignored:
 * - white space between blocks, and runs of spaces (HTML shows one space);
 * - a list item's text with or without its own paragraph: the editor keeps
 *   list text in a paragraph, and lesson.css styles "li > strong" and
 *   "li > p > strong" alike (checked below).
 */
const BLOCK = '(?:p|h2|h3|h4|ul|ol|li|div|figure|figcaption|table|thead|tbody|tr|td|th|img|br)';
const tidy = (html) => html
  .replace(/<li><p>((?:(?!<\/?p>|<\/?li>|<ul|<ol).)*)<\/p><\/li>/g, '<li>$1</li>')
  .replace(/\s+/g, ' ')
  .replace(new RegExp(` ?(</?${BLOCK}\\b[^>]*>) ?`, 'g'), '$1')
  .trim();

describe('golden round trip: every shipped section saves back unchanged', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  let sections;
  before(async () => {
    sections = await lessonSections();
    page = await openPage('editor-golden', SOURCE, EDITOR_SHEETS);
  });
  after(async () => { await page?.browser.close(); });

  test('every seed, 4 A\'s, expanded and AI made section', async () => {
    assert.ok(sections.length > 100, `${sections.length} sections`);
    const tab = await page.tab({ width: 1366 });
    const changed = [];
    for (const section of sections) {
      await tab.evaluate((h) => window.show(h), section.html);
      await pause(60);
      const { want, got } = await tab.evaluate((h) => ({ want: window.cleanStored(h), got: window.getHtml() }), section.html);
      if (tidy(want) !== tidy(got)) {
        const a = tidy(want);
        const b = tidy(got);
        let i = 0;
        while (a[i] === b[i]) i += 1;
        changed.push(`${section.name}\n  was ${a.slice(Math.max(0, i - 50), i + 70)}\n  now ${b.slice(Math.max(0, i - 50), i + 70)}`);
      }
      // A second open and save changes nothing at all.
      await tab.evaluate((h) => window.show(h), got);
      await pause(40);
      if (await tab.evaluate(() => window.getHtml()) !== got) changed.push(`${section.name}: a second save changed it`);
    }
    assert.deepEqual(changed, []);
  });

  test('a list item with or without its own paragraph draws the same', async () => {
    const tab = await page.tab({ width: 1366 });
    const measure = (html) => tab.evaluate((h) => {
      const box = window.preview(h);
      const items = [...box.querySelectorAll('li')].map((li) => {
        const term = li.querySelector('strong');
        const style = getComputedStyle(term);
        return [Math.round(li.getBoundingClientRect().height), style.fontFamily, style.fontWeight, getComputedStyle(li, '::before').content];
      });
      box.remove();
      return items;
    }, html);
    const bare = await measure('<ul><li><strong>Yield loss:</strong> less produce per hectare.</li><li><strong>Quality loss:</strong> spots on fruit.</li></ul>');
    const wrapped = await measure('<ul><li><p><strong>Yield loss:</strong> less produce per hectare.</p></li><li><p><strong>Quality loss:</strong> spots on fruit.</p></li></ul>');
    assert.deepEqual(wrapped, bare);
  });

  test('a dialog whose field takes the focus gives it back to the editor when it closes', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show('<p>See the data</p>'));
    await pause(200);
    await tab.evaluate(() => window.selectWords('the data'));
    await tab.evaluate(() => [...document.querySelectorAll('.rte__toolbar button')].find((b) => b.getAttribute('aria-label') === 'Insert link').click());
    await tab.waitForSelector('.modal input');
    assert.equal(await tab.evaluate(() => document.activeElement?.closest('.field')?.querySelector('label')?.textContent), 'URL', 'the URL field has the focus');
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => !document.querySelector('.modal'));
    await pause(100);
    assert.equal(await tab.evaluate(() => document.activeElement?.classList.contains('ProseMirror')), true, 'back in the editor');
  });

  test('old callouts that hold a list keep it, and a picture alone in a paragraph stays that way', async () => {
    const tab = await page.tab({ width: 1366 });
    const html = '<div data-callout="warning"><p><strong>The three R\'s</strong></p><ul><li>Resistance</li><li>Resurgence</li></ul></div><p><img src="https://example.org/a.png" alt="A field" data-layout="center"></p><p>After</p>';
    await tab.evaluate((h) => window.show(h), html);
    await pause(200);
    assert.equal(tidy(await tab.evaluate(() => window.getHtml())), tidy(html));
  });
});

describe('build the World Population Abstraction section with the toolbar and Insert only', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  let target;
  before(async () => {
    const sections = await lessonSections();
    target = sections.find((s) => s.name === 'M1 L1 expanded (Abstraction)') ?? sections.find((s) => s.name === 'M1 L1 seed lesson');
    page = await openPage('editor-build', SOURCE, EDITOR_SHEETS);
  });
  after(async () => { await page?.browser.close(); });

  test('the rebuilt section saves the same HTML as the published one', async () => {
    const tab = await page.tab({ width: 1366 });
    const want = tidy(await tab.evaluate((h) => window.cleanStored(h), target.html)).replace(/<a href="([^"]+)">\1<\/a>/g, '$1');
    // The plan of UI actions, read from the target's blocks.
    const plan = await tab.evaluate((h) => {
      const box = document.createElement('div');
      box.innerHTML = window.cleanStored(h);
      const inline = (node) => {
        const out = [];
        const walk = (n, marks) => {
          if (n.nodeType === 3) {
            const text = n.nodeValue.replace(/\s+/g, ' ');
            if (text.trim() || (text === ' ' && out.length)) out.push({ text, marks });
            return;
          }
          if (n.nodeType !== 1) return;
          const tag = n.tagName;
          if (tag === 'P' || tag === 'UL' || tag === 'OL') return;
          const next = tag === 'STRONG' || tag === 'B' ? [...marks, 'bold'] : tag === 'EM' || tag === 'I' ? [...marks, 'italic'] : marks;
          if (tag === 'A') { out.push({ text: n.textContent.replace(/\s+/g, ' '), marks, href: n.getAttribute('href') }); return; }
          [...n.childNodes].forEach((c) => walk(c, next));
        };
        [...node.childNodes].forEach((c) => walk(c, []));
        // Trim the ends of a block, as the page shows them.
        if (out.length) {
          out[0].text = out[0].text.replace(/^ /, '');
          out.at(-1).text = out.at(-1).text.replace(/ $/, '');
        }
        return out.filter((run) => run.text);
      };
      const list = (ul) => [...ul.children].map((li) => {
        const lead = li.querySelector(':scope > p') ?? li;
        const nested = li.querySelector(':scope > ul, :scope > ol');
        return { runs: inline(lead), nested: nested ? list(nested) : null };
      });
      return [...box.children].map((el) => {
        const tag = el.tagName;
        if (tag === 'UL' && el.classList.contains('lesson-objectives')) return { kind: 'objectives', items: list(el) };
        if (tag === 'UL') return { kind: 'list', items: list(el) };
        if (tag === 'FIGURE') {
          const img = el.querySelector('img');
          return { kind: 'figure', src: img.getAttribute('src'), alt: img.getAttribute('alt'), caption: el.querySelector('figcaption')?.textContent ?? '' };
        }
        return { kind: tag.toLowerCase(), runs: inline(el) };
      });
    }, target.html);

    await tab.evaluate(() => window.show('<p></p>'));
    await pause(300);
    await tab.evaluate(() => window.ed().commands.focus('end'));

    const tool = async (label) => {
      await tab.evaluate((l) => ([...document.querySelectorAll('.rte__toolbar button')].find((b) => b.getAttribute('aria-label') === l) ?? (() => { throw new Error('toolbar: ' + l); })()).click(), label);
    };
    const insert = async (name) => {
      await tab.click('.rte-insert__button');
      await tab.waitForSelector('.rte-insert__item');
      await tab.evaluate((n) => ([...document.querySelectorAll('.rte-insert__item')].find((b) => b.textContent.startsWith(n)) ?? (() => { throw new Error('insert: ' + n + ' in ' + JSON.stringify([...document.querySelectorAll('.rte-insert__item')].map((b) => b.textContent.slice(0, 30)))); })()).click(), name);
      await pause(80);
    };
    const field = (label, value) => tab.evaluate((l, v) => {
      const input = [...document.querySelectorAll('.modal input')].find((n) => n.closest('.field')?.textContent.includes(l));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, label, value);
    const modalButton = (words) => tab.evaluate((w) => ([...document.querySelectorAll('.modal button')].find((b) => b.textContent.trim() === w) ?? (() => { throw new Error('modal button: ' + w + ' in ' + document.querySelector('.modal')?.textContent.slice(0, 60)); })()).click(), words);
    const typeRuns = async (runs) => {
      for (const run of runs) {
        if (run.marks.includes('bold')) await tool('Bold (Key term in a paragraph)');
        if (run.marks.includes('italic')) await tool('Italic');
        if (run.href) {
          // Insert link with nothing selected asks for the address and the text to show.
          await tool('Insert link');
          await tab.waitForSelector('.modal input');
          await field('URL', run.href);
          await field('Link text', run.text);
          await modalButton('Insert');
          await tab.waitForFunction(() => !document.querySelector('.modal'));
          await tab.waitForFunction(() => document.activeElement?.classList.contains('ProseMirror'));
          await tab.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        } else {
          await tab.keyboard.type(run.text);
        }
        if (run.marks.includes('italic')) await tool('Italic');
        if (run.marks.includes('bold')) await tool('Bold (Key term in a paragraph)');
      }
    };
    const typeList = async (items, top = true) => {
      let ready = true;
      for (const item of items) {
        if (!ready) await tab.keyboard.press('Enter');
        await typeRuns(item.runs);
        ready = false;
        if (item.nested) {
          await tab.keyboard.press('Enter');
          await tab.keyboard.press('Tab');
          await typeList(item.nested, false);
          await tab.keyboard.press('Enter');
          await tab.keyboard.down('Shift');
          await tab.keyboard.press('Tab');
          await tab.keyboard.up('Shift');
          ready = true;
        }
      }
      if (!top) return;
      if (!ready) await tab.keyboard.press('Enter');
      await tab.keyboard.press('Enter'); // an empty item leaves the list
    };

    for (const [index, block] of plan.entries()) {
      try {
      if (block.kind === 'objectives') {
        await insert('Learning objectives');
        await typeList(block.items);
      } else if (block.kind === 'h2') {
        await insert('Numbered section');
        await typeRuns(block.runs);
        await tab.keyboard.press('ArrowDown');
      } else if (block.kind === 'h3') {
        await tool('Subheading (numbered subsection)');
        await typeRuns(block.runs);
        await tab.keyboard.press('Enter');
      } else if (block.kind === 'p') {
        await typeRuns(block.runs);
        await tab.keyboard.press('Enter');
      } else if (block.kind === 'list') {
        await tool('Bulleted list');
        await typeList(block.items);
      } else if (block.kind === 'figure') {
        await insert('Picture');
        await tab.waitForSelector('.modal input');
        await field('image URL', block.src);
        await field('Alt text', block.alt);
        await modalButton('Insert');
        await tab.waitForSelector('.picture-bar');
        await tab.evaluate(() => ([...document.querySelectorAll('.picture-bar button')].find((b) => b.getAttribute('aria-label') === 'Caption') ?? (() => { throw new Error('picture bar: ' + [...document.querySelectorAll('.picture-bar button')].map((b) => b.getAttribute('aria-label')).join('|')); })()).click());
        // Caption puts the caret under the picture: type it there.
        await pause(60);
        await tab.keyboard.type(block.caption);
        await tab.evaluate(() => window.ed().commands.focus('end'));
      } else {
        throw new Error(`no toolbar route for <${block.kind}>`);
      }
      } catch (err) {
        throw new Error(`block ${index} (${block.kind}): ${err.message}\nso far: ${(await tab.evaluate(() => window.getHtml())).slice(-300)}`);
      }
      await pause(20);
    }
    // Typing a web address makes it a link (the editor's autolink); the published
    // References list has them as plain text. A link whose text is its own address
    // counts as that address.
    const plainLinks = (html) => html.replace(/<a href="([^"]+)">\1<\/a>/g, '$1');
    const got = plainLinks(tidy(await tab.evaluate(() => window.getHtml())));
    let i = 0;
    while (want[i] === got[i] && i < want.length) i += 1;
    assert.equal(got, want, `first difference at ${i}:\n want ${want.slice(Math.max(0, i - 80), i + 80)}\n got  ${got.slice(Math.max(0, i - 80), i + 80)}`);
  });
});
