/**
 * School years ("batches"): the install script, renaming, the student's own
 * batch line, registration lists only this school year's sections, the same
 * section name in two school years, and enrolment dates.
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFixture, startTestServer } from './helpers.js';
import { applySchoolYear, hasChanges, planSchoolYear, restoreSchoolYear } from '../scripts/lib/schoolYearInstall.js';
import { schoolYearName } from '../utils/terms.js';

let ctx;
let fx;
let courseEditor;
let courseEditorToken;
let regularToken;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  // As on the live site: the sections and students were made before school years.
  fx = await seedFixture(ctx);
  await models.Term.create({ name: 'Current term', startedAt: new Date('2026-08-01'), isCurrent: true });
  courseEditor = await models.User.create({ role: 'instructor', firstName: 'Head', lastName: 'Teacher', email: 'head@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: true });
  courseEditorToken = ctx.issueToken(courseEditor);
  const regular = await models.User.create({ role: 'instructor', firstName: 'Regular', lastName: 'Teacher', email: 'regular@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: false });
  regularToken = ctx.issueToken(regular);
});

const current = () => ctx.models.Term.findOne({ isCurrent: true }).lean();
const install = async () => applySchoolYear(await planSchoolYear({}));

describe('school year names', () => {
  test('from June to December it is this year to the next, from January to May the year before', () => {
    assert.equal(schoolYearName(new Date(2026, 11, 9), {}), 'A.Y. 2026-2027');
    assert.equal(schoolYearName(new Date(2026, 5, 1), {}), 'A.Y. 2026-2027');
    assert.equal(schoolYearName(new Date(2027, 4, 31), {}), 'A.Y. 2026-2027');
    assert.equal(schoolYearName(new Date(2027, 0, 5), { SCHOOL_YEAR_NAME: 'A.Y. 2030-2031' }), 'A.Y. 2030-2031');
  });
});

describe('the install script', () => {
  test('renames "Current term", fills in sections and students, and a second run changes nothing', async () => {
    await ctx.models.User.collection.updateMany({}, { $unset: { enrolledAt: '' } });
    await ctx.models.Section.collection.updateMany({}, { $unset: { termId: '' } });
    const plan = await planSchoolYear({ SCHOOL_YEAR_NAME: 'A.Y. 2026-2027' });
    assert.deepEqual(plan.rename, { from: 'Current term', to: 'A.Y. 2026-2027' });
    assert.equal(plan.sections.length, 2);
    const activeStudents = await ctx.models.User.countDocuments({ role: 'student', status: 'active' });
    assert.equal(plan.students.length, activeStudents);
    const before = await ctx.models.MissionAttempt.countDocuments();

    const done = await applySchoolYear(plan);
    assert.equal(done.renamed, true);
    const term = await current();
    assert.equal(term.name, 'A.Y. 2026-2027');
    assert.ok((await ctx.models.Section.find().lean()).every((s) => String(s.termId) === String(term._id)));
    const ana = await ctx.models.User.findById(fx.ana._id).lean();
    assert.equal(ana.enrolledAt.toISOString(), ana.createdAt.toISOString());
    assert.equal(await ctx.models.MissionAttempt.countDocuments(), before, 'no attempts touched');

    assert.equal(hasChanges(await planSchoolYear({})), false, 'a second run: nothing to change');

    // --restore puts everything back.
    const backup = { termId: term._id, rename: plan.rename, sections: plan.sections, students: plan.students, dropIndexes: [] };
    await restoreSchoolYear(backup);
    assert.equal((await current()).name, 'Current term');
    assert.ok((await ctx.models.Section.find().lean()).every((s) => !s.termId));
    assert.equal((await ctx.models.User.findById(fx.ana._id).lean()).enrolledAt, null);
  });

  test('a name already chosen by a Course access instructor is kept', async () => {
    await ctx.models.Term.updateOne({ isCurrent: true }, { $set: { name: 'A.Y. 2026-2027 BSA' } });
    assert.equal((await planSchoolYear({})).rename, null);
  });
});

describe('renaming a school year', () => {
  test('Course access only, "A.Y. YYYY-YYYY" only, unique, and logged', async () => {
    await install();
    const term = await current();
    const rename = (token, name) => ctx.call('PATCH', `/terms/${term._id}`, { token, body: { name } });
    assert.equal((await rename(regularToken, 'A.Y. 2026-2027 A')).status, 403);
    assert.equal((await rename(fx.tokens.ana, 'A.Y. 2026-2027 A')).status, 403);
    assert.equal((await rename(courseEditorToken, 'AY')).status, 400);
    assert.equal((await rename(courseEditorToken, 'x'.repeat(41))).status, 400);
    assert.equal((await rename(courseEditorToken, 'A.Y. 2026-2027 First')).status, 400, 'no extra words after the years');
    const ok = await rename(courseEditorToken, '  2027 - 2028  ');
    assert.equal(ok.status, 200);
    assert.equal(ok.body.name, 'A.Y. 2027-2028');
    const log = await ctx.models.ActivityLog.findOne({ action: 'rename-term' }).lean();
    assert.match(log.summary, /Renamed the school year .+ to "A\.Y\. 2027-2028"/);
  });
});

describe('the batch of a student', () => {
  test('the student sees only their own school year, section, instructor and enrolment date', async () => {
    await install();
    const r = await ctx.call('GET', '/users/me/batch', { token: fx.tokens.ana });
    assert.equal(r.status, 200);
    assert.equal(r.body.schoolYear, (await current()).name);
    assert.equal(r.body.sectionName, 'Test A');
    assert.equal(r.body.instructorName, 'TeachA Tester');
    assert.ok(r.body.enrolledAt);
    assert.deepEqual(Object.keys(r.body).sort(), ['enrolledAt', 'instructorName', 'schoolYear', 'sectionName']);
    assert.ok(!JSON.stringify(r.body).includes('@'), 'no email');
    assert.equal((await ctx.call('GET', '/users/me/batch', { token: fx.tokens.teachA })).status, 403);
    assert.equal((await ctx.call('GET', `/users/${fx.ben._id}`, { token: fx.tokens.ana })).status, 403, "not another student's data");
  });

  test('approving a student sets the enrolment date', async () => {
    await install();
    const waiting = await ctx.models.User.create({ role: 'student', firstName: 'Dina', lastName: 'Cruz', email: 'dina@example.test', passwordHash: 'x', status: 'pending', sectionId: fx.sectionA._id, schoolId: '2026-00999' });
    assert.equal((await ctx.call('POST', `/account-requests/${waiting._id}/approve`, { token: fx.tokens.teachA })).status, 200);
    const after = await ctx.models.User.findById(waiting._id).lean();
    assert.ok(after.enrolledAt instanceof Date);
  });
});

describe('a new school year', () => {
  test('registration lists only this school year; the same section name works again; old sections stay', async () => {
    await install();
    const old = await current();
    const options = async () => (await ctx.call('GET', '/sections/options')).body.map((s) => s.sectionName).sort();
    assert.deepEqual(await options(), ['Test A', 'Test B']);
    // Same name in the same school year: refused.
    assert.equal((await ctx.call('POST', '/sections', { token: fx.tokens.teachA, body: { sectionName: 'test a', joinPassword: 'Rice-field' } })).status, 409);

    await ctx.models.Term.updateOne({ _id: old._id }, { $set: { name: 'A.Y. 2025-2026' } });
    const started = await ctx.call('POST', '/terms/start', { token: courseEditorToken, body: { name: '', currentTermId: old._id, confirm: true } });
    assert.equal(started.status, 201);
    assert.match(started.body.term.name, /^A\.Y\. \d{4}-\d{4}$/, 'named from the date when no name is given');
    assert.deepEqual(await options(), [], 'the new school year starts with no sections');

    const made = await ctx.call('POST', '/sections', { token: fx.tokens.teachA, body: { sectionName: 'Test A', joinPassword: 'Rice-field' } });
    assert.equal(made.status, 201);
    const fresh = await ctx.models.Section.findById(made.body._id).lean();
    assert.equal(String(fresh.termId), String(started.body.term._id));
    assert.deepEqual(await options(), ['Test A']);

    const all = (await ctx.call('GET', '/sections', { token: fx.tokens.teachA })).body;
    assert.equal(all.length, 3, 'the old sections are kept');
    assert.deepEqual(all.filter((s) => s.sectionName === 'Test A').map((s) => s.schoolYear.isCurrent).sort(), [false, true]);
    assert.equal((await ctx.models.User.findById(fx.ana._id).lean()).sectionId.toString(), fx.sectionA._id.toString(), 'students stay in their year');
  });
});
