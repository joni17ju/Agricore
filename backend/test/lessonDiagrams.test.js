/**
 * Sharp lesson pictures (2026-12-29): the diagrams are drawn as SVG with real
 * text, 320 units wide, no label under 13 units (12 px on a 360 px phone); the
 * reader shows the drawing in place of the stored picture URL; the enlarge view
 * zooms; a figure made of photos keeps its credits behind the (i) button.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIAGRAMS, drawDiagram, manifest, svgPath } from '../scripts/build-lesson-diagrams.js';
import { MIN_TEXT_PX, verdict } from '../scripts/check-image-quality.js';
import { diagramCredit, diagramFor } from '../../frontend/src/data/lessonDiagrams.js';
import { CHROME, openPage } from './browserPage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LESSONS = path.join(ROOT, 'frontend/public/images/lessons');

describe('the lesson diagrams', () => {
  test('the files and the reader\'s list are the current drawings', () => {
    for (const file of Object.keys(DIAGRAMS)) assert.equal(fs.readFileSync(path.join(LESSONS, svgPath(file)), 'utf8').replace(/\r\n/g, '\n'), drawDiagram(file), file);
    assert.equal(fs.readFileSync(path.join(ROOT, 'frontend/src/data/lessonDiagrams.js'), 'utf8').replace(/\r\n/g, '\n'), manifest());
  });

  test('no label is under 12 px on a phone (a figure is 298 px wide there)', () => {
    for (const file of Object.keys(DIAGRAMS)) {
      const svg = drawDiagram(file);
      const width = Number(svg.match(/viewBox="0 0 (\d+)/)[1]);
      for (const [, size] of svg.matchAll(/<text[^>]*font-size="([\d.]+)"/g)) assert.ok((Number(size) / width) * 298 >= MIN_TEXT_PX, `${file}: ${size}`);
      assert.doesNotMatch(svg, /[\u2013\u2014]/, file);
    }
  });

  test('every diagram a lesson uses has a drawing', () => {
    const dir = path.join(ROOT, 'frontend/src/data/lessonContent');
    let count = 0;
    for (const name of fs.readdirSync(dir)) {
      const source = fs.readFileSync(path.join(dir, name), 'utf8');
      const base = source.match(/const IMG = ['"`]([^'"`]+)/)?.[1] ?? '';
      for (const [, raw] of source.matchAll(/<img src="([^"]+)"/g)) { const src = raw.replace('${IMG}', base); assert.ok(diagramFor(src), src); count += 1; }
    }
    assert.equal(count, Object.keys(DIAGRAMS).length);
  });

  test('other pictures are left alone', () => {
    for (const src of [null, '', '/images/lessons/2/1-symptoms-and-signs.jpg', 'https://example.test/images/lessons/module-1/x.png']) { assert.equal(diagramFor(src), null); assert.equal(diagramCredit(src), null); }
  });
});

describe('the picture quality rule', () => {
  const photo = { src: 'a.webp', natural: 900, height: 600, shown: 600, smallest: 300, bytes: 90000 };
  test('1.5 times as wide as shown is sharp; less is blurry; larger than the file is stretched', () => {
    assert.deepEqual(verdict(photo), []);
    assert.deepEqual(verdict({ ...photo, shown: 601 }), ['blurry']);
    assert.deepEqual(verdict({ ...photo, shown: 901 }), ['stretched']);
  });
  test('small words in a picture and heavy compression are flagged', () => {
    assert.match(verdict({ ...photo, textShare: 0.03 }).join(), /tiny text/);
    assert.deepEqual(verdict({ ...photo, bytes: 5000 }), ['heavy compression']);
    assert.deepEqual(verdict({ src: 'a.svg', natural: 1600, height: 900, shown: 2000, smallest: 298, bytes: 10, textShare: 13 / 320 }), []);
  });
});

describe('a diagram in a lesson', { skip: CHROME ? false : 'Chrome not found' }, () => {
  let page;
  let tab;
  before(async () => {
    page = await openPage('lesson-diagrams', `
      import { createRoot } from 'react-dom/client';
      import { useState } from 'react';
      import { prepareLessonContent, renderLessonContent } from '../../../src/components/common/lesson/lessonContent.jsx';
      import FigureDialog from '../../../src/components/common/lesson/FigureDialog.jsx';
      const html = '<figure data-layout="center"><img src="/images/lessons/module-3/w07-fig1-insect-and-mite.jpg" alt="Insect and mite"><figcaption>Adult insect compared with an adult mite.</figcaption></figure><figure><img src="/images/lessons/2/1-symptoms-and-signs.jpg" alt="Leaf"></figure>';
      const { root } = prepareLessonContent(html);
      function Page() { const [figure, setFigure] = useState(null); return <div className="lesson-prose">{renderLessonContent(root, { onZoom: setFigure })}<FigureDialog figure={figure} onClose={() => setFigure(null)} /></div>; }
      createRoot(document.getElementById('root')).render(<Page />);
    `, ['styles/tokens.css', 'styles/base.css', 'components/common/lesson/lesson.css', 'components/common/lesson/lesson-layout.css', 'components/common/photoInfo.css']);
    tab = await page.tab({ width: 360 });
    await tab.waitForSelector('.lesson-figure img');
  });
  after(async () => { await page?.browser.close(); });

  test('the drawing stands in for the stored picture; a photo stays as it is', async () => {
    const list = await tab.$$eval('.lesson-figure img', (imgs) => imgs.map((i) => [i.getAttribute('src'), i.getAttribute('width'), i.alt, i.loading]));
    assert.deepEqual(list[0], ['/images/lessons/module-3/w07-fig1-insect-and-mite.svg', '1600', 'Insect and mite', 'lazy']);
    assert.equal(list[1][0], '/images/lessons/2/1-symptoms-and-signs.jpg');
  });

  test('the photo credit is behind the (i) button, never a line under the picture', async () => {
    assert.doesNotMatch(await tab.$eval('.lesson-figure', (f) => f.innerText), /CC BY|Photos?:/);
    await tab.click('.lesson-figure .photo-info__btn');
    await tab.waitForSelector('.photo-info__pop');
    assert.match(await tab.$eval('.photo-info__pop', (n) => n.innerText), /Charles J\. Sharp.*Gilles San Martin/s);
    await tab.keyboard.press('Escape');
  });

  test('enlarge: zoom in, fit, then Esc closes and focus goes back', async () => {
    await tab.click('.lesson-figure__zoom');
    await tab.waitForSelector('.zoom-picture');
    const read = () => tab.$eval('.zoom-picture', (z) => [z.querySelector('span').innerText, Math.round(z.querySelector('img').getBoundingClientRect().width)]);
    const [one, width] = await read();
    assert.equal(one, '100%');
    const sizes = await tab.$$eval('.zoom-picture__bar button, .figure-dialog__close', (all) => all.map((b) => [b.offsetWidth, b.offsetHeight]));
    for (const [w, h] of sizes) assert.ok(w >= 44 && h >= 44, `${w}x${h}`);
    await tab.click('.zoom-picture button[aria-label="Zoom in"]');
    const [two, wider] = await read();
    assert.equal(two, '150%');
    assert.ok(Math.abs(wider - width * 1.5) <= 2, `${width} to ${wider}`);
    await tab.click('.zoom-picture__fit');
    assert.deepEqual(await read(), ['100%', width]);
    await tab.keyboard.press('Escape');
    assert.equal(await tab.$('.figure-dialog'), null);
    assert.ok(await tab.evaluate(() => document.activeElement.classList.contains('lesson-figure__zoom')));
  });
});
