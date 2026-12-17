/**
 * Section passwords (join passwords), per-section account requests, and the
 * removed "Add student" route. Runs on an in-memory MongoDB only (helpers.js).
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { TEST_SECTION_PASSWORD, seedFixture, startTestServer } from './helpers.js';
import { mockMail } from './mailMock.js';
import { SECTION_JOIN_LIMITS, sectionJoinGuard, sectionPasswordProblems, WRONG_SECTION_PASSWORD } from '../utils/sectionPassword.js';
import { createInstructorWithSection } from '../utils/sectionSetup.js';
import { teacherRequestGuard } from '../utils/teacherRequest.js';
import { setInitialInstructorAccessCode } from '../utils/instructorAccessCode.js';

let ctx;
let fx;
let teachB;
let tokenB;
let instructorAccessCode;
const OWN_PASSWORD = 'Teacher pass 2026';

before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  await ctx?.stop();
});
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  instructorAccessCode = (await setInitialInstructorAccessCode()).code;
  sectionJoinGuard.reset();
  teacherRequestGuard.reset();
  sectionJoinGuard.now = () => Date.now();
  // A second instructor, for section B.
  teachB = await ctx.models.User.create({ role: 'instructor', firstName: 'TeachB', lastName: 'Tester', email: 'teachb@example.test', passwordHash: 'x', assignedSectionIds: [fx.sectionB._id] });
  await ctx.models.Section.updateOne({ _id: fx.sectionB._id }, { instructorId: teachB._id });
  tokenB = ctx.issueToken(teachB);
  await ctx.models.User.updateOne({ _id: fx.teachA._id }, { passwordHash: await bcrypt.hash(OWN_PASSWORD, 4) });
});

const student = (n, extra = {}) => ({
  role: 'student',
  firstName: 'Rosa',
  lastName: `Lim${n}`,
  email: `rosa${n}@example.test`,
  password: 'my rice field 2026',
  schoolId: `2025-${String(1000 + n)}`,
  sectionId: String(fx.sectionA._id),
  sectionPassword: TEST_SECTION_PASSWORD,
  acceptedTerms: true,
  ...extra,
});
const register = (body) => ctx.call('POST', '/auth/register', { body });
const countUsers = () => ctx.models.User.countDocuments();
const countNotes = () => ctx.models.Notification.countDocuments();
const noHash = (res) => {
  const text = JSON.stringify(res.body ?? '');
  assert.ok(!/joinPasswordHash/.test(text), 'the field never appears');
  assert.ok(!/\$2[aby]\$/.test(text), 'no bcrypt hash appears');
};

describe('the section password rules', () => {
  test('6 to 64 characters, not only spaces, not the section name, case sensitive', () => {
    assert.deepEqual(sectionPasswordProblems('abc12', 'BSA 1-A').length, 1);
    assert.deepEqual(sectionPasswordProblems('      ', 'BSA 1-A'), ['Type a section password.']);
    assert.equal(sectionPasswordProblems('x'.repeat(65)).length, 1);
    assert.equal(sectionPasswordProblems('bsa 1-a', 'BSA 1-A').length, 1);
    assert.deepEqual(sectionPasswordProblems('Rice-field', 'BSA 1-A'), []);
  });
});

describe('creating sections', () => {
  test('a section cannot be created without a valid section password (server side)', async () => {
    for (const joinPassword of [undefined, '', '   ', 'abc', 'New Section']) {
      const r = await ctx.call('POST', '/sections', { token: fx.tokens.admin, body: { sectionName: 'New Section', joinPassword } });
      assert.equal(r.status, 400, String(joinPassword));
    }
    assert.equal(await ctx.models.Section.countDocuments({ sectionName: 'New Section' }), 0);
    // The model refuses too, whatever path tries.
    await assert.rejects(ctx.models.Section.create({ sectionName: 'Raw' }));
  });

  test('with a password it is created open, linked to its instructor both ways, and the hash is never sent', async () => {
    const r = await ctx.call('POST', '/sections', { token: fx.tokens.admin, body: { sectionName: 'BSA 1-D', joinPassword: 'Rice-field', instructorId: String(fx.teachA._id) } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    noHash(r);
    const saved = await ctx.models.Section.findById(r.body._id).select('+joinPasswordHash').lean();
    assert.ok(await bcrypt.compare('Rice-field', saved.joinPasswordHash));
    assert.equal(String(saved.instructorId), String(fx.teachA._id));
    assert.ok((await ctx.models.User.findById(fx.teachA._id)).assignedSectionIds.map(String).includes(String(saved._id)));
    assert.equal((await ctx.call('POST', '/sections', { token: fx.tokens.admin, body: { sectionName: 'bsa 1-d', joinPassword: 'Other-pass' } })).status, 409);
  });

  test('the hash never appears in any response that carries a section or a user', async () => {
    const token = fx.tokens.teachA;
    for (const path of ['/sections', `/sections/${fx.sectionA._id}`, '/sections/options', '/sections/mine', '/users', `/users/${fx.ana._id}`, '/account-requests', '/auth/me', '/dashboard', '/leaderboard']) {
      const r = await ctx.call('GET', path, { token });
      assert.ok(r.status < 500, path);
      noHash(r);
    }
  });
});

describe('instructors are made with their first section', () => {
  const good = { firstName: 'Maria', lastName: 'Santos', email: 'maria.santos@example.test', password: 'Teacher pass 2026', sectionName: 'BSA 2-A', sectionPassword: 'Field-day' };

  test('without a valid section password nothing is created', async () => {
    const before = await countUsers();
    for (const bad of [{ sectionPassword: '' }, { sectionPassword: 'abc' }, { sectionName: '' }, { sectionPassword: 'BSA 2-A' }]) {
      await assert.rejects(createInstructorWithSection({ ...good, ...bad }));
    }
    assert.equal(await countUsers(), before, 'no instructor left behind');
    assert.equal(await ctx.models.Section.countDocuments({ sectionName: 'BSA 2-A' }), 0);
  });

  test('a section that cannot be made leaves no instructor behind', async () => {
    const before = await countUsers();
    await assert.rejects(createInstructorWithSection({ ...good, sectionName: 'Test A' }), /already exists/);
    assert.equal(await countUsers(), before);
  });

  test('with everything valid, both are made and linked', async () => {
    const made = await createInstructorWithSection(good);
    const instructor = await ctx.models.User.findById(made.instructorId).lean();
    assert.equal(instructor.role, 'instructor');
    assert.deepEqual(instructor.assignedSectionIds.map(String), [String(made.sectionId)]);
    const section = await ctx.models.Section.findById(made.sectionId).lean();
    assert.equal(String(section.instructorId), String(made.instructorId));
    assert.ok(section.joinPasswordSetAt);
  });

  test('the public registration never makes a usable instructor account before the email code', async () => {
    const mail = mockMail();
    after(() => mail.restore());
    // Without a first section: refused, nothing made.
    const r = await register(student(1, { role: 'instructor', instructorAccessCode }));
    assert.equal(r.status, 400);
    assert.equal(await ctx.models.User.countDocuments({ email: 'rosa1@example.test' }), 0);
    // With one: only an unconfirmed account until the email code is typed (see instructorVerification.test.js).
    const ok = await register(student(2, { role: 'instructor', instructorAccessCode, sectionName: 'BSA 9-Z', sectionPassword: 'Corn field 9' }));
    mail.restore();
    assert.equal(ok.status, 201);
    assert.equal(ok.body.token, null);
    const saved = await ctx.models.User.findOne({ email: 'rosa2@example.test' }).lean();
    assert.equal(saved.status, 'pending');
    assert.equal(saved.emailVerified, false);
    assert.equal(await ctx.models.Section.countDocuments({ sectionName: 'BSA 9-Z' }), 0);
  });
});

describe('student registration with a section password', () => {
  test('a missing password creates nothing', async () => {
    const [users, notes] = [await countUsers(), await countNotes()];
    const r = await register(student(1, { sectionPassword: undefined }));
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'section_password_required');
    assert.equal(await countUsers(), users);
    assert.equal(await countNotes(), notes);
  });

  test('a wrong password creates nothing, with one plain message, and never echoes the password', async () => {
    const [users, notes] = [await countUsers(), await countNotes()];
    for (const wrong of ['join-test-2', 'JOIN-TEST-1']) {
      const r = await register(student(1, { sectionPassword: wrong }));
      assert.equal(r.status, 400, wrong);
      assert.equal(r.body.message, WRONG_SECTION_PASSWORD);
      assert.equal(r.body.code, 'section_password_wrong');
      assert.ok(!JSON.stringify(r.body).includes(wrong));
    }
    assert.equal(await countUsers(), users);
    assert.equal(await countNotes(), notes);
  });

  test('an unknown section gets the same answer as a wrong password', async () => {
    const r = await register(student(1, { sectionId: '0123456789abcdef01234567' }));
    assert.equal(r.status, 400);
    assert.equal(r.body.message, WRONG_SECTION_PASSWORD);
  });

  test('a closed section (no password) cannot be joined; it is listed as not open, never as open', async () => {
    const closed = await ctx.models.Section.collection.insertOne({ sectionName: 'Old Section', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null });
    const users = await countUsers();
    for (const sectionPassword of ['', 'anything-1', TEST_SECTION_PASSWORD]) {
      const r = await register(student(1, { sectionId: String(closed.insertedId), sectionPassword }));
      assert.equal(r.status, 400);
    }
    assert.equal(await countUsers(), users);
    const options = await ctx.call('GET', '/sections/options');
    const old = options.body.find((o) => o.sectionName === 'Old Section');
    assert.deepEqual([old.isOpen, old.claimable, old.instructorName], [false, true, null]);
    assert.deepEqual(options.body.filter((o) => o.isOpen).map((o) => o.instructorName).sort(), ['Prof. TeachA Tester', 'Prof. TeachB Tester']);
    assert.ok(!JSON.stringify(options.body).includes('joinPassword'), 'no hash or password field');
  });

  test('the right password creates a pending student in that section only, and tells only that section\'s instructor', async () => {
    const r = await register(student(1));
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.token, null);
    assert.ok(!JSON.stringify(r.body).includes(TEST_SECTION_PASSWORD));
    noHash(r);
    const saved = await ctx.models.User.findOne({ email: 'rosa1@example.test' }).lean();
    assert.equal(saved.status, 'pending');
    assert.equal(String(saved.sectionId), String(fx.sectionA._id));
    const notes = await ctx.models.Notification.find({ type: 'account-request' }).lean();
    assert.deepEqual(notes.map((n) => String(n.userId)), [String(fx.teachA._id)]);
    assert.equal(notes[0].body, 'Rosa Lim1 asked to join Test A.');
  });

  test('the school ID format check still applies', async () => {
    assert.equal((await register(student(1, { schoolId: 'ABC' }))).status, 400);
  });

  test('a pending student signing in is told which section they wait for', async () => {
    await register(student(1));
    const r = await ctx.call('POST', '/auth/login', { body: { identifier: 'rosa1@example.test', password: 'my rice field 2026' } });
    assert.equal(r.status, 403);
    assert.equal(r.body.message, 'Waiting for approval from your instructor in Test A.');
  });
});

describe('wrong tries are limited', () => {
  test('5 wrong tries for one section from one address, then 429 (not 500), even with the right password', async () => {
    for (let i = 0; i < SECTION_JOIN_LIMITS.perSection; i += 1) assert.equal((await register(student(1, { sectionPassword: `wrong-${i}-x` }))).status, 400);
    const blocked = await register(student(1));
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.message, 'Too many tries. Please wait and try again.');
    assert.equal(await ctx.models.User.countDocuments({ email: 'rosa1@example.test' }), 0);
    // Another section still works from the same address.
    const other = await register(student(2, { sectionId: String(fx.sectionB._id) }));
    assert.equal(other.status, 201);
    // After 15 minutes it works again.
    sectionJoinGuard.now = () => Date.now() + SECTION_JOIN_LIMITS.windowMs + 1000;
    assert.equal((await register(student(1))).status, 201);
  });

  test('10 wrong tries from one address across sections, then 429', async () => {
    const ids = [fx.sectionA._id, fx.sectionB._id];
    for (let i = 0; i < SECTION_JOIN_LIMITS.perAddress; i += 1) {
      // Spread over sections so the per-section limit is not the one hit first.
      const sectionId = i < 4 ? ids[0] : i < 8 ? ids[1] : '0123456789abcdef0123456' + String(i).slice(-1);
      assert.equal((await register(student(1, { sectionId: String(sectionId), sectionPassword: `wrong-${i}-x` }))).status, 400, `try ${i}`);
    }
    assert.equal((await register(student(1))).status, 429);
  });
});

describe('changing a section password', () => {
  test('needs the instructor\'s own password, only for their own section, and leaves students as they are', async () => {
    const before = await ctx.models.User.find({ sectionId: fx.sectionA._id }).select('status sectionId').lean();
    const change = (id, body, token = fx.tokens.teachA) => ctx.call('PUT', `/sections/${id}/password`, { token, body });
    assert.equal((await change(fx.sectionA._id, { currentPassword: 'wrong', joinPassword: 'New-pass-1' })).status, 401);
    assert.equal((await change(fx.sectionB._id, { currentPassword: OWN_PASSWORD, joinPassword: 'New-pass-1' })).status, 404, "another instructor's section");
    assert.equal((await change(fx.sectionA._id, { currentPassword: OWN_PASSWORD, joinPassword: 'abc' })).status, 400);
    const ok = await change(fx.sectionA._id, { currentPassword: OWN_PASSWORD, joinPassword: 'New-pass-1' });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    noHash(ok);
    const after = await ctx.models.User.find({ sectionId: fx.sectionA._id }).select('status sectionId').lean();
    assert.deepEqual(after, before, 'enrolled students unchanged');
    assert.equal((await register(student(1))).status, 400, 'the old password no longer works');
    assert.equal((await register(student(1, { sectionPassword: 'New-pass-1' }))).status, 201);
  });

  test('"My sections" lists only the instructor\'s own sections, with counts and open or closed', async () => {
    const r = await ctx.call('GET', '/sections/mine', { token: fx.tokens.teachA });
    assert.deepEqual(r.body.map((s) => s.sectionName), ['Test A']);
    assert.equal(r.body[0].isOpen, true);
    assert.equal(r.body[0].studentCount, 2);
    noHash(r);
  });
});

describe('account requests by section', () => {
  let rosaA;
  let rosaB;
  beforeEach(async () => {
    await register(student(1));
    await register(student(2, { sectionId: String(fx.sectionB._id) }));
    rosaA = await ctx.models.User.findOne({ email: 'rosa1@example.test' });
    rosaB = await ctx.models.User.findOne({ email: 'rosa2@example.test' });
  });

  test('an instructor sees only their own sections\' requests, with counts', async () => {
    const r = await ctx.call('GET', '/account-requests', { token: fx.tokens.teachA });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.requests.map((q) => q.email), ['rosa1@example.test']);
    assert.equal(r.body.requests[0].sectionName, 'Test A');
    assert.deepEqual(r.body.sections.map((s) => [s.sectionName, s.pendingCount]), [['Test A', 1]]);
    const users = await ctx.call('GET', '/users?role=student&status=pending', { token: fx.tokens.teachA });
    assert.deepEqual(users.body.map((u) => u.email), ['rosa1@example.test']);
    assert.equal((await ctx.call('GET', `/users/${rosaB._id}`, { token: fx.tokens.teachA })).status, 404);
  });

  test('an instructor cannot approve or reject another instructor\'s request (404), by any route', async () => {
    assert.equal((await ctx.call('POST', `/account-requests/${rosaB._id}/approve`, { token: fx.tokens.teachA })).status, 404);
    assert.equal((await ctx.call('DELETE', `/account-requests/${rosaB._id}`, { token: fx.tokens.teachA })).status, 404);
    assert.equal((await ctx.call('PATCH', `/users/${rosaB._id}`, { token: fx.tokens.teachA, body: { status: 'active' } })).status, 404);
    assert.equal((await ctx.call('DELETE', `/users/${rosaB._id}`, { token: fx.tokens.teachA })).status, 404);
    assert.equal((await ctx.call('POST', '/account-requests/approve-all', { token: fx.tokens.teachA, body: { sectionId: fx.sectionB._id } })).status, 404);
    assert.equal((await ctx.models.User.findById(rosaB._id)).status, 'pending');
  });

  test('approving keeps the section the student chose; it cannot be moved', async () => {
    assert.equal((await ctx.call('PATCH', `/users/${rosaA._id}`, { token: fx.tokens.teachA, body: { sectionId: fx.sectionB._id } })).status, 403);
    const ok = await ctx.call('POST', `/account-requests/${rosaA._id}/approve`, { token: fx.tokens.teachA });
    assert.equal(ok.status, 200);
    const saved = await ctx.models.User.findById(rosaA._id).lean();
    assert.equal(saved.status, 'active');
    assert.equal(String(saved.sectionId), String(fx.sectionA._id));
    assert.equal(await ctx.models.Notification.countDocuments({ userId: rosaA._id, type: 'account-approved' }), 1);
  });

  test('approve all approves the shown section only; reject removes the request', async () => {
    await register(student(3));
    const all = await ctx.call('POST', '/account-requests/approve-all', { token: tokenB, body: { sectionId: fx.sectionB._id } });
    assert.deepEqual(all.body, { approved: 1 });
    assert.equal((await ctx.models.User.findById(rosaA._id)).status, 'pending');
    assert.equal((await ctx.call('DELETE', `/account-requests/${rosaA._id}`, { token: fx.tokens.teachA })).status, 200);
    assert.equal(await ctx.models.User.countDocuments({ _id: rosaA._id }), 0);
  });

  test('a request for a section nobody looks after shows to every instructor as unassigned', async () => {
    const loose = await ctx.models.Section.create({ sectionName: 'Loose', joinPasswordHash: await bcrypt.hash('Loose-pass', 4), joinPasswordSetAt: new Date() });
    const r = await register(student(4, { sectionId: String(loose._id), sectionPassword: 'Loose-pass' }));
    assert.equal(r.status, 201);
    for (const token of [fx.tokens.teachA, tokenB]) {
      const list = await ctx.call('GET', '/account-requests', { token });
      const row = list.body.requests.find((q) => q.email === 'rosa4@example.test');
      assert.ok(row?.unassigned, 'visible as unassigned');
      assert.equal(list.body.unassigned.pendingCount, 1);
    }
    // Every active instructor was told, so it is not lost.
    assert.equal(await ctx.models.Notification.countDocuments({ type: 'account-request', 'meta.sectionId': String(loose._id) }), 2);
  });
});

describe('the removed "Add student" route', () => {
  test('answers 410 with a clear message and creates nothing', async () => {
    const users = await countUsers();
    const r = await ctx.call('POST', '/users', { token: fx.tokens.teachA, body: { firstName: 'New', lastName: 'Student', email: 'new@example.test', schoolId: '2025-0101', sectionId: fx.sectionA._id } });
    assert.equal(r.status, 410);
    assert.equal(r.body.code, 'add_student_removed');
    assert.match(r.body.message, /section password/);
    assert.equal(await countUsers(), users);
    assert.equal((await ctx.call('POST', '/users', { token: fx.tokens.ana, body: {} })).status, 403, 'students are still refused first');
  });
});
