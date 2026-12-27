/**
 * The small "Used in" line above the lesson editor (admin only) and its
 * popover, the yellow "Saving creates a new version" bar, and the student
 * count the editor reads it from. Browser parts skip without Chrome.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { showVersionBar, VERSION_BAR_TEXT } from '../../frontend/src/utils/versionBar.js';
import { seedFixture, startTestServer } from './helpers.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const SRC = FRONTEND.replace(/\\/g, '/') + '/src';
const SOURCE = `import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SyllabusUsageLine } from '${SRC}/components/instructor/SyllabusContentNotice.jsx';
const versions = [
  { _id: 'v1', versionNumber: 1, title: 'Official Syllabus 2027', status: 'published', assignedBatches: [{ name: 'A.Y. 2026-2027' }], mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }] },
  { _id: 'v2', versionNumber: 2, title: 'Revised Syllabus', status: 'published', assignedBatches: [], mapping: [{ moduleId: 'm1', lessonIds: ['l1'] }] },
  { _id: 'v3', versionNumber: 3, title: 'Other', status: 'published', assignedBatches: [], mapping: [{ moduleId: 'm1', lessonIds: ['l9'] }] },
];
const root = createRoot(document.getElementById('root'));
window.show = (lessonId) => root.render(<MemoryRouter><p><button type="button" id="outside">Outside</button></p><SyllabusUsageLine versions={versions} lessonId={lessonId} /></MemoryRouter>);
`;
const SHEETS = ['styles/tokens.css', 'styles/base.css', 'components/common/common.css', 'components/instructor/docEditor.css'];
const pause = (ms = 120) => new Promise((r) => setTimeout(r, ms));

describe('the "Used in" line', { skip: !CHROME && 'Chrome not found' }, () => {
  let page;
  before(async () => { page = await openPage('editor-notice', SOURCE, SHEETS); });
  after(async () => { await page?.browser.close(); });

  test('one line names the version and batch; the info button is a 44px target', async () => {
    const tab = await page.tab({ width: 360 });
    await tab.evaluate(() => window.show('l1'));
    await pause();
    assert.equal(await tab.$eval('.syllabus-usage__text', (n) => n.textContent), 'Used in v1.0 Official Syllabus 2027 (A.Y. 2026-2027) and 1 more');
    const box = await tab.$eval('.syllabus-usage__info', (n) => { const r = n.getBoundingClientRect(); return [r.width, r.height]; });
    assert.ok(box[0] >= 44 && box[1] >= 44, `info button ${box}`);
    assert.equal(await tab.$('.syllabus-usage__popover'), null, 'closed at first');
    const wide = await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.ok(wide, 'no sideways scroll');
    const cut = await tab.$eval('.syllabus-usage__text', (n) => { const c = getComputedStyle(n); return [c.textOverflow, c.whiteSpace, n.scrollWidth <= n.clientWidth]; });
    assert.deepEqual(cut, ['clip', 'normal', true], 'the line wraps; it is never cut off with dots');
  });

  test('the popover lists every version and batch, links to a draft, and closes with Esc and outside taps', async () => {
    const tab = await page.tab({ width: 1366 });
    await tab.evaluate(() => window.show('l1'));
    await pause();
    await tab.click('.syllabus-usage__info');
    await pause();
    const pop = await tab.$eval('.syllabus-usage__popover', (n) => n.textContent);
    assert.match(pop, /Learning content updates keep the syllabus version, curriculum and student records intact\./);
    assert.match(pop, /v1\.0 Official Syllabus 2027A\.Y\. 2026-2027/);
    assert.match(pop, /v2\.0 Revised SyllabusNo assigned batches/);
    assert.doesNotMatch(pop, /Other/, 'only versions that use this lesson');
    assert.equal(await tab.$eval('.syllabus-usage__action', (n) => n.textContent.trim()), 'Create a draft for curriculum revisions');
    assert.match(await tab.$eval('.syllabus-usage__action', (n) => n.getAttribute('href')), /course-content\?syllabus=v1$/);
    assert.equal(await tab.$eval('.syllabus-usage__info', (n) => n.getAttribute('aria-expanded')), 'true');
    await tab.keyboard.press('Escape');
    await pause();
    assert.equal(await tab.$('.syllabus-usage__popover'), null, 'Esc closes it');
    assert.equal(await tab.evaluate(() => document.activeElement?.className), 'syllabus-usage__info', 'focus goes back to the button');
    await tab.click('.syllabus-usage__info');
    await pause();
    await tab.click('#outside');
    await pause();
    assert.equal(await tab.$('.syllabus-usage__popover'), null, 'a tap outside closes it');
  });

  test('a lesson no version uses says so, with no draft link', async () => {
    const tab = await page.tab({ width: 412 });
    await tab.evaluate(() => window.show('l5'));
    await pause();
    assert.equal(await tab.$eval('.syllabus-usage__text', (n) => n.textContent), 'Not used in a syllabus version yet');
    await tab.click('.syllabus-usage__info');
    await pause();
    assert.equal(await tab.$('.syllabus-usage__action'), null);
  });
});

describe('the lesson editor page', () => {
  const page = read('frontend/src/pages/instructor/LessonEditorPage.jsx');
  test('the long green box is gone; the line sits under the title for admins only', () => {
    assert.doesNotMatch(page, /<SyllabusContentNotice/);
    assert.match(page, /usage=\{adminRole \? <SyllabusUsageLine/);
    assert.match(page, /doc-editor__title--read">\{title\}<\/h1>\}\r?\n\s*\{usage\}/);
  });
  test('the yellow bar shows only while editing a published lesson with students, and hides for the session', () => {
    assert.match(page, /showVersionBar\(\{ canEdit, draftOpen, tab, isPublished: lesson\.isPublished, studentCount, hidden: barHidden \}\)/);
    assert.match(page, /\{VERSION_BAR_TEXT\}/);
    assert.match(page, /sessionStorage\.setItem\(barKey, '1'\)/);
  });
});

describe('the yellow "This lesson is live" bar', () => {
  const base = { canEdit: true, draftOpen: true, tab: 'content', isPublished: true, studentCount: 3, hidden: false };
  test('the text is the new sentence', () => {
    assert.equal(VERSION_BAR_TEXT, 'This lesson is live. Saving makes a new version. Students keep their scores and progress.');
  });
  test('a Draft never shows it, even with student progress', () => {
    assert.equal(showVersionBar({ ...base, isPublished: false }), false);
    assert.equal(showVersionBar({ ...base, isPublished: false, studentCount: 0 }), false);
  });
  test('a Published lesson no student has used never shows it', () => {
    assert.equal(showVersionBar({ ...base, studentCount: 0 }), false);
  });
  test('a Published lesson with students shows it, until it is closed', () => {
    assert.equal(showVersionBar(base), true);
    assert.equal(showVersionBar({ ...base, hidden: true }), false);
  });
  test('only the people who can edit see it, and only on the Edit tab', () => {
    assert.equal(showVersionBar({ ...base, canEdit: false }), false);
    assert.equal(showVersionBar({ ...base, tab: 'preview' }), false);
  });
});

describe('student count for the editor', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).map((model) => model.deleteMany?.({})));
    fx = await seedFixture(ctx);
  });

  test('staff get studentCount; students never do', async () => {
    const id = String(fx.lesson._id);
    const three = await ctx.call('GET', `/lessons/${id}`, { token: fx.tokens.admin });
    assert.equal(three.status, 200);
    assert.equal(three.body.studentCount, 3, 'the fixture has three students on this lesson');
    await ctx.models.Progress.deleteMany({ lessonId: fx.lesson._id });
    const none = await ctx.call('GET', `/lessons/${id}`, { token: fx.tokens.teachA });
    assert.equal(none.body.studentCount, 0);
    const student = await ctx.call('GET', `/lessons/${id}`, { token: fx.tokens.ana });
    assert.equal(student.body.studentCount, undefined);
  });
});
