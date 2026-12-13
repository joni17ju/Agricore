/** Course access management visibility and intentional grant, revoke, and rotation actions. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { after, before, describe, test } from 'node:test';

const FRONTEND = fs.realpathSync.native(path.resolve(new URL('../../frontend', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((candidate) => candidate && fs.existsSync(candidate));
const ENTRY = `import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import { NotificationProvider } from '../../../src/context/NotificationContext.jsx';
import { ToastProvider } from '../../../src/context/ToastContext.jsx';
import RequireRole from '../../../src/routes/RequireRole.jsx';
import { ROLES } from '../../../src/constants/roles.js';
import InstructorLayout from '../../../src/layouts/InstructorLayout.jsx';
import CourseAccessPage from '../../../src/pages/instructor/CourseAccessPage.jsx';
function App({ at }) {
  return <AuthProvider><ToastProvider><NotificationProvider><MemoryRouter initialEntries={[at]}><Routes>
    <Route element={<RequireRole role={ROLES.INSTRUCTOR} />}>
      <Route path="/instructor" element={<InstructorLayout />}>
        <Route index element={<div>Instructor home</div>} />
        <Route path="course-access" element={<CourseAccessPage />} />
      </Route>
    </Route>
    <Route path="/student" element={<div>Student home</div>} />
  </Routes></MemoryRouter></NotificationProvider></ToastProvider></AuthProvider>;
}
window.__mount = (at) => createRoot(document.getElementById('root')).render(<App at={at} />);
`;

let browser;
let bundle;
let styles;

before(async () => {
  if (!CHROME) return;
  const { build } = await import(pathToFileURL(path.join(FRONTEND, 'node_modules/rolldown/dist/index.mjs')).href);
  const dir = path.join(FRONTEND, 'node_modules/.cache/agricore-tests');
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'course-access-entry.jsx');
  fs.writeFileSync(entry, ENTRY);
  const out = path.join(os.tmpdir(), `agricore-course-access-${process.pid}.js`);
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
  styles = ['src/styles/tokens.css', 'src/styles/base.css', 'src/styles/touch.css', 'src/components/common/common.css', 'src/components/layout/layout.css', 'src/components/instructor/instructor.css']
    .map((file) => fs.readFileSync(path.join(FRONTEND, file), 'utf8')).join('\n');
  const puppeteer = createRequire(path.join(FRONTEND, 'package.json'))('puppeteer-core');
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
});

after(async () => { await browser?.close(); });

async function open({ role = 'instructor', canEdit = true, width = 1100 } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.__pageErrors = errors;
  await page.setViewport({ width, height: 900 });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith('http://app.test/')) request.respond({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="root"></div></body></html>' });
    else request.abort();
  });
  await page.goto('http://app.test/');
  await page.evaluate(({ accountRole, access }) => {
    const payload = btoa(JSON.stringify({ sub: 'head-1', role: accountRole })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    localStorage.setItem('agricore.token', `x.${payload}.x`);
    window.__instructors = [
      { _id: 'head-1', firstName: 'Ari', lastName: 'Head', email: 'ari@example.test', status: 'active', canEditCourseContent: access },
      { _id: 'teacher-2', firstName: 'Bina', lastName: 'Teacher', email: 'bina@example.test', status: 'active', canEditCourseContent: false },
    ];
    window.__codeStatus = { configured: true, createdBy: 'Ari Head', updatedAt: '2026-12-13T08:00:00.000Z', rotatedAt: null };
    window.__calls = [];
    window.fetch = async (url, options = {}) => {
      const parsed = new URL(url);
      const method = (options.method ?? 'GET').toUpperCase();
      const body = options.body ? JSON.parse(options.body) : null;
      const route = parsed.pathname.replace(/^\/api/, '');
      window.__calls.push({ method, route, body });
      let status = 200;
      let result = {};
      if (route === '/auth/me') result = { user: { _id: 'head-1', role: accountRole, status: 'active', firstName: 'Ari', lastName: 'Head', email: 'ari@example.test', canEditCourseContent: access } };
      else if (route === '/account-requests') result = { requests: [] };
      else if (route === '/users/instructors/course-access') result = window.__instructors;
      else if (route === '/users/instructor-access-code/status') result = window.__codeStatus;
      else if (route === '/users/instructor-access-code' && method === 'POST') {
        result = { code: 'ABCD2345', createdBy: 'Ari Head', updatedAt: '2026-12-13T08:30:00.000Z', rotatedAt: '2026-12-13T08:30:00.000Z' };
        window.__codeStatus = { configured: true, createdBy: result.createdBy, updatedAt: result.updatedAt, rotatedAt: result.rotatedAt };
      } else if (route.startsWith('/users/') && route.endsWith('/course-access') && method === 'PATCH') {
        const id = route.split('/')[2];
        window.__instructors = window.__instructors.map((item) => item._id === id ? { ...item, canEditCourseContent: body.canEditCourseContent } : item);
        result = window.__instructors.find((item) => item._id === id);
      } else if (route === '/notifications/unread-count') result = { count: 0 };
      else if (route === '/health') result = { status: 'ok' };
      else { status = 404; result = { message: `not stubbed ${method} ${route}` }; }
      return new Response(JSON.stringify(result), { status, headers: { 'Content-Type': 'application/json' } });
    };
  }, { accountRole: role, access: canEdit });
  await page.addStyleTag({ content: styles });
  await page.addScriptTag({ content: bundle });
  await page.evaluate((at) => window.__mount(at), role === 'student' ? '/instructor/course-access' : '/instructor/course-access');
  return { page, errors };
}

const textOf = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const waitText = async (page, text) => {
  try {
    await page.waitForFunction((value) => document.body.innerText.replace(/\s+/g, ' ').includes(value), { timeout: 5000 }, text);
  } catch {
    throw new Error(`Timed out waiting for ${text}; page text: ${await textOf(page)}; calls: ${JSON.stringify(await page.evaluate(() => window.__calls ?? []))}; page errors: ${page.__pageErrors.join(' | ')}`);
  }
};
const clickText = (page, text, rootSelector = 'body') => page.evaluate(({ label, scope }) => {
  const root = document.querySelector(scope);
  const button = [...root.querySelectorAll('button')].find((item) => item.textContent.replace(/\s+/g, ' ').trim() === label);
  if (!button) throw new Error(`Button not found: ${label}`);
  button.click();
}, { label: text, scope: rootSelector });

describe('Course access management UI', { skip: !CHROME && 'Chrome not found' }, () => {
  test('only Course access instructors see the page and nav item', async () => {
    const regular = await open({ canEdit: false });
    await waitText(regular.page, 'Instructor home');
    assert.ok(!(await textOf(regular.page)).includes('Course access'));
    await regular.page.close();

    const student = await open({ role: 'student', canEdit: false });
    await waitText(student.page, 'Student home');
    assert.ok(!(await textOf(student.page)).includes('Instructor permissions'));
    assert.deepEqual([...regular.errors, ...student.errors], []);
    await student.page.close();
  });

  test('grant, confirmed revoke, and confirmed one-time code rotation work on mobile and desktop', async () => {
    for (const width of [360, 1280]) {
      const { page, errors } = await open({ width });
      await waitText(page, 'Instructor permissions');
      assert.ok((await textOf(page)).includes('bina@example.test'));
      await clickText(page, 'Grant access');
      await page.waitForFunction(() => document.body.innerText.includes('Course access') && window.__calls.some((call) => call.method === 'PATCH'));
      assert.ok(await page.evaluate(() => window.__calls.some((call) => call.method === 'PATCH' && call.body.canEditCourseContent === true)));
      await clickText(page, 'Revoke access');
      await waitText(page, 'This instructor will lose access to shared course editing.');
      await clickText(page, 'Revoke access', '.modal__footer');
      await page.waitForFunction(() => window.__calls.some((call) => call.method === 'PATCH' && call.body.canEditCourseContent === false));

      await clickText(page, 'Rotate instructor code');
      await waitText(page, 'A new code will be shown once.');
      await clickText(page, 'Rotate code', '.modal__footer');
      await waitText(page, 'ABCD2345');
      assert.ok((await textOf(page)).includes('shown only once'));
      await clickText(page, 'I saved the code');
      assert.ok(!(await textOf(page)).includes('ABCD2345'));
      assert.deepEqual(errors, []);
      await page.close();
    }
  });
});
