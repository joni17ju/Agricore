/**
 * The administrator role: who may open which route, the two login pages,
 * the lockout shared by both, the forced password change, the last admin,
 * promote and demote in the log, the access code, and password reset
 * from the admin page only.
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { loginGuard } from '../utils/loginGuard.js';
import { mockMail } from './mailMock.js';

const GENERIC = 'Invalid email or password.';
const PASSWORD = 'Sunflower2026';

describe('administrator role', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    loginGuard.reset();
    await ctx.models.User.updateMany({}, { $set: { passwordHash: await bcrypt.hash(PASSWORD, 4), status: 'active' } });
  });
  const login = (identifier, password = PASSWORD, role) => ctx.call('POST', '/auth/login', { body: { identifier, password, ...(role ? { role } : {}) } });
  const adminLogin = (identifier, password = PASSWORD) => ctx.call('POST', '/auth/admin-login', { body: { identifier, password } });
  const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], body });

  describe('route matrix', () => {
    const adminRoutes = [
      ['GET', '/admin/overview'], ['GET', '/admin/activity'], ['GET', '/admin/instructors'], ['GET', '/admin/sections'],
      ['GET', '/admin/settings'], ['GET', '/admin/reports'], ['GET', '/admin/reports/export?type=sections'],
      ['GET', '/admin/instructor-access-code/status'], ['POST', '/admin/instructor-access-code'],
      ['GET', '/terms'], ['POST', '/modules'], ['POST', '/lessons'], ['POST', '/missions'], ['GET', '/game-settings/sections'],
      ['GET', '/modules/archived'], ['GET', '/syllabus-versions'], ['POST', '/sections'],
    ];
    test('every admin route: admin passes, instructor and student get 403, no token gets 401', async () => {
      for (const [method, path] of adminRoutes) {
        const body = method === 'GET' ? undefined : {};
        assert.notEqual((await as('admin', method, path, body)).status, 403, `admin ${method} ${path}`);
        assert.notEqual((await as('admin', method, path, body)).status, 401, `admin ${method} ${path}`);
        assert.equal((await as('teachA', method, path, body)).status, 403, `instructor ${method} ${path}`);
        assert.equal((await as('ana', method, path, body)).status, 403, `student ${method} ${path}`);
        assert.equal((await ctx.call(method, path, { body })).status, 401, `anonymous ${method} ${path}`);
      }
    });

    const instructorRoutes = [
      ['GET', '/account-requests'], ['GET', '/sections/mine'], ['GET', '/sections/unassigned'],
    ];
    test('classroom routes: instructor passes, admin and student get 403', async () => {
      for (const [method, path] of instructorRoutes) {
        assert.equal((await as('teachA', method, path)).status, 200, `instructor ${method} ${path}`);
        assert.equal((await as('admin', method, path)).status, 403, `admin ${method} ${path}`);
        assert.equal((await as('ana', method, path)).status, 403, `student ${method} ${path}`);
      }
    });

    test('an admin does not approve students', async () => {
      await ctx.models.User.updateOne({ _id: fx.ben._id }, { $set: { status: 'pending' } });
      assert.equal((await as('admin', 'POST', `/account-requests/${fx.ben._id}/approve`)).status, 403);
      assert.equal((await as('admin', 'PATCH', `/users/${fx.ben._id}`, { status: 'active' })).status, 403);
      assert.equal((await ctx.models.User.findById(fx.ben._id)).status, 'pending');
    });

    test('shared content: an instructor can read it but not change it; the admin can', async () => {
      assert.equal((await as('teachA', 'GET', '/modules')).status, 200);
      assert.equal((await as('teachA', 'GET', '/lessons')).status, 200);
      assert.equal((await as('teachA', 'PATCH', `/modules/${fx.module._id}`, { title: 'x' })).status, 403);
      assert.equal((await as('teachA', 'DELETE', `/lessons/${fx.lesson._id}`)).status, 403);
      assert.equal((await as('admin', 'PATCH', `/modules/${fx.module._id}`, { title: 'Renamed by admin' })).status, 200);
    });

    test('the old Course access routes are gone', async () => {
      assert.equal((await as('admin', 'GET', '/users/instructors/course-access')).status, 404);
      assert.equal((await as('teachA', 'PATCH', `/users/${fx.teachA._id}/course-access`, { canEditCourseContent: true })).status, 404);
      await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { canEditCourseContent: true } });
      assert.equal((await as('teachA', 'POST', '/modules', { title: 'x' })).status, 403, 'the old flag no longer grants editing');
    });
  });

  describe('admin cannot be made from a public page', () => {
    test('register refuses the admin type', async () => {
      const r = await ctx.call('POST', '/auth/register', { body: { role: 'admin', firstName: 'A', lastName: 'B', email: 'sneaky@example.test', password: 'Sunflower2026!x', acceptedTerms: true } });
      assert.equal(r.status, 400);
      assert.equal(await ctx.models.User.countDocuments({ email: 'sneaky@example.test' }), 0);
    });
    test('no route changes a role except the admin one', async () => {
      assert.equal((await as('teachA', 'PATCH', `/users/${fx.teachA._id}`, { role: 'admin' })).status, 403);
      assert.equal((await as('ana', 'PATCH', `/users/${fx.ana._id}`, { role: 'admin' })).status, 403);
      assert.equal((await as('teachA', 'PATCH', `/admin/users/${fx.teachA._id}/role`, { role: 'admin' })).status, 403);
      assert.equal((await ctx.models.User.findById(fx.teachA._id)).role, 'instructor');
    });
  });

  describe('the two login pages', () => {
    test('admin on the admin page works and the token is an admin one', async () => {
      const r = await adminLogin(fx.admin.email);
      assert.equal(r.status, 200);
      assert.equal(r.body.user.role, 'admin');
      assert.equal(r.body.user.passwordHash, undefined);
    });
    test('admin on the normal page: the generic 401, like a wrong password', async () => {
      const r = await login(fx.admin.email);
      const wrong = await login(fx.admin.email, 'not the password');
      assert.equal(r.status, 401);
      assert.equal(r.body.message, GENERIC);
      assert.equal(JSON.stringify(r.body), JSON.stringify(wrong.body));
      assert.equal((await login(fx.admin.email, PASSWORD, 'instructor')).status, 401);
      assert.equal((await login(fx.admin.email, PASSWORD, 'student')).status, 401);
    });
    test('student and instructor on the admin page: the same generic 401', async () => {
      for (const who of [fx.ana, fx.teachA]) {
        const r = await adminLogin(who.email);
        const wrong = await adminLogin(who.email, 'not the password');
        assert.equal(r.status, 401);
        assert.equal(r.body.message, GENERIC);
        assert.equal(JSON.stringify(r.body), JSON.stringify(wrong.body));
      }
      assert.equal((await adminLogin('nobody@example.test')).body.message, GENERIC);
    });
    test('both pages count toward the same lockout', async () => {
      for (let i = 0; i < 5; i += 1) await login(fx.admin.email);
      for (let i = 0; i < 5; i += 1) await adminLogin(fx.admin.email, 'wrong password');
      assert.equal((await adminLogin(fx.admin.email)).status, 429);
      assert.equal((await login(fx.admin.email)).status, 429);
    });
    test('student and instructor mistakes on the admin page count too', async () => {
      for (let i = 0; i < 10; i += 1) await adminLogin(fx.teachA.email);
      assert.equal((await login(fx.teachA.email, PASSWORD, 'instructor')).status, 429);
    });
    test('a deactivated admin cannot sign in', async () => {
      await ctx.models.User.updateOne({ _id: fx.admin._id }, { $set: { status: 'inactive' } });
      assert.equal((await adminLogin(fx.admin.email)).status, 403);
    });
  });

  describe('forced password change', () => {
    test('a temporary password opens nothing but change-password until it is changed', async () => {
      await ctx.models.User.updateOne({ _id: fx.admin._id }, { $set: { mustChangePassword: true } });
      const token = (await adminLogin(fx.admin.email)).body.token;
      const call = (m, p, b) => ctx.call(m, p, { token, body: b });
      const blocked = await call('GET', '/admin/overview');
      assert.equal(blocked.status, 403);
      assert.equal(blocked.body.code, 'password_change_required');
      assert.equal((await call('GET', '/auth/me')).status, 200);
      assert.equal((await call('PATCH', '/auth/change-password', { currentPassword: PASSWORD, newPassword: 'Brand-new-pass-2026' })).status, 200);
      assert.equal((await call('GET', '/admin/overview')).status, 200);
      assert.equal((await ctx.models.User.findById(fx.admin._id)).mustChangePassword, undefined);
    });
  });

  describe('roles, the last admin and the log', () => {
    test('promote and demote work, are logged with who and when, and never log a password', async () => {
      const up = await as('admin', 'PATCH', `/admin/users/${fx.teachA._id}/role`, { role: 'admin' });
      assert.equal(up.status, 200);
      assert.equal((await ctx.models.User.findById(fx.teachA._id)).role, 'admin');
      const down = await as('admin', 'PATCH', `/admin/users/${fx.teachA._id}/role`, { role: 'instructor' });
      assert.equal(down.status, 200);
      const rows = await ctx.models.ActivityLog.find({ entityType: 'user' }).sort({ at: 1 }).lean();
      assert.deepEqual(rows.map((r) => r.action), ['promote', 'demote']);
      assert.equal(String(rows[0].actorId), String(fx.admin._id));
      assert.ok(rows[0].at instanceof Date);
      assert.doesNotMatch(JSON.stringify(rows), /passwordHash|Sunflower/i);
    });
    test('a student cannot become an admin', async () => {
      assert.equal((await as('admin', 'PATCH', `/admin/users/${fx.ana._id}/role`, { role: 'admin' })).status, 400);
    });
    test('the last admin cannot be demoted or deactivated, even by themselves', async () => {
      const demote = await as('admin', 'PATCH', `/admin/users/${fx.admin._id}/role`, { role: 'instructor' });
      assert.equal(demote.status, 409);
      assert.equal(demote.body.code, 'last_admin');
      assert.equal((await as('admin', 'PATCH', `/admin/instructors/${fx.admin._id}/status`, { status: 'inactive' })).status, 403);
      assert.equal((await ctx.models.User.findById(fx.admin._id)).role, 'admin');
    });
    test('with two admins one can be demoted by the other, but not both', async () => {
      await as('admin', 'PATCH', `/admin/users/${fx.teachA._id}/role`, { role: 'admin' });
      const second = ctx.issueToken(await ctx.models.User.findById(fx.teachA._id));
      assert.equal((await ctx.call('PATCH', `/admin/users/${fx.admin._id}/role`, { token: second, body: { role: 'instructor' } })).status, 200);
      const last = await ctx.call('PATCH', `/admin/users/${fx.teachA._id}/role`, { token: second, body: { role: 'instructor' } });
      assert.equal(last.status, 409);
    });
    test('an instructor cannot be deactivated through the old route either', async () => {
      assert.equal((await as('teachA', 'PATCH', `/users/${fx.teachA._id}`, { status: 'inactive' })).status, 403);
    });
  });

  describe('instructor access code', () => {
    test('only the admin views the status and rotates; the code is not in the status', async () => {
      const rotated = await as('admin', 'POST', '/admin/instructor-access-code', {});
      assert.equal(rotated.status, 201);
      assert.match(rotated.body.code, /^[A-Z2-9]{8}$/);
      const status = await as('admin', 'GET', '/admin/instructor-access-code/status');
      assert.equal(status.body.configured, true);
      assert.doesNotMatch(JSON.stringify(status.body), new RegExp(rotated.body.code));
      assert.equal((await as('teachA', 'POST', '/admin/instructor-access-code', {})).status, 403);
      assert.equal((await as('teachA', 'GET', '/admin/instructor-access-code/status')).status, 403);
      assert.equal((await as('teachA', 'POST', '/users/instructor-access-code', {})).status, 404, 'the old route is gone');
    });
  });

  describe('sections and settings', () => {
    test('the admin gives a section to another instructor, and it is logged', async () => {
      const other = await ctx.models.User.create({ role: 'instructor', firstName: 'Other', lastName: 'Teacher', email: 'other@example.test', passwordHash: 'x', status: 'active', emailVerified: true });
      const r = await as('admin', 'PUT', `/admin/sections/${fx.sectionA._id}/instructor`, { instructorId: String(other._id) });
      assert.equal(r.status, 200);
      assert.equal(String((await ctx.models.Section.findById(fx.sectionA._id)).instructorId), String(other._id));
      assert.ok(await ctx.models.ActivityLog.findOne({ action: 'assign-instructor' }));
      assert.equal((await as('teachA', 'PUT', `/admin/sections/${fx.sectionA._id}/instructor`, { instructorId: String(other._id) })).status, 403);
    });
    test('a new section can be made by the admin only', async () => {
      const made = await as('admin', 'POST', '/sections', { sectionName: 'New B', joinPassword: 'join-new-1' });
      assert.equal(made.status, 201);
      assert.equal((await as('teachA', 'POST', '/sections', { sectionName: 'New C', joinPassword: 'join-new-2' })).status, 403);
    });
    test('the admin can override the section password switch of any section', async () => {
      assert.equal((await as('admin', 'PUT', `/sections/${fx.sectionB._id}/require-password`, { requireSectionPassword: false })).status, 200);
      assert.equal((await as('teachA', 'PUT', `/sections/${fx.sectionB._id}/require-password`, { requireSectionPassword: true })).status, 404, 'an instructor cannot touch another instructor section');
    });
    test('system settings: saved, logged, and registration can be closed', async () => {
      assert.equal((await as('admin', 'PUT', '/admin/settings', { registrationOpen: false })).status, 200);
      assert.equal((await as('admin', 'GET', '/admin/settings')).body.registrationOpen, false);
      assert.ok(await ctx.models.ActivityLog.findOne({ entityType: 'settings' }));
      const closed = await ctx.call('POST', '/auth/register', { body: { role: 'student', firstName: 'N', lastName: 'S', email: 'new.student@example.test', password: 'Sunflower2026!x', schoolId: '2026-0001', sectionId: String(fx.sectionA._id), sectionPassword: 'join-test-1', acceptedTerms: true } });
      assert.equal(closed.status, 403);
      assert.equal(closed.body.code, 'registration_closed');
      assert.equal((await as('admin', 'PUT', '/admin/settings', { registrationOpen: 'no' })).status, 400);
      assert.equal((await as('teachA', 'PUT', '/admin/settings', { registrationOpen: true })).status, 403);
    });
    test('new sections follow the default settings', async () => {
      await as('admin', 'PUT', '/admin/settings', { autoApproveStudents: true, requireSectionPassword: false });
      await as('admin', 'POST', '/sections', { sectionName: 'Defaults', joinPassword: 'join-new-1' });
      const section = await ctx.models.Section.findOne({ sectionName: 'Defaults' });
      assert.equal(section.autoApproveStudents, true);
      assert.equal(section.requireSectionPassword, false);
    });
  });

  describe('instructor accounts and reports', () => {
    test('reset access makes a one time temporary password that must be changed', async () => {
      const r = await as('admin', 'POST', `/admin/instructors/${fx.teachA._id}/reset-access`, {});
      assert.equal(r.status, 200);
      const signed = await login(fx.teachA.email, r.body.temporaryPassword, 'instructor');
      assert.equal(signed.status, 200);
      assert.equal(signed.body.user.mustChangePassword, true);
      const row = await ctx.models.ActivityLog.findOne({ action: 'reset-access' }).lean();
      assert.doesNotMatch(JSON.stringify(row), new RegExp(r.body.temporaryPassword));
    });
    test('pending instructors can be approved or rejected', async () => {
      const [a, b] = await ctx.models.User.create([
        { role: 'instructor', firstName: 'Pen', lastName: 'One', email: 'pen1@example.test', passwordHash: 'x', status: 'pending', emailVerified: false },
        { role: 'instructor', firstName: 'Pen', lastName: 'Two', email: 'pen2@example.test', passwordHash: 'x', status: 'pending', emailVerified: false },
      ]);
      assert.equal((await as('admin', 'POST', `/admin/instructors/${a._id}/approve`, {})).status, 200);
      assert.equal((await ctx.models.User.findById(a._id)).status, 'active');
      assert.equal((await as('admin', 'DELETE', `/admin/instructors/${b._id}`)).status, 200);
      assert.equal(await ctx.models.User.countDocuments({ _id: b._id }), 0);
      assert.equal((await as('admin', 'DELETE', `/admin/instructors/${fx.teachA._id}`)).status, 409, 'an active instructor is deactivated, not rejected');
    });
    test('the overview counts and the CSV export are safe to open in a spreadsheet', async () => {
      const o = await as('admin', 'GET', '/admin/overview');
      assert.equal(o.body.counts.students, 3);
      assert.equal(o.body.counts.sections, 2);
      await ctx.models.Section.updateOne({ _id: fx.sectionA._id }, { $set: { sectionName: '=HYPERLINK("x")' } });
      const csv = await as('admin', 'GET', '/admin/reports/export?type=sections');
      assert.equal(csv.status, 200);
      assert.match(csv.body, /'=HYPERLINK/);
    });
    test('the admin leaderboard and section reads work', async () => {
      assert.equal((await as('admin', 'GET', `/leaderboard?sectionId=${fx.sectionB._id}`)).status, 200);
      assert.equal((await as('admin', 'GET', '/sections')).status, 200);
      assert.equal((await as('admin', 'GET', `/progress?studentId=${fx.ana._id}`)).status, 200);
    });
  });

  describe('password reset only from the admin page', () => {
    let mail;
    before(() => { mail = mockMail(); });
    after(() => mail.restore());
    const request = (identifier, portal) => ctx.call('POST', '/auth/forgot-password', { body: { identifier, ...(portal ? { portal } : {}) } });

    test('an admin gets a code from the admin page, not from the normal page', async () => {
      const before = mail.countFor(fx.admin.email);
      const same = await request(fx.admin.email);
      const other = await request('nobody@example.test');
      assert.equal(JSON.stringify(same.body), JSON.stringify(other.body), 'the normal page answers the same as for an unknown email');
      assert.equal(mail.countFor(fx.admin.email), before, 'and sends nothing');
      assert.equal((await request(fx.admin.email, 'admin')).status, 200);
      assert.equal(mail.countFor(fx.admin.email), before + 1);
    });
    test('a student or instructor gets no code from the admin page', async () => {
      const a = mail.countFor(fx.teachA.email);
      const generic = await request(fx.teachA.email, 'admin');
      assert.equal(generic.status, 200);
      assert.equal(mail.countFor(fx.teachA.email), a);
      assert.equal((await request(fx.ana.email, 'admin')).status, 200);
      assert.equal(mail.countFor(fx.ana.email), 0);
    });
    test('the whole reset works for an admin from the admin page and then they can sign in with the new password', async () => {
      await request(fx.admin.email, 'admin');
      const code = mail.codeFor(fx.admin.email);
      assert.ok(code);
      assert.equal((await ctx.call('POST', '/auth/verify-reset-code', { body: { identifier: fx.admin.email, code } })).status, 400, 'the normal page refuses the code');
      const verified = await ctx.call('POST', '/auth/verify-reset-code', { body: { identifier: fx.admin.email, code, portal: 'admin' } });
      assert.equal(verified.status, 200);
      const done = await ctx.call('POST', '/auth/reset-password', { body: { resetToken: verified.body.resetToken, newPassword: 'Another-strong-pass-77', portal: 'admin' } });
      assert.equal(done.status, 200);
      assert.equal((await adminLogin(fx.admin.email, 'Another-strong-pass-77')).status, 200);
    });
    test('a reset clears the forced password change', async () => {
      await ctx.models.User.updateOne({ _id: fx.admin._id }, { $set: { mustChangePassword: true } });
      await request(fx.admin.email, 'admin');
      const code = mail.codeFor(fx.admin.email);
      const verified = await ctx.call('POST', '/auth/verify-reset-code', { body: { identifier: fx.admin.email, code, portal: 'admin' } });
      await ctx.call('POST', '/auth/reset-password', { body: { resetToken: verified.body.resetToken, newPassword: 'Another-strong-pass-78', portal: 'admin' } });
      assert.equal((await ctx.models.User.findById(fx.admin._id)).mustChangePassword, undefined);
    });
  });

  // Last on purpose: it uses up this address's budget for the admin page.
  describe('address limit', () => {
    test('the admin page has its own limit per address', async () => {
      let last;
      for (let i = 0; i < 125; i += 1) last = await adminLogin(`nobody${i}@example.test`);
      assert.equal(last.status, 429);
    });
  });
});
