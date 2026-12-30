/**
 * Manage: instructor permissions (requirePermission on every instructor route,
 * admin has everything, changes count on the next request, every change is
 * logged), the migration plan, and the admin's Manage students roster.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { mockMail } from './mailMock.js';
import { DEFAULT_INSTRUCTOR_PERMISSIONS, PERMISSION_KEYS, PRESETS, presetOf } from '../utils/permissions.js';
import { databaseAllowed, planInstructorPermissions, restorePermissionWrites } from '../scripts/lib/instructorPermissionsPlan.js';

let ctx;
let fx;
const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], ...(body ? { body } : {}) });
const setAccess = (permissions) => as('admin', 'PUT', `/admin/instructors/${fx.teachA._id}/permissions`, { permissions });

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
});

describe('instructor permissions', () => {
  test('an instructor with no list has the standard set, shown on /auth/me; the admin has every key', async () => {
    const me = await as('teachA', 'GET', '/auth/me');
    assert.deepEqual(me.body.user.permissions, [...DEFAULT_INSTRUCTOR_PERMISSIONS]);
    assert.deepEqual((await as('admin', 'GET', '/auth/me')).body.user.permissions, [...PERMISSION_KEYS]);
    assert.equal((await as('ana', 'GET', '/auth/me')).body.user.permissions, undefined);
  });

  test('read only: viewing works, editing answers 403 on the very next request', async () => {
    assert.equal((await as('teachA', 'PATCH', `/lessons/${fx.lesson._id}`, { title: 'Before' })).status, 200);
    const saved = await setAccess(PRESETS.readonly.keys);
    assert.equal(saved.status, 200);
    assert.equal(saved.body.preset, 'readonly');
    assert.equal((await as('teachA', 'GET', '/lessons')).status, 200);
    assert.equal((await as('teachA', 'GET', '/users')).status, 200);
    const refused = await as('teachA', 'PATCH', `/lessons/${fx.lesson._id}`, { title: 'After' });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, 'permission_denied');
    assert.equal((await as('teachA', 'POST', '/lessons', { moduleId: String(fx.module._id), title: 'New' })).status, 403);
    assert.equal((await as('teachA', 'GET', '/instructor/dashboard/export.csv')).status, 403);
    assert.equal((await as('teachA', 'PUT', `/sections/${fx.sectionA._id}/password`, { joinPassword: 'new-pass-22' })).status, 403);
  });

  test('each permission opens only its own actions', async () => {
    await setAccess(['content.view']);
    assert.equal((await as('teachA', 'GET', '/leaderboard')).status, 403);
    assert.equal((await as('teachA', 'GET', '/instructor/dashboard')).status, 403);
    assert.equal((await as('teachA', 'GET', '/users')).status, 403);
    await setAccess(['content.view', 'reports.leaderboard', 'reports.dashboard']);
    assert.equal((await as('teachA', 'GET', '/leaderboard')).status, 200);
    assert.equal((await as('teachA', 'GET', '/instructor/dashboard')).status, 200);
    // Your own account stays yours.
    assert.equal((await as('teachA', 'GET', `/users/${fx.teachA._id}`)).status, 200);
    assert.equal((await as('teachA', 'GET', '/auth/me')).status, 200);
  });

  test('students and the admin are not limited by instructor permissions', async () => {
    await setAccess([]);
    assert.equal((await as('ana', 'GET', '/lessons')).status, 200);
    assert.equal((await as('ana', 'GET', '/leaderboard')).status, 200);
    assert.equal((await as('admin', 'PATCH', `/lessons/${fx.lesson._id}`, { title: 'Admin edit' })).status, 200);
  });

  test('only the admin sets access; admins have no list; every change is logged', async () => {
    assert.equal((await as('teachA', 'PUT', `/admin/instructors/${fx.teachA._id}/permissions`, { permissions: [] })).status, 403);
    assert.equal((await as('admin', 'PUT', `/admin/instructors/${fx.admin._id}/permissions`, { permissions: [] })).status, 400);
    assert.equal((await setAccess(['content.view', 'not.a.key'])).body.permissions.join(), 'content.view');
    const log = await ctx.models.ActivityLog.findOne({ action: 'set-permissions' }).lean();
    assert.match(log.summary, /took away/);
    assert.ok(log.details.removed.includes('content.edit'));
    const count = await ctx.models.ActivityLog.countDocuments({ action: 'set-permissions' });
    await setAccess(['content.view']);
    assert.equal(await ctx.models.ActivityLog.countDocuments({ action: 'set-permissions' }), count, 'no change, no log');
  });

  test('admin only items cannot be granted: even every key leaves admin routes closed; the last admin stays', async () => {
    const saved = await setAccess([...PERMISSION_KEYS, 'admin.delete', 'game.rules', 'school.years', 'roles.change']);
    assert.deepEqual(saved.body.permissions, [...PERMISSION_KEYS]);
    assert.ok(PERMISSION_KEYS.every((key) => /^(content|students|reports)\./.test(key) || key === 'editMissionContent'));
    assert.equal((await as('teachA', 'GET', '/admin/students')).status, 403);
    assert.equal((await as('teachA', 'GET', '/admin/instructors')).status, 403);
    assert.equal((await as('teachA', 'DELETE', `/lessons/${fx.lesson._id}/permanent`)).status, 403);
    assert.equal((await as('teachA', 'PUT', '/admin/settings', { registrationOpen: true })).status, 403);
    assert.equal((await as('teachA', 'PATCH', `/admin/users/${fx.teachA._id}/role`, { role: 'admin' })).status, 403);
    const lastAdmin = await as('admin', 'PATCH', `/admin/users/${fx.admin._id}/role`, { role: 'instructor' });
    assert.equal(lastAdmin.status, 409);
  });

  test('the roster rows carry the permissions and the preset name', async () => {
    await setAccess(PRESETS.editor.keys);
    const rows = (await as('admin', 'GET', '/admin/instructors')).body;
    const row = rows.find((r) => String(r._id) === String(fx.teachA._id));
    assert.equal(row.preset, 'editor');
    assert.equal(rows.find((r) => r.role === 'admin').preset, 'admin');
    assert.equal(presetOf(['content.view']), 'custom');
  });

  test('Send reminders is gone: no key, and an old stored key is ignored without errors', async () => {
    assert.ok(!PERMISSION_KEYS.includes('students.remind'));
    for (const preset of Object.values(PRESETS)) assert.ok(!preset.keys.includes('students.remind'));
    await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { permissions: ['content.view', 'students.remind', 'old.key'] } });
    const me = await as('teachA', 'GET', '/auth/me');
    assert.deepEqual(me.body.user.permissions, ['content.view']);
    assert.equal((await as('teachA', 'GET', '/lessons')).status, 200);
    assert.equal((await as('teachA', 'GET', '/users')).status, 403);
    // The panel catalog has no reminder item.
    const catalog = await as('admin', 'GET', '/admin/permissions');
    assert.ok(!JSON.stringify(catalog.body).includes('Send reminders'));
  });

  test('every route an instructor can reach checks a permission', () => {
    const dir = new URL('../routes/', import.meta.url);
    const missing = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.routes.js'))) {
      if (['admin.routes.js', 'auth.routes.js', 'health.routes.js', 'notification.routes.js', 'gameSettings.routes.js', 'pestDex.routes.js', 'dashboard.routes.js', 'credits.routes.js'].includes(file)) continue;
      const source = readFileSync(new URL(file, dir), 'utf8');
      for (const line of source.split('\n').filter((l) => /^router\.(get|post|put|patch|delete)\(/.test(l))) {
        const adminOnly = /requireAdmin|requireContentEditor|\.\.\.admin\b/.test(line) || (file === 'syllabus.routes.js' && /\.\.\.editor/.test(line)) || (file === 'term.routes.js' && /\.\.\.viewer/.test(line));
        const studentOnly = /requireRole\('student'\)|allowStudentOrCourseEditor/.test(line);
        const open = !/requireAuth|\.\.\./.test(line) || /\/users\/me\/batch|missionAttempts\/(start|:attemptId)|missionAttempts', requireAuth, submitLimit|^router\.get\('\/sections', requireAuth, listSections/.test(line);
        if (!adminOnly && !studentOnly && !open && !/require(Any)?Permission/.test(line)) missing.push(`${file}: ${line.trim().slice(0, 90)}`);
      }
    }
    assert.deepEqual(missing, []);
  });
});

describe('set-instructor-permissions plan', () => {
  test('only instructors without a list change; a second run changes nothing; restore unsets', () => {
    const users = [
      { _id: 'a', role: 'instructor', email: 'a@x', status: 'active' },
      { _id: 'b', role: 'instructor', email: 'b@x', status: 'active', permissions: ['content.view'] },
      { _id: 'c', role: 'admin', email: 'c@x', status: 'active' },
    ];
    const plan = planInstructorPermissions(users);
    assert.deepEqual(plan.map((c) => c._id), ['a']);
    assert.deepEqual(plan[0].set.permissions, [...DEFAULT_INSTRUCTOR_PERMISSIONS]);
    const after = users.map((u) => (u._id === 'a' ? { ...u, permissions: plan[0].set.permissions } : u));
    assert.equal(planInstructorPermissions(after).length, 0);
    assert.deepEqual(restorePermissionWrites({ changes: plan }), [{ _id: 'a', update: { $unset: { permissions: 1 } } }]);
  });

  test('runs only on the AgriCore database or a local one', () => {
    assert.equal(databaseAllowed('mongodb+srv://u:p@cluster0.yr9hbuy.mongodb.net/agricore_db', 'agricore_db'), true);
    assert.equal(databaseAllowed('mongodb+srv://u:p@cluster0.yr9hbuy.mongodb.net/other', 'other'), false);
    assert.equal(databaseAllowed('mongodb+srv://u:p@cluster9.zzz.mongodb.net/agricore_db', 'agricore_db'), false);
    assert.equal(databaseAllowed('mongodb://127.0.0.1:27017/test', 'test'), true);
  });
});

describe('Manage students (admin only)', () => {
  const pending = (name, sectionId) => ctx.models.User.create({ role: 'student', firstName: name, lastName: 'Waiting', email: `${name.toLowerCase()}@example.test`, passwordHash: 'x', status: 'pending', sectionId });

  test('roster: search, filters, paging, progress and average score; instructors get 403', async () => {
    assert.equal((await as('teachA', 'GET', '/admin/students')).status, 403);
    for (const [method, tail, body] of [['POST', 'approve'], ['POST', 'reject'], ['PATCH', 'status', { status: 'inactive' }], ['POST', 'move', { sectionId: String(fx.sectionB._id) }], ['POST', 'reset-access'], ['POST', 'remove', { confirm: fx.ana.email }]]) {
      assert.equal((await as('teachA', method, `/admin/students/${fx.ana._id}/${tail}`, body)).status, 403, tail);
      assert.equal((await as('ana', method, `/admin/students/${fx.ana._id}/${tail}`, body)).status, 403, tail);
    }
    assert.equal((await as('teachA', 'POST', '/admin/students/bulk', { action: 'approve', ids: [String(fx.ana._id)] })).status, 403);
    const all = await as('admin', 'GET', '/admin/students?pageSize=10');
    assert.equal(all.status, 200);
    assert.ok(all.body.total >= 3);
    const row = all.body.rows.find((r) => String(r._id) === String(fx.ana._id));
    assert.equal(typeof row.progressPercent, 'number');
    assert.ok('averageScore' in row);
    assert.equal(row.section.sectionName, fx.sectionA.sectionName);
    const found = await as('admin', 'GET', `/admin/students?search=${encodeURIComponent(fx.ana.email)}`);
    assert.deepEqual(found.body.rows.map((r) => String(r._id)), [String(fx.ana._id)]);
    const inB = await as('admin', 'GET', `/admin/students?sectionId=${fx.sectionB._id}`);
    assert.ok(inB.body.rows.every((r) => String(r.section?._id) === String(fx.sectionB._id)));
    await pending('Pia', fx.sectionA._id);
    assert.deepEqual((await as('admin', 'GET', '/admin/students?status=pending')).body.rows.map((r) => r.firstName), ['Pia']);
  });

  test('approve, reject, deactivate and activate, each logged', async () => {
    const [a, b] = [await pending('Pia', fx.sectionA._id), await pending('Rex', fx.sectionA._id)];
    assert.equal((await as('admin', 'POST', `/admin/students/${a._id}/approve`)).status, 200);
    assert.equal((await ctx.models.User.findById(a._id)).status, 'active');
    assert.equal((await as('admin', 'POST', `/admin/students/${b._id}/reject`)).status, 200);
    assert.equal(await ctx.models.User.countDocuments({ _id: b._id }), 0);
    assert.equal((await as('admin', 'PATCH', `/admin/students/${fx.ana._id}/status`, { status: 'inactive' })).status, 200);
    assert.equal((await as('ana', 'GET', '/auth/me')).status, 403);
    assert.equal((await as('admin', 'PATCH', `/admin/students/${fx.ana._id}/status`, { status: 'active' })).status, 200);
    const actions = (await ctx.models.ActivityLog.find({ entityType: 'user' }).lean()).map((l) => l.action);
    for (const action of ['approve-student', 'reject-student', 'deactivate', 'activate']) assert.ok(actions.includes(action), action);
  });

  test('move section keeps progress and attempts', async () => {
    await ctx.models.Progress.updateOne({ studentId: fx.ana._id, lessonId: fx.lesson._id }, { $set: { status: 'completed' } }, { upsert: true });
    const before = await ctx.models.MissionAttempt.countDocuments({ studentId: fx.ana._id });
    const moved = await as('admin', 'POST', `/admin/students/${fx.ana._id}/move`, { sectionId: String(fx.sectionB._id) });
    assert.equal(moved.status, 200);
    assert.equal(String((await ctx.models.User.findById(fx.ana._id)).sectionId), String(fx.sectionB._id));
    assert.equal(await ctx.models.Progress.countDocuments({ studentId: fx.ana._id, status: 'completed' }), 1);
    assert.equal(await ctx.models.MissionAttempt.countDocuments({ studentId: fx.ana._id }), before);
    assert.match((await ctx.models.ActivityLog.findOne({ action: 'move-section' }).lean()).summary, /Moved/);
  });

  test('bulk approve and move; send reset email; remove needs the email and keeps records', async () => {
    const [a, b] = [await pending('Pia', fx.sectionA._id), await pending('Rex', fx.sectionA._id)];
    const bulk = await as('admin', 'POST', '/admin/students/bulk', { action: 'approve', ids: [String(a._id), String(b._id), String(fx.ana._id)] });
    assert.deepEqual([bulk.body.changed, bulk.body.skipped], [2, 1]);
    const move = await as('admin', 'POST', '/admin/students/bulk', { action: 'move', ids: [String(a._id), String(b._id)], sectionId: String(fx.sectionB._id) });
    assert.equal(move.body.changed, 2);

    const mail = mockMail();
    try {
      const reset = await as('admin', 'POST', `/admin/students/${fx.ana._id}/reset-access`);
      assert.equal(reset.status, 200);
      assert.equal(reset.body.temporaryPassword, undefined);
      assert.equal(mail.countFor(fx.ana.email), 1);
    } finally {
      mail.restore();
    }

    assert.equal((await as('admin', 'POST', `/admin/students/${a._id}/remove`, { confirm: 'wrong' })).status, 400);
    assert.equal((await as('admin', 'POST', `/admin/students/${a._id}/remove`, { confirm: a.email })).status, 200);
    const removed = await ctx.models.User.findById(a._id).lean();
    assert.ok(removed.removedAt);
    assert.equal(removed.status, 'inactive');
    assert.ok(!(await as('admin', 'GET', '/admin/students?pageSize=50')).body.rows.some((r) => String(r._id) === String(a._id)));
  });
});
