import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import {
  applyCourseAccessMigration,
  assertCourseAccessMigrationSafe,
  planCourseAccessMigration,
  planCourseAccessRestore,
  restoreCourseAccessMigration,
  writeCourseAccessBackup,
} from '../scripts/lib/courseAccessMigration.js';
import { assertCourseAccessDeactivationAllowed } from '../utils/courseAccess.js';

let ctx;
let fx;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
});

const instructor = (email, fields = {}) => ctx.models.User.create({
  role: 'instructor', firstName: 'Course', lastName: 'Teacher', email,
  passwordHash: 'test-only', status: 'active', assignedSectionIds: [], ...fields,
});

describe('Course access migration plan', () => {
  test('promotes administrator records and preserves ordinary instructor permissions', async () => {
    const users = [
      { _id: 'admin-1', role: 'instructor', status: 'active', isAdmin: true, canEditCourseContent: false },
      { _id: 'legacy-1', role: 'admin', status: 'active' },
      { _id: 'ordinary-true', role: 'instructor', status: 'active', canEditCourseContent: true },
      { _id: 'ordinary-false', role: 'instructor', status: 'active', canEditCourseContent: false },
      { _id: 'ordinary-missing', role: 'instructor', status: 'active' },
      { _id: 'old-false-flag', role: 'instructor', status: 'active', isAdmin: false, canEditCourseContent: false },
    ];
    const plan = planCourseAccessMigration(users);
    assert.equal(plan.changes.length, 3);
    assert.equal(plan.promoted, 2);
    assert.equal(plan.activeCourseAccess, 3);
    const byId = new Map(plan.changes.map((change) => [String(change._id), change]));
    assert.deepEqual(byId.get('admin-1').set, { canEditCourseContent: true });
    assert.deepEqual(byId.get('legacy-1').set, { role: 'instructor', canEditCourseContent: true });
    assert.equal(byId.has('ordinary-true'), false);
    assert.equal(byId.has('ordinary-false'), false);
    assert.equal(byId.has('ordinary-missing'), false);
    assert.deepEqual(byId.get('old-false-flag').set, {});
    assert.deepEqual(byId.get('old-false-flag').unset, ['isAdmin']);
  });

  test('backup restores migrated fields and a second plan is idempotent', async () => {
    const adminId = new ctx.models.User.base.Types.ObjectId();
    const ordinaryId = new ctx.models.User.base.Types.ObjectId();
    await ctx.models.User.collection.insertMany([
      { _id: adminId, role: 'instructor', firstName: 'Head', lastName: 'Teacher', email: 'head@example.test', passwordHash: 'not-returned', status: 'active', isAdmin: true, canEditCourseContent: false, unrelated: 'preserve me' },
      { _id: ordinaryId, role: 'instructor', firstName: 'Regular', lastName: 'Teacher', email: 'regular@example.test', passwordHash: 'not-returned', status: 'active', canEditCourseContent: false },
    ]);
    const before = await ctx.models.User.collection.find({}, { projection: { _id: 1, role: 1, status: 1, canEditCourseContent: 1, isAdmin: 1 } }).toArray();
    const plan = planCourseAccessMigration(before);
    const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agricore-course-access-'));
    const backupPath = writeCourseAccessBackup(plan, backupDir);
    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    backup.changes = backup.changes.map((change) => ({ ...change, _id: new ctx.models.User.base.Types.ObjectId(change._id) }));
    const backupText = fs.readFileSync(backupPath, 'utf8');
    assert.ok(!backupText.includes('passwordHash'));
    assert.ok(!backupText.includes('head@example.test'));
    assert.equal(await applyCourseAccessMigration(ctx.models.User.collection, plan), 1);
    assert.equal(planCourseAccessMigration(await ctx.models.User.collection.find({}, { projection: { _id: 1, role: 1, status: 1, canEditCourseContent: 1, isAdmin: 1 } }).toArray()).changes.length, 0);
    assert.equal((await ctx.models.User.collection.findOne({ _id: adminId })).unrelated, 'preserve me');
    const restorePlan = planCourseAccessRestore(await ctx.models.User.collection.find({}, { projection: { _id: 1, role: 1, status: 1, canEditCourseContent: 1 } }).toArray(), backup);
    assert.equal(restorePlan.activeCourseAccess, 1);
    assert.equal(await restoreCourseAccessMigration(ctx.models.User.collection, backup), 1);
    const restored = await ctx.models.User.collection.findOne({ _id: adminId });
    assert.equal(restored.role, 'instructor');
    assert.equal(restored.canEditCourseContent, false);
    assert.equal(restored.isAdmin, true);
    assert.equal(restored.unrelated, 'preserve me');
    fs.rmSync(backupDir, { recursive: true, force: true });
  });

  test('reports zero Course access holders so the applying script can refuse', () => {
    const plan = planCourseAccessMigration([
      { _id: 'inactive-admin', role: 'instructor', status: 'inactive', isAdmin: true },
      { _id: 'ordinary', role: 'instructor', status: 'active', canEditCourseContent: false },
    ]);
    assert.equal(plan.activeCourseAccess, 0);
    assert.throws(() => assertCourseAccessMigrationSafe(plan), /zero active instructors with Course access/);
  });

  test('refuses to migrate a student carrying an administrator flag', () => {
    assert.throws(() => planCourseAccessMigration([
      { _id: 'bad-student', role: 'student', status: 'active', isAdmin: true },
    ]), /Refusing to migrate student account/);
  });

  test('refuses to leave an unsupported account role in the database', () => {
    assert.throws(() => planCourseAccessMigration([
      { _id: 'teacher-role', role: 'teacher', status: 'active' },
    ]), /unsupported role/);
  });
});

describe('Course access authorization and safeguards', () => {
  test('only Course access instructors can read the instructor permission roster', async () => {
    const regular = await instructor('regular@example.test', { canEditCourseContent: false });
    assert.equal((await ctx.call('GET', '/users/instructors/course-access')).status, 401);
    assert.equal((await ctx.call('GET', '/users/instructors/course-access', { token: fx.tokens.ana })).status, 403);
    assert.equal((await ctx.call('GET', '/users/instructors/course-access', { token: ctx.issueToken(regular) })).status, 403);
    const response = await ctx.call('GET', '/users/instructors/course-access', { token: fx.tokens.teachA });
    assert.equal(response.status, 200);
    assert.ok(response.body.some((user) => String(user._id) === String(fx.teachA._id) && user.canEditCourseContent));
    assert.ok(response.body.every((user) => !('passwordHash' in user) && !('instructorAccessCodeHash' in user)));
  });

  test('an authorized instructor grants and revokes another instructor', async () => {
    const target = await instructor('target@example.test', { canEditCourseContent: false });
    const grant = await ctx.call('PATCH', `/users/${target._id}/course-access`, {
      token: fx.tokens.teachA, body: { canEditCourseContent: true },
    });
    assert.equal(grant.status, 200, JSON.stringify(grant.body));
    assert.equal(grant.body.canEditCourseContent, true);
    assert.equal('passwordHash' in grant.body, false);
    assert.equal('email' in grant.body, false);

    const revoke = await ctx.call('PATCH', `/users/${target._id}/course-access`, {
      token: fx.tokens.teachA, body: { canEditCourseContent: false },
    });
    assert.equal(revoke.status, 200, JSON.stringify(revoke.body));
    assert.equal(revoke.body.canEditCourseContent, false);
  });

  test('students cannot manage access or receive it', async () => {
    const target = await instructor('target@example.test', { canEditCourseContent: false });
    const studentRequest = await ctx.call('PATCH', `/users/${target._id}/course-access`, {
      token: fx.tokens.ana, body: { canEditCourseContent: true },
    });
    assert.equal(studentRequest.status, 403);
    const regular = await instructor('regular@example.test', { canEditCourseContent: false });
    const regularRequest = await ctx.call('PATCH', `/users/${target._id}/course-access`, {
      token: ctx.issueToken(regular), body: { canEditCourseContent: true },
    });
    assert.equal(regularRequest.status, 403);

    const grantToStudent = await ctx.call('PATCH', `/users/${fx.ana._id}/course-access`, {
      token: fx.tokens.teachA, body: { canEditCourseContent: true },
    });
    assert.equal(grantToStudent.status, 400);
    assert.equal((await ctx.models.User.findById(fx.ana._id).lean()).canEditCourseContent, undefined);
    await ctx.call('PATCH', `/users/${fx.ana._id}`, { token: fx.tokens.ana, body: { canEditCourseContent: true } });
    assert.equal((await ctx.models.User.findById(fx.ana._id).lean()).canEditCourseContent, undefined);
  });

  test('the last holder cannot revoke their own access and revoking a no-access account is harmless', async () => {
    const result = await ctx.call('PATCH', `/users/${fx.teachA._id}/course-access`, {
      token: fx.tokens.teachA, body: { canEditCourseContent: false },
    });
    assert.equal(result.status, 409);
    assert.equal(result.body.code, 'last_course_access_instructor');
    const noAccessTarget = await instructor('other@example.test', { canEditCourseContent: false });
    const noChange = await ctx.call('PATCH', `/users/${noAccessTarget._id}/course-access`, {
      token: fx.tokens.teachA, body: { canEditCourseContent: false },
    });
    assert.equal(noChange.status, 200);
    assert.equal((await ctx.models.User.findById(fx.teachA._id).lean()).canEditCourseContent, true);
  });

  test('an inactive Course access account does not count as an active last-holder safeguard', async () => {
    await instructor('inactive@example.test', { status: 'inactive', canEditCourseContent: true });
    const result = await ctx.call('PATCH', `/users/${fx.teachA._id}/course-access`, {
      token: fx.tokens.teachA, body: { canEditCourseContent: false },
    });
    assert.equal(result.status, 409);
    assert.equal(result.body.code, 'last_course_access_instructor');
  });

  test('an instructor with Course access can deactivate another holder only when one remains', async () => {
    assert.throws(() => assertCourseAccessDeactivationAllowed({ status: 'active', canEditCourseContent: true }, 1), /last active instructor/);
    const second = await instructor('second@example.test', { canEditCourseContent: true });
    const response = await ctx.call('PATCH', `/users/${second._id}`, {
      token: fx.tokens.teachA, body: { status: 'inactive' },
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal((await ctx.models.User.findById(second._id).lean()).status, 'inactive');
    assert.equal(await ctx.models.User.countDocuments({ role: 'instructor', status: 'active', canEditCourseContent: true }), 1);

    const self = await ctx.call('PATCH', `/users/${fx.teachA._id}`, {
      token: fx.tokens.teachA, body: { status: 'inactive' },
    });
    assert.equal(self.status, 403);
    assert.equal((await ctx.models.User.findById(fx.teachA._id).lean()).status, 'active');
  });

  test('concurrent cross-revocations cannot remove the last holder', async () => {
    const second = await instructor('second@example.test', { canEditCourseContent: true });
    const secondToken = ctx.issueToken(second);
    const [a, b] = await Promise.all([
      ctx.call('PATCH', `/users/${second._id}/course-access`, { token: fx.tokens.teachA, body: { canEditCourseContent: false } }),
      ctx.call('PATCH', `/users/${fx.teachA._id}/course-access`, { token: secondToken, body: { canEditCourseContent: false } }),
    ]);
    assert.equal([a, b].filter((result) => result.status === 200).length, 1, JSON.stringify([a, b].map((r) => r.status)));
    assert.equal(await ctx.models.User.countDocuments({ role: 'instructor', canEditCourseContent: true }), 1);
  });
});
