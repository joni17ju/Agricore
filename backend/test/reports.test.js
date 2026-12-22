/**
 * Admin Reports and the grades exports: real numbers from fixtures, the one module score rule
 * (equal to Student Performance), Remarks, blank vs 0, the pass mark from the single constant,
 * the Excel file read back (title, header, cells, formulas, frozen panes, filter), CSV BOM,
 * quoting and formula safety, plural grammar, no long dashes, and an activity log entry per
 * export.
 */
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { PASS_MARK } from '../utils/studentStatus.js';
import { REMARKS, remarksOf, sectionDisplayName, studentsText } from '../utils/gradebook.js';
import { exportFileName, safeFilePart, toCsv } from '../utils/reportExport.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);
const LONG_DASH = /[–—]/;

export async function readCsv(base, path, token) {
  const file = await readBinary(base, path, token);
  return { ...file, body: new TextDecoder('utf-8', { ignoreBOM: true }).decode(file.buffer) };
}

export async function readBinary(base, path, token) {
  const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: response.status, headers: response.headers, buffer: Buffer.from(await response.arrayBuffer()) };
}

export async function seedClass(ctx) {
  const fx = await seedFixture(ctx, { moduleFields: { title: 'Pest Basics' } });
  const { User, Lesson, Mission, MissionAttempt, Progress, Module, Section } = ctx.models;
  await Section.updateOne({ _id: fx.sectionA._id }, { $set: { sectionName: 'BSA  1 - A' } });
  await Section.updateOne({ _id: fx.sectionB._id }, { $set: { sectionName: 'BSA 1-B' } });
  const lesson2 = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Natural enemies' });
  const mission2 = await Mission.create({ lessonId: lesson2._id, levelNumber: 1, maxXP: 100, scenarioData: { title: 'Second', scenarios: [] } });
  const module2 = await Module.create({ moduleNumber: 2, title: 'Weeds', gameType: 'decision-making' });
  const lesson3 = await Lesson.create({ moduleId: module2._id, lessonNumber: 1, title: 'Weed kinds' });
  const mission3 = await Mission.create({ lessonId: lesson3._id, levelNumber: 1, maxXP: 100, scenarioData: { title: 'Third', scenarios: [] } });
  const make = async (first, last, section, extra = {}) => {
    const user = await User.create({ role: 'student', firstName: first, lastName: last, email: `${first.toLowerCase()}@class.agricore.local`, passwordHash: 'x', sectionId: section._id, status: 'active', ...extra });
    await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: ago(60) } });
    return user;
  };
  const top = await make('Tala', 'Reyes', fx.sectionA);
  const low = await make('Lito', 'Bautista', fx.sectionA);
  const quiet = await make('Quinn', 'Abad', fx.sectionA);
  const formula = await make('=HYPERLINK("x")', 'Cruz, Jr.', fx.sectionB);
  const at = (student, mission, score, days) => ({ studentId: student._id, missionId: mission._id, score, xpEarned: score, timeSpentSeconds: 60, isPassed: score >= PASS_MARK, attemptedAt: ago(days) });
  await MissionAttempt.create([
    at(top, fx.mission, 80, 2), at(top, fx.mission, 95, 1), at(top, mission2, 90, 1), at(top, mission3, 85, 1),
    at(low, fx.mission, 50, 2), at(low, fx.mission, 60, 1),
    at(formula, fx.mission, 75, 3),
  ]);
  await Progress.create([
    { studentId: top._id, lessonId: lesson2._id, status: 'completed' },
    { studentId: top._id, lessonId: lesson3._id, status: 'completed' },
    { studentId: top._id, lessonId: fx.lesson._id, status: 'completed' },
  ].filter(Boolean)).catch(() => {});
  await Progress.updateOne({ studentId: top._id, lessonId: fx.lesson._id }, { $set: { status: 'completed' } }, { upsert: true });
  // The fixture's own students (example.test emails) are test accounts and never counted.
  return { fx, top, low, quiet, formula, module2, mission2, mission3 };
}

describe('gradebook rules', () => {
  test('one section display name, plural grammar, safe file names', () => {
    assert.equal(sectionDisplayName('  BSA  1 - A '), 'BSA 1-A');
    assert.equal(studentsText(1), '1 student');
    assert.equal(studentsText(2), '2 students');
    assert.equal(studentsText(0), '0 students');
    assert.equal(safeFilePart('A.Y. 2026-2027'), 'AY2026-2027');
    assert.equal(safeFilePart('../../etc"; rm'), 'etc-rm');
    assert.equal(exportFileName({ type: 'gradebook', format: 'xlsx', section: 'BSA 1-A', batch: 'A.Y. 2026-2027', now: new Date('2026-12-22T03:00:00Z') }), 'AgriCore_Gradebook_BSA-1-A_AY2026-2027_2026-12-22.xlsx');
  });

  test('Remarks follow the pass mark constant', () => {
    const row = (over) => ({ status: 'on-track', chain: { completedLessons: new Set(['x']) }, course: { totalLessons: 3, progressPercent: 50, attemptsCount: 2, averageBestScore: 80 }, ...over });
    assert.equal(remarksOf(row({ course: { totalLessons: 3, progressPercent: 100, attemptsCount: 3, averageBestScore: PASS_MARK } })), REMARKS.PASSED);
    assert.equal(remarksOf(row({ course: { totalLessons: 3, progressPercent: 100, attemptsCount: 3, averageBestScore: PASS_MARK - 1 } })), REMARKS.NEEDS_HELP);
    assert.equal(remarksOf(row({ status: 'needs-help' })), REMARKS.NEEDS_HELP);
    assert.equal(remarksOf(row({ chain: { completedLessons: new Set() }, course: { totalLessons: 3, progressPercent: 0, attemptsCount: 0, averageBestScore: null } })), REMARKS.NOT_STARTED);
    assert.equal(remarksOf(row()), REMARKS.IN_PROGRESS);
  });

  test('CSV: BOM, quoting and formula safety', () => {
    const cols = [{ header: 'Name', get: (r) => r.name }, { header: 'Score', get: (r) => r.score }];
    const csv = toCsv(cols, [{ name: '=SUM(A1)', score: 85.5 }, { name: 'Cruz, Jr.', score: null }, { name: '+1', score: 0 }, { name: '@x', score: 1 }, { name: '-2', score: 2 }]);
    assert.ok(csv.startsWith('﻿Name,Score\r\n'));
    assert.match(csv, /\r\n'=SUM\(A1\),85\.5\r\n/);
    assert.match(csv, /\r\n"Cruz, Jr\.",\r\n/, 'quoted, blank for missing');
    assert.match(csv, /\r\n'\+1,0\r\n/);
    assert.match(csv, /\r\n'@x,1\r\n/);
    assert.match(csv, /\r\n'-2,2\r\n/);
  });
});

describe('admin Reports and export', () => {
  let ctx;
  let data;
  before(async () => {
    ctx = await startTestServer();
    data = await seedClass(ctx);
  });
  after(async () => { await ctx?.stop(); });
  const get = (path, who = 'admin') => ctx.call('GET', path, { token: data.fx.tokens[who] });

  test('the page data counts only real students, with tidy section names', async () => {
    const { status, body } = await get('/admin/reports');
    assert.equal(status, 200);
    assert.equal(body.kpis.students, 4, 'four real students; example.test accounts are not counted');
    assert.equal(body.kpis.passMark, PASS_MARK);
    assert.deepEqual(body.sections.map((s) => s.section), ['BSA 1-A', 'BSA 1-B']);
    assert.equal(body.sections[0].students, 3);
    assert.equal(body.scoreBuckets.length, 5);
    assert.equal(body.moduleCompletion.length, 2);
    assert.equal(body.weekly.length, 8);
    const tala = body.gradebook.rows.find((r) => r.firstName === 'Tala');
    const quinn = body.gradebook.rows.find((r) => r.firstName === 'Quinn');
    const m1 = String(data.fx.module._id);
    assert.equal(tala.scores[m1], 92.5, 'best per level: (95 + 90) / 2');
    assert.equal(tala.scores[String(data.module2._id)], 85);
    assert.equal(tala.remarks, REMARKS.PASSED);
    assert.equal(quinn.scores[m1], null, 'blank, not 0, when not started');
    assert.equal(quinn.remarks, REMARKS.NOT_STARTED);
    assert.equal(body.gradebook.rows.find((r) => r.firstName === 'Lito').remarks, REMARKS.NEEDS_HELP);
    assert.deepEqual(body.gradebook.rows.map((r) => r.lastName), ['Abad', 'Bautista', 'Reyes', 'Cruz, Jr.'], 'by section, then last name');
    const text = JSON.stringify(body);
    assert.doesNotMatch(text, /passwordHash|joinPassword|sectionCode|token/i);
    assert.doesNotMatch(text, LONG_DASH);
  });

  test('the same numbers as Student Performance', async () => {
    const perf = await get('/performance');
    const reports = await get('/admin/reports');
    for (const row of perf.body.table.rows) {
      const mine = reports.body.gradebook.rows.find((r) => r.id === row.id);
      assert.equal(mine.overall, row.averageScore, row.name);
      assert.equal(mine.xp, row.xp, row.name);
    }
  });

  test('filters: section and bad values', async () => {
    const one = await get(`/admin/reports?section=${data.fx.sectionB._id}`);
    assert.equal(one.body.kpis.students, 1);
    assert.equal((await get('/admin/reports?section=nope')).status, 400);
    assert.equal((await get('/admin/reports?range=1y')).status, 400);
    assert.equal((await get('/admin/reports/export?type=passwords&format=csv')).status, 400);
    assert.equal((await get('/admin/reports/export?type=gradebook&format=pdf')).status, 400);
  });

  test('the gradebook Excel file reads back', async () => {
    const before = await ctx.models.ActivityLog.countDocuments({ entityType: 'report' });
    const file = await readBinary(ctx.base, '/admin/reports/export?type=gradebook&format=xlsx', data.fx.tokens.admin);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-disposition'), /filename="AgriCore_Gradebook_All_[A-Za-z0-9-]+_\d{4}-\d{2}-\d{2}\.xlsx"/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer);
    assert.deepEqual(wb.worksheets.map((w) => w.name), ['Gradebook', 'Summary', 'Notes']);
    const ws = wb.getWorksheet('Gradebook');
    assert.equal(ws.getCell('A1').value, 'AgriCore Gradebook');
    assert.match(ws.getCell('A2').value, /Principles of Crop Protection I, BS Agriculture, Davao Oriental State University/);
    assert.match(ws.getCell('A3').value, /^Batch: .+ \| Section: All sections$/);
    assert.match(ws.getCell('A4').value, /^Exported on: .+ by Admin Tester$/);
    const head = ws.getRow(6).values.slice(1);
    assert.deepEqual(head, ['No.', 'Last name', 'First name', 'Email', 'Section', 'Batch (A.Y.)', 'M1', 'M2', 'Missions average', 'Overall average', 'Total XP', 'Completion %', 'Remarks', 'Last active']);
    assert.equal(ws.getCell('B9').value, 'Reyes');
    assert.equal(ws.getCell('G9').value, 92.5);
    assert.equal(ws.getCell('G9').numFmt, '0.0');
    assert.equal(ws.getCell('G7').value, null, 'Quinn: blank, not 0');
    assert.equal(ws.getCell('M9').value, 'Passed');
    assert.equal(ws.getCell('B10').value, 'Cruz, Jr.');
    assert.equal(ws.getCell('C10').value, '=HYPERLINK("x")', 'kept as text, never a formula');
    assert.equal(ws.getCell('C10').type, ExcelJS.ValueType.String);
    assert.match(ws.getCell('G12').value.formula, /AVERAGE\(G7:G10\)/);
    assert.match(ws.getCell('C13').value.formula, /COUNTA\(B7:B10\)/);
    assert.match(ws.getCell('C14').value.formula, /COUNTIF\(M7:M10,"Passed"\)/);
    assert.deepEqual([ws.views[0].state, ws.views[0].xSplit, ws.views[0].ySplit], ['frozen', 3, 6]);
    assert.ok(ws.autoFilter, 'auto filter on the header');
    assert.equal(ws.pageSetup.orientation, 'landscape');
    assert.match(ws.headerFooter.oddFooter, /Page &P of &N/);
    const notes = wb.getWorksheet('Notes');
    const noteText = notes.getColumn(1).values.join(' ');
    assert.match(noteText, /This file has student information\. Keep it private\./);
    assert.match(noteText, new RegExp(`Pass mark: ${PASS_MARK}`));
    const all = wb.worksheets.flatMap((w) => w.getSheetValues().flat().map((v) => (typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? ''))));
    assert.doesNotMatch(all.join(' '), LONG_DASH);
    assert.doesNotMatch(all.join(' '), /passwordHash|joinPassword/);
    const log = await ctx.models.ActivityLog.find({ entityType: 'report' }).sort({ at: -1 }).lean();
    assert.equal(log.length, before + 1);
    assert.equal(log[0].details.format, 'xlsx');
    assert.equal(log[0].details.rowCount, 4);
    assert.deepEqual(log[0].details.sections, ['BSA 1-A', 'BSA 1-B']);
    assert.equal(log[0].actorName, 'Admin Tester');
  });

  test('the CSV exports', async () => {
    const res = await readCsv(ctx.base, '/admin/reports/export?type=gradebook&format=csv', data.fx.tokens.admin);
    assert.equal(res.status, 200);
    assert.ok(res.body.startsWith('﻿No.,Last name,First name,Email'));
    assert.match(res.body, /"Cruz, Jr\.","'=HYPERLINK\(""x""\)"/);
    assert.match(res.body, /,92\.5,85,/);
    assert.doesNotMatch(res.body, LONG_DASH);
    for (const type of ['progress', 'students']) {
      for (const format of ['csv', 'xlsx']) {
        assert.equal((await get(`/admin/reports/export?type=${type}&format=${format}`)).status, 200, `${type} ${format}`);
      }
    }
    const progress = await readCsv(ctx.base, '/admin/reports/export?type=progress&format=csv', data.fx.tokens.admin);
    assert.match(progress.body, /^﻿Section,Batch \(A\.Y\.\),Students,Average score/);
  });

  test('an empty class exports a valid file with headers', async () => {
    const empty = await ctx.models.Section.create({ sectionName: 'BSA 1-Z', joinPasswordHash: 'x', joinPasswordSetAt: new Date() });
    const file = await readBinary(ctx.base, `/admin/reports/export?type=gradebook&format=xlsx&section=${empty._id}`, data.fx.tokens.admin);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-disposition'), /AgriCore_Gradebook_BSA-1-Z_/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer);
    assert.equal(wb.getWorksheet('Gradebook').getCell('A6').value, 'No.');
    const csv = await get(`/admin/reports/export?type=gradebook&format=csv&section=${empty._id}`);
    assert.equal(csv.body.trim().split('\r\n').length, 1, 'header only');
    await ctx.models.Section.deleteOne({ _id: empty._id });
  });

  test('instructors and students cannot open the admin reports', async () => {
    for (const who of ['teachA', 'ana']) {
      assert.equal((await get('/admin/reports', who)).status, 403);
      assert.equal((await get('/admin/reports/export?type=gradebook&format=csv', who)).status, 403);
    }
  });
});

describe('instructor export', () => {
  let ctx;
  let data;
  before(async () => {
    ctx = await startTestServer();
    data = await seedClass(ctx);
  });
  after(async () => { await ctx?.stop(); });
  const path = (q) => `/instructor/reports/export?${q}`;
  const csvAs = (q, who = 'teachA') => readCsv(ctx.base, path(q), data.fx.tokens[who]);

  test('only the instructor\'s own sections; "all" means all of theirs', async () => {
    const res = await csvAs('type=gradebook&format=csv&section=all');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition'), /AgriCore_Gradebook_MySections_/);
    assert.match(res.body, /Reyes/);
    assert.doesNotMatch(res.body, /Cruz, Jr\./, 'section B is not theirs');
    const lines = res.body.trim().split('\r\n');
    assert.equal(lines.length, 1 + 3, 'header and three students of BSA 1-A');
  });

  test('a section or student outside their sections is refused', async () => {
    assert.equal((await csvAs(`type=gradebook&format=csv&section=${data.fx.sectionB._id}`)).status, 403);
    assert.equal((await csvAs(`type=student&format=csv&id=${data.formula._id}`)).status, 403);
    assert.equal((await csvAs('type=student&format=csv&id=nope')).status, 400);
    assert.equal((await csvAs('type=progress&format=csv')).status, 400, 'admin only type');
  });

  test('missing permission: 403; students: 403; admin: every section', async () => {
    const { User } = ctx.models;
    await User.updateOne({ _id: data.fx.teachA._id }, { $set: { permissions: ['content.view', 'students.view', 'reports.dashboard', 'reports.leaderboard'] } });
    const denied = await csvAs('type=gradebook&format=csv&section=all');
    assert.equal(denied.status, 403);
    await User.updateOne({ _id: data.fx.teachA._id }, { $unset: { permissions: 1 } });
    assert.equal((await csvAs('type=gradebook&format=csv', 'ana')).status, 403);
    const admin = await csvAs('type=gradebook&format=csv&section=all', 'admin');
    assert.equal(admin.status, 200);
    assert.match(admin.body, /Cruz, Jr\./);
  });

  test('the same numbers in the admin and instructor exports and on Student Performance', async () => {
    const perf = await ctx.call('GET', '/performance', { token: data.fx.tokens.teachA });
    const mine = await csvAs('type=gradebook&format=csv&section=all');
    const admin = await readCsv(ctx.base, `/admin/reports/export?type=gradebook&format=csv&section=${data.fx.sectionA._id}`, data.fx.tokens.admin);
    const strip = (text) => text.split('\r\n').map((l) => l.replace(/^\d+,/, ''));
    assert.deepEqual(strip(mine.body), strip(admin.body));
    const tala = perf.body.table.rows.find((r) => r.name.startsWith('Tala'));
    const line = mine.body.split('\r\n').find((l) => l.includes('Reyes'));
    assert.ok(line.includes(`,${tala.averageScore},${tala.xp},`), line);
  });

  test('filters follow Student Performance: status and search', async () => {
    const help = await csvAs('type=gradebook&format=csv&section=all&status=needs-help');
    assert.equal(help.body.trim().split('\r\n').length, 3, 'Lito (low score) and Quinn (never started, account 60 days old)');
    assert.match(help.body, /Bautista/);
    assert.match(help.body, /Abad/);
    const search = await csvAs('type=students&format=csv&section=all&q=tala');
    assert.equal(search.body.trim().split('\r\n').length, 2);
  });

  test('one student report, in Excel and CSV, logged', async () => {
    const before = await ctx.models.ActivityLog.countDocuments({ entityType: 'report' });
    const file = await readBinary(ctx.base, path(`type=student&format=xlsx&id=${data.top._id}`), data.fx.tokens.teachA);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-disposition'), /AgriCore_StudentReport_Reyes-Tala_/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer);
    const ws = wb.getWorksheet('Student report');
    assert.equal(ws.getCell('A1').value, 'AgriCore Student Report');
    const text = ws.getSheetValues().flat().map(String).join(' ');
    assert.match(text, /Student: Reyes, Tala/);
    assert.match(text, /Remarks: Passed/);
    assert.match(text, /Module 1/);
    assert.match(text, /92\.5/);
    const csv = await csvAs(`type=student&format=csv&id=${data.top._id}`);
    assert.equal(csv.status, 200);
    assert.ok(csv.body.startsWith('﻿Last name,First name,Section'));
    assert.equal(csv.body.trim().split('\r\n').length, 1 + 2, 'one row per module');
    const log = await ctx.models.ActivityLog.find({ entityType: 'report' }).sort({ at: -1 }).lean();
    assert.equal(log.length, before + 2);
    assert.equal(log[0].details.type, 'student');
    assert.deepEqual(log[0].details.sections, ['BSA 1-A']);
    assert.equal(log[0].actorName, 'TeachA Tester');
  });
});
