/**
 * Tables in lessons: the server keeps them on save (they used to be unwrapped
 * into loose text), with no attributes, and students see them as tables in a
 * box that scrolls sideways on a phone. Browser part skips without Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { sanitizeLessonHtml } from '../utils/lessonHtml.js';
import { CHROME, FRONTEND, openPage } from './browserPage.js';

const TABLE = '<table><thead><tr><th>Group</th><th>Example</th><th>Crop</th></tr></thead><tbody><tr><td>Insect</td><td>Cacao pod borer</td><td><strong>Cacao</strong></td></tr></tbody></table>';

describe('tables on the server', () => {
  test('a table is kept exactly', () => {
    assert.equal(sanitizeLessonHtml(TABLE), TABLE);
  });
  test('table attributes and styles are removed, scripts still go', () => {
    const dirty = '<table border="1" style="color:red" onclick="x()"><tbody><tr><td colspan="2" class="c">A<script>alert(1)</script></td></tr></tbody></table>';
    assert.equal(sanitizeLessonHtml(dirty), '<table><tbody><tr><td>A</td></tr></tbody></table>');
  });
});

const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { prepareLessonContent, renderLessonContent } from '${SRC}/components/common/lesson/lessonContent.jsx';
const root = createRoot(document.getElementById('root'));
window.show = (html) => root.render(<div className="lesson-prose rich-text">{renderLessonContent(prepareLessonContent(html).root)}</div>);
`;

describe('tables on the student side', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('lesson-tables', SOURCE, ['styles/tokens.css', 'styles/base.css', 'components/common/lesson/lesson.css']); });
  after(async () => { await page?.browser.close(); });

  test('drawn as a table in its own sideways scroll box; the page never scrolls sideways', async () => {
    const tab = await page.tab({ width: 360 });
    const wide = TABLE.replace('<th>Crop</th>', '<th>Crop</th><th>Where it is found on the farm</th><th>What it damages most</th>');
    await tab.evaluate((h) => window.show(h), wide);
    await new Promise((r) => setTimeout(r, 150));
    const out = await tab.evaluate(() => {
      const box = document.querySelector('.lesson-table-scroll');
      return { cells: document.querySelectorAll('th, td').length, overflow: getComputedStyle(box).overflowX, label: box.getAttribute('aria-label'), page: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.equal(out.cells, 8);
    assert.equal(out.overflow, 'auto');
    assert.equal(out.label, 'Table');
    assert.ok(out.page, 'no sideways page scroll');
  });
});
