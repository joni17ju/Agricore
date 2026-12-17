import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const FRONTEND = fs.realpathSync.native(path.join(ROOT, 'frontend'));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((p) => p && fs.existsSync(p));

const ENTRY = `import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { SchoolYearFilter, SectionFilter } from '../../../src/components/instructor/InstructorWidgets.jsx';

const years = [
  { _id: 'y1', name: 'A.Y. 2026-2027', isCurrent: true },
  { _id: 'y2', name: 'A.Y. 2025-2026', isCurrent: false },
];
const sectionsByYear = {
  y1: [{ _id: 's1', sectionName: 'BSA 1-A', schoolYear: years[0].name }, { _id: 's2', sectionName: 'BSA 1-B', schoolYear: years[0].name }],
  y2: [{ _id: 's3', sectionName: 'BSA 1-A', schoolYear: years[1].name }],
};
const students = [
  { sectionId: 's1' }, { sectionId: 's1' }, { sectionId: 's2' }, { sectionId: 's3' },
];

function Harness() {
  const [yearId, setYearId] = useState('y1');
  const [sectionId, setSectionId] = useState('');
  const sections = sectionsByYear[yearId];
  const count = students.filter((student) => (!sectionId || student.sectionId === sectionId) && sections.some((section) => section._id === student.sectionId)).length;
  return <MemoryRouter><main style={{ width: '100%' }}>
    <header><SchoolYearFilter years={years} value={yearId} onChange={(next) => { setYearId(next); setSectionId(''); }} />
      <SectionFilter sections={sections} value={sectionId} onChange={setSectionId} allLabel="Filter by Section" /></header>
    <p aria-label="Dashboard students">Students: {count}</p>
  </main></MemoryRouter>;
}
window.__mount = () => createRoot(document.getElementById('root')).render(<Harness />);
`;

let browser;
let bundle;
before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'section-filter-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-section-filter-${process.pid}.js`);
  await build({
    input: entry,
    platform: 'browser',
    logLevel: 'silent',
    moduleTypes: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.jpg': 'empty', '.mp3': 'empty' },
    transform: { define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_API_URL': '"http://api.test/api"', 'process.env.NODE_ENV': '"production"' } },
    output: { file: out, format: 'iife', codeSplitting: false },
  });
  bundle = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  fs.rmSync(entry, { force: true });
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); });

async function open(width) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 600 });
  await page.setContent('<!doctype html><html><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => window.__mount());
  await page.waitForSelector('select[aria-label="Filter by section"]');
  return page;
}

test('section filter shows names only, scopes options and statistics by school year', { skip: !CHROME && 'Chrome is not installed' }, async () => {
  const page = await open(1366);
  const options = async () => page.$$eval('select[aria-label="Filter by section"] option', (items) => items.map((item) => item.textContent));
  assert.deepEqual(await options(), ['Filter by Section', 'BSA 1-A', 'BSA 1-B']);
  assert.equal(await page.$eval('[aria-label="Filter by school year"]', (el) => el.value), 'y1');
  assert.equal(await page.$eval('[aria-label="Dashboard students"]', (el) => el.textContent), 'Students: 3');

  await page.select('[aria-label="Filter by section"]', 's2');
  assert.equal(await page.$eval('[aria-label="Dashboard students"]', (el) => el.textContent), 'Students: 1');

  await page.select('[aria-label="Filter by school year"]', 'y2');
  assert.deepEqual(await options(), ['Filter by Section', 'BSA 1-A']);
  assert.equal(await page.$eval('[aria-label="Filter by section"]', (el) => el.value), '', 'changing year clears a section that is no longer available');
  assert.equal(await page.$eval('[aria-label="Dashboard students"]', (el) => el.textContent), 'Students: 1');
  await page.close();
});

for (const width of [360, 1366]) {
  test(`filter layout fits ${width}px`, { skip: !CHROME && 'Chrome is not installed' }, async () => {
    const page = await open(width);
    const box = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, width: document.documentElement.clientWidth }));
    assert.ok(box.scrollWidth <= box.width, `no horizontal overflow at ${width}px`);
    await page.close();
  });
}

test('production performance page keeps its filters (section with its school year, module, dates, status) connected to the server numbers', () => {
  // The Student Performance redesign: one filter row in the address bar; each section label carries its school year.
  const source = fs.readFileSync(path.join(FRONTEND, 'src/pages/instructor/StudentPerformancePage.jsx'), 'utf8');
  assert.match(source, /const filters = readFilters\(params\);/);
  assert.match(source, /useAsync\(\(\) => getStudentPerformancePage\(filters\), \[filterKey\]\)/);
  assert.match(source, /<FilterBar\s+options=\{data\.options\}/);
  const server = fs.readFileSync(path.join(FRONTEND, '../backend/utils/studentPerformance.js'), 'utf8');
  assert.match(server, /sections: sections\.map\(\(s\) => \(\{ id: String\(s\._id\), label: formatSectionLabel\(s\) \}\)\)/);
});
