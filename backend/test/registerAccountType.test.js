/**
 * The account type on the register form, and instructor (teacher) requests.
 * Runs on an in-memory MongoDB only (helpers.js), with a pretend email
 * provider (mailMock.js). The email code flow itself is in instructorVerification.test.js.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { TEST_SECTION_PASSWORD, seedFixture, startTestServer } from './helpers.js';
import { sectionJoinGuard } from '../utils/sectionPassword.js';
import { TEACHER_REQUEST_LIMITS, approveTeacherRequest, rejectTeacherRequest, teacherRequestGuard } from '../utils/teacherRequest.js';
import { mockMail } from './mailMock.js';

let ctx;
let fx;
let mail;
const PASSWORD = 'my rice field 2026';

before(async () => {
  ctx = await startTestServer();
  mail = mockMail();
});
after(async () => {
  mail?.restore();
  await ctx?.stop();
});
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  sectionJoinGuard.reset();
  teacherRequestGuard.reset();
  teacherRequestGuard.now = () => Date.now();
});

const register = (body) => ctx.call('POST', '/auth/register', { body });
const student = (n, extra = {}) => ({
  role: 'student',
  firstName: 'Rosa',
  lastName: `Lim${n}`,
  email: `rosa${n}@example.test`,
  password: PASSWORD,
  schoolId: `2025-${String(1000 + n)}`,
  sectionId: String(fx.sectionA._id),
  sectionPassword: TEST_SECTION_PASSWORD,
  acceptedTerms: true,
  ...extra,
});
const teacher = (n, extra = {}) => ({
  role: 'instructor',
  firstName: 'Maria',
  lastName: `Santos${n}`,
  email: `maria${n}@example.test`,
  password: PASSWORD,
  acceptedTerms: true,
  ...extra,
});
/** An account from before 2026-12-28 still holds the first section it asked for. */
const addOldRequest = (n) => ctx.models.User.updateOne({ email: `maria${n}@example.test` }, { $set: { teacherRequest: { sectionName: `BSA 4-${n}`, joinPasswordHash: bcrypt.hashSync('Corn field 44', 4), requestedAt: new Date() } } });
const users = () => ctx.models.User.countDocuments();
const idOf = async (n) => (await ctx.models.User.findOne({ email: `maria${n}@example.test` }).select('_id').lean())._id;

describe('the account type', () => {
  test('missing: a clear 400, never a default, nothing created', async () => {
    const before = await users();
    for (const role of [undefined, null, '', '   ']) {
      const r = await register(student(1, { role }));
      assert.equal(r.status, 400, String(role));
      assert.equal(r.body.message, 'Choose an account type.');
      assert.equal(r.body.code, 'account_type_required');
    }
    assert.equal(await users(), before);
  });

  test('unknown: a clear 400, never a 500', async () => {
    for (const role of ['admin', 'teacher', 'Student', 42, ['student'], { $ne: null }]) {
      const r = await register(student(2, { role }));
      assert.equal(r.status, 400, JSON.stringify(role));
      assert.equal(r.body.message, 'Choose Student or Instructor as the account type.');
    }
  });

  test('student: unchanged, a pending request in the chosen section', async () => {
    const r = await register(student(3));
    assert.equal(r.status, 201);
    assert.equal(r.body.user.role, 'student');
    assert.equal(r.body.user.status, 'pending');
  });
});

describe('instructor requests from the register page', () => {
  test('make only an unconfirmed account that cannot sign in; no section is asked for or made', async () => {
    const sections = await ctx.models.Section.countDocuments();
    // Section fields sent by an old page are ignored.
    const r = await register(teacher(1, { sectionName: 'BSA 4-1', sectionPassword: 'Corn field 44', confirmSectionPassword: 'x' }));
    assert.equal(r.status, 201);
    assert.equal(r.body.verificationRequired, true);
    assert.equal(r.body.email, 'm***@example.test');
    assert.equal(r.body.token, null);
    assert.equal(r.body.requiresApproval, undefined, 'no approval step any more');
    const text = JSON.stringify(r.body);
    assert.ok(!/joinPasswordHash|\$2[aby]\$|Corn field 44/.test(text), 'no hash, no password');
    const saved = await ctx.models.User.findOne({ email: 'maria1@example.test' }).select('+teacherRequest.joinPasswordHash').lean();
    assert.equal(saved.role, 'instructor');
    assert.equal(saved.status, 'pending');
    assert.equal(saved.emailVerified, false);
    assert.deepEqual(saved.assignedSectionIds, []);
    assert.equal(saved.teacherRequest, undefined);
    assert.equal(await ctx.models.Section.countDocuments(), sections);

    const login = await ctx.call('POST', '/auth/login', { body: { identifier: 'maria1@example.test', password: PASSWORD } });
    assert.equal(login.status, 403);
    assert.equal(login.body.code, 'email_unverified');
    assert.ok(!('token' in login.body));
  });

  test('no instructor can see or approve a teacher request through the app', async () => {
    await register(teacher(2));
    const id = await idOf(2);
    const token = ctx.issueToken(fx.teachA);
    const list = await ctx.call('GET', '/users?role=instructor', { token });
    assert.ok(!list.body.some((u) => String(u._id) === String(id)), 'hidden from the list');
    assert.equal((await ctx.call('GET', `/users/${id}`, { token })).status, 404);
    assert.equal((await ctx.call('PATCH', `/users/${id}`, { token, body: { status: 'active' } })).status, 404);
    assert.equal((await ctx.call('DELETE', `/users/${id}`, { token })).status, 404);
    assert.equal((await ctx.call('POST', `/account-requests/${id}/approve`, { token })).status, 404);
    const requests = await ctx.call('GET', '/account-requests', { token });
    assert.ok(!JSON.stringify(requests.body).includes(String(id)));
    const saved = await ctx.models.User.findById(id).lean();
    assert.equal(saved.status, 'pending');
  });

  test('the school can still approve with the script: the first section is made open, linked both ways', async () => {
    await register(teacher(3));
    await addOldRequest(3);
    const id = await idOf(3);
    const made = await approveTeacherRequest(id);
    const user = await ctx.models.User.findById(id).lean();
    assert.equal(user.status, 'active');
    assert.equal(user.emailVerified, true);
    assert.equal(user.teacherRequest, undefined);
    assert.deepEqual(user.assignedSectionIds.map(String), [String(made.sectionId)]);
    const section = await ctx.models.Section.findById(made.sectionId).select('+joinPasswordHash').lean();
    assert.equal(String(section.instructorId), String(user._id));
    assert.ok(section.joinPasswordSetAt);
    // Students can now join it with the password the teacher chose.
    const joined = await register(student(9, { sectionId: String(made.sectionId), sectionPassword: 'Corn field 44' }));
    assert.equal(joined.status, 201);
    const login = await ctx.call('POST', '/auth/login', { body: { identifier: 'maria3@example.test', password: PASSWORD } });
    assert.equal(login.status, 200);
    await assert.rejects(approveTeacherRequest(id), /No waiting instructor request/);
  });

  test('reject removes the request', async () => {
    await register(teacher(4));
    const id = await idOf(4);
    await rejectTeacherRequest(id);
    assert.equal(await ctx.models.User.countDocuments({ _id: id }), 0);
  });

  test('the form rules: a name, a real email, a good password; a role is never admin', async () => {
    assert.equal((await register(teacher(5, { firstName: ' ' }))).body.message, 'Please enter your full name.');
    assert.equal((await register(teacher(5, { email: 'not-an-email' }))).status, 400);
    assert.equal((await register(teacher(5, { password: 'short' }))).status, 400);
    for (const role of ['admin', 'Admin', ['instructor', 'admin']]) assert.equal((await register(teacher(5, { role }))).status, 400);
    assert.equal(await ctx.models.User.countDocuments({ email: 'maria5@example.test' }), 0);
    assert.equal((await register(teacher(5))).status, 201);
  });

  test(`at most ${TEACHER_REQUEST_LIMITS.perAddress} requests an hour from one address`, async () => {
    for (let n = 10; n < 10 + TEACHER_REQUEST_LIMITS.perAddress; n += 1) assert.equal((await register(teacher(n))).status, 201);
    const blocked = await register(teacher(20));
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'too_many_teacher_requests');
    assert.equal(await ctx.models.User.countDocuments({ email: 'maria20@example.test' }), 0);
    const start = Date.now();
    teacherRequestGuard.now = () => start + TEACHER_REQUEST_LIMITS.windowMs + 1000;
    assert.equal((await register(teacher(21))).status, 201);
  });
});
