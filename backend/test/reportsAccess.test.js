/**
 * Who may reach the report and export endpoints, and what never leaves the server: students get
 * 403 on every report or export; instructors get 403 on the admin reports; no response or file
 * holds a password, a hash, a token or a section password.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { TEST_SECTION_PASSWORD, startTestServer } from './helpers.js';
import { readBinary, seedClass } from './reportsFixture.js';

const SECRET = /passwordHash|joinPassword|\$2[aby]\$|resetToken|verificationToken|Bearer |eyJ[A-Za-z0-9_-]{10,}/;

describe('report and export access', () => {
  let ctx;
  let data;
  before(async () => {
    ctx = await startTestServer();
    data = await seedClass(ctx);
  });
  after(async () => { await ctx?.stop(); });
  const get = (path, who) => ctx.call('GET', path, { token: data.fx.tokens[who] });

  const REPORTS = [
    '/admin/reports',
    '/admin/reports/export?type=gradebook&format=xlsx',
    '/admin/reports/export?type=progress&format=csv',
    '/admin/reports/export?type=students&format=csv',
    '/instructor/reports/export?type=gradebook&format=csv&section=all',
    '/performance',
    '/performance/export.csv',
    '/instructor/dashboard',
    '/instructor/dashboard/export.csv',
  ];

  test('students cannot reach any report or export (403)', async () => {
    for (const path of REPORTS) assert.equal((await get(path, 'ana')).status, 403, path);
    assert.equal((await get(`/instructor/reports/export?type=student&format=csv&id=${data.top._id}`, 'ana')).status, 403);
    assert.equal((await ctx.call('GET', '/admin/reports')).status, 401, 'signed out');
  });

  test('instructors cannot reach the admin reports (403)', async () => {
    for (const path of REPORTS.filter((p) => p.startsWith('/admin'))) assert.equal((await get(path, 'teachA')).status, 403, path);
  });

  test('no password, hash, token or section password in any response or file', async () => {
    const texts = [];
    texts.push(JSON.stringify((await get('/admin/reports', 'admin')).body));
    for (const [path, who] of [
      ['/admin/reports/export?type=gradebook&format=xlsx', 'admin'],
      ['/admin/reports/export?type=progress&format=xlsx', 'admin'],
      ['/admin/reports/export?type=students&format=xlsx', 'admin'],
      ['/admin/reports/export?type=gradebook&format=csv', 'admin'],
      ['/instructor/reports/export?type=gradebook&format=xlsx&section=all', 'teachA'],
      [`/instructor/reports/export?type=student&format=xlsx&id=${data.top._id}`, 'teachA'],
      [`/instructor/reports/export?type=student&format=csv&id=${data.top._id}`, 'teachA'],
    ]) {
      const file = await readBinary(ctx.base, path, data.fx.tokens[who]);
      assert.equal(file.status, 200, path);
      // An xlsx is a zip: read the sheet XML as text (exceljs writes it uncompressed enough to search after inflating).
      const { default: ExcelJS } = await import('exceljs');
      if (path.includes('xlsx')) {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(file.buffer);
        texts.push(wb.worksheets.flatMap((w) => w.getSheetValues().flat()).map((v) => (typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? ''))).join(' '));
      } else {
        texts.push(file.buffer.toString('utf8'));
      }
    }
    for (const text of texts) {
      assert.doesNotMatch(text, SECRET);
      assert.ok(!text.includes(TEST_SECTION_PASSWORD), 'no section password');
    }
  });
});
