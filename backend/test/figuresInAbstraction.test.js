/**
 * Figures in a 4 A's lesson sit inside the Abstraction, after the block their
 * anchor names (no anchor: at the end of the Abstraction). There is no
 * "Figures and photos" section and no such entry in "On this page". An old
 * format lesson still shows its figures at the end. No sideways scroll at 360 px.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import LessonDocument from '${SRC}/components/common/lesson/LessonDocument.jsx';
const pic = (id, anchor) => ({ assetId: id, type: 'image', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', title: 'Figure ' + id, caption: 'Caption ' + id, credit: 'Photo: test', ...(anchor ? { anchor } : {}) });
const fourAs = {
  activity: { contentBody: '<p>Start here.</p>' },
  analysis: { contentBody: '<p>Think about it.</p>' },
  abstraction: { contentBody: '<h2>Signs</h2><p>First paragraph about signs.</p><p>Second paragraph about mildew.</p><h2>Triangle</h2><p>Host and pathogen.</p>' },
  application: { contentBody: '<p>Use it.</p>' },
};
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    {window.__v === 'old'
      ? <LessonDocument kicker="M" title="Old" html="<h2>One</h2><p>Old text.</p><h2>Two</h2><p>More.</p>" mediaAssets={[pic('o1')]} />
      : <LessonDocument kicker="M" title="New" html="" fourAs={fourAs} mediaAssets={[pic('a', 'Second paragraph about mildew.'), pic('b'), pic('c', 'First paragraph')]} />}
  </MemoryRouter>,
);`;

describe('figures inside the Abstraction', { skip: !CHROME && 'no Chrome' }, () => {
  let newPage;
  let oldPage;
  before(async () => {
    const sheets = ['styles/tokens.css', 'styles/base.css', 'components/common/lesson/lesson-layout.css'];
    newPage = await openPage('fig-abstraction-new', SOURCE, sheets);
    oldPage = await openPage('fig-abstraction-old', SOURCE.replace("createRoot(", "window.__v = 'old';\ncreateRoot("), sheets);
  });
  after(async () => { await newPage?.browser.close(); await oldPage?.browser.close(); });

  test('each figure follows its paragraph; no separate section', async () => {
    const tab = await newPage.tab({ width: 360 });
    await tab.waitForSelector('#four-a-abstraction');
    const order = await tab.$eval('#four-a-abstraction .rich-text', (el) => [...el.children].map((c) => c.matches('.lesson-figure-inline') ? `[${c.querySelector('.lesson-figcard__title').textContent}]` : c.textContent.trim().slice(0, 12)));
    assert.deepEqual(order, ['Signs', 'First paragr', '[Figure c]', 'Second parag', '[Figure a]', 'Triangle', 'Host and pat', '[Figure b]']);
    assert.equal(await tab.$('.lesson-plates'), null);
    assert.doesNotMatch(await tab.evaluate(() => document.body.innerText), /Figures and photos/);
    assert.ok(await tab.$('#four-a-abstraction .lesson-figcard__open[aria-label^="Open larger"]'), 'zoom button kept');
    assert.equal(await tab.$eval('#four-a-abstraction img', (img) => img.getAttribute('loading')), 'lazy');
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll at 360 px');
  });

  test('an old format lesson keeps its figures at the end', async () => {
    const tab = await oldPage.tab({ width: 1366 });
    await tab.waitForSelector('.lesson-plates');
    assert.match(await tab.$eval('.lesson-plates', (el) => el.innerText), /Figures and photos[\s\S]*Figure o1/i);
  });
});
