/**
 * The instructor email check (no more head approval): register, get a
 * 6-digit code by email, type it, and the account turns on with its first
 * section. Also the code rules, the same answers for unknown emails, the
 * login of an unconfirmed teacher, re-registering, the 24 hour cleanup, the
 * section open rule, the content editing flag, the email itself and the
 * migration plan. In-memory MongoDB and a pretend email provider only.
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { TEST_SECTION_PASSWORD, seedFixture, startTestServer } from './helpers.js';
import { mockMail } from './mailMock.js';
import { sectionJoinGuard } from '../utils/sectionPassword.js';
import { teacherRequestGuard } from '../utils/teacherRequest.js';
import { loginGuard } from '../utils/loginGuard.js';
import { resetResendShadow } from '../controllers/emailVerification.controller.js';
import { emailDomainAllowed, instructorDomainsFrom, maskEmail } from '../utils/instructorVerification.js';
import { removeStaleUnverifiedTeachers } from '../utils/unverifiedCleanup.js';
import { codeMatches, hashCode } from '../utils/emailCode.js';
import { verificationEmail } from '../mail/verificationCodeEmail.js';
import { planInstructorVerification, restoreWrites } from '../scripts/lib/instructorVerificationPlan.js';
import { setContentEdit } from '../scripts/lib/contentEdit.js';
import { generateInstructorAccessCode, INSTRUCTOR_ACCESS_CODE_ALPHABET, INSTRUCTOR_ACCESS_CODE_CLOSED, INSTRUCTOR_ACCESS_CODE_INVALID, rotateInstructorAccessCode, setInitialInstructorAccessCode } from '../utils/instructorAccessCode.js';
import { instructorAccessCodeGuard } from '../middleware/instructorAccessCodeGuard.js';

let ctx;
let fx;
let mail;
let ipCounter = 0;
let ACCESS_CODE;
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
  mail.sent.length = 0;
  sectionJoinGuard.reset();
  teacherRequestGuard.reset();
  loginGuard.reset();
  instructorAccessCodeGuard.reset();
  ACCESS_CODE = (await setInitialInstructorAccessCode()).code;
  resetResendShadow();
  ipCounter += 1;
});
afterEach(() => {
  delete process.env.INSTRUCTOR_EMAIL_DOMAINS;
  delete process.env.INSTRUCTOR_DEFAULT_CONTENT_EDIT;
});

// Each test gets its own address, so the per-address limits never mix tests.
const ip = () => ({ 'X-Forwarded-For': `10.7.${ipCounter % 250}.1` });
const call = (method, path, opts = {}) => ctx.call(method, path, { ...opts, headers: { ...ip(), ...(opts.headers ?? {}) } });
const EMAIL = 'maria@example.test';
const teacher = (extra = {}) => ({
  role: 'instructor',
  firstName: 'Maria',
  lastName: 'Santos',
  email: EMAIL,
  password: PASSWORD,
  instructorAccessCode: ACCESS_CODE,
  sectionName: 'BSA 4-1',
  sectionPassword: 'Corn field 44',
  confirmSectionPassword: 'Corn field 44',
  acceptedTerms: true,
  ...extra,
});
const register = (extra) => call('POST', '/auth/register', { body: teacher(extra) });
const verify = (code, email = EMAIL) => call('POST', '/auth/verify-email', { body: { email, code } });
const resend = (email = EMAIL) => call('POST', '/auth/resend-verification', { body: { email } });
const saved = () => ctx.models.User.findOne({ email: EMAIL }).select('+emailVerification').lean();
const setState = (fields) => ctx.models.User.updateOne({ email: EMAIL }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`emailVerification.${k}`, v])) });
const wrongOf = (code) => String((Number(code) + 1) % 1000000).padStart(6, '0');

describe('registering and typing the code', () => {
  test('instructor access codes are eight cryptographically selected unambiguous characters', () => {
    const one = generateInstructorAccessCode();
    const two = generateInstructorAccessCode();
    assert.match(one, /^[A-HJ-NP-Z2-9]{8}$/);
    assert.equal(one.length, 8);
    assert.ok([...one].every((char) => INSTRUCTOR_ACCESS_CODE_ALPHABET.includes(char)));
    assert.notEqual(one, two);
  });

  test('missing and incorrect access codes return the same generic response and create no account', async () => {
    const missing = await register({ instructorAccessCode: '' });
    const incorrect = await register({ email: 'other@example.test', instructorAccessCode: 'ABCDEFGH' });
    assert.equal(missing.status, 400);
    assert.equal(incorrect.status, 400);
    assert.equal(missing.body.message, INSTRUCTOR_ACCESS_CODE_INVALID);
    assert.equal(incorrect.body.message, INSTRUCTOR_ACCESS_CODE_INVALID);
    assert.equal(missing.body.code, incorrect.body.code);
    assert.equal(await ctx.models.User.countDocuments({ role: 'instructor', email: { $in: [EMAIL, 'other@example.test'] } }), 0);
  });

  test('instructor registration is closed with the specified message until a code is set', async () => {
    await ctx.models.InstructorAccessCode.deleteMany({});
    const result = await register();
    assert.equal(result.status, 403);
    assert.equal(result.body.message, INSTRUCTOR_ACCESS_CODE_CLOSED);
  });

  test('the setup operation creates one hashed code and is idempotent', async () => {
    await ctx.models.InstructorAccessCode.deleteMany({});
    const oldLogCount = await ctx.models.ActivityLog.countDocuments({ entityType: 'instructorAccessCode' });
    const first = await setInitialInstructorAccessCode();
    const second = await setInitialInstructorAccessCode();
    const stored = await ctx.models.InstructorAccessCode.findById('active').select('+hash').lean();
    assert.equal(first.created, true);
    assert.equal(second.created, false);
    assert.equal(typeof first.code, 'string');
    assert.ok(await bcrypt.compare(first.code, stored.hash));
    assert.notEqual(stored.hash, first.code);
    assert.equal(await ctx.models.InstructorAccessCode.countDocuments(), 1);
    const logs = await ctx.models.ActivityLog.find({ entityType: 'instructorAccessCode' }).lean();
    assert.equal(logs.length, oldLogCount + 1);
    assert.equal(logs.at(-1).action, 'create');
    assert.ok(!JSON.stringify(logs).includes(first.code));
    assert.ok(!JSON.stringify(logs).includes(stored.hash));
  });

  test('only the latest rotated code works and hashes stay out of API and activity log', async () => {
    const storedBefore = await ctx.models.InstructorAccessCode.findById('active').select('+hash').lean();
    const rotated = await call('POST', '/users/instructor-access-code', { token: fx.tokens.teachA });
    assert.equal(rotated.status, 201, JSON.stringify(rotated.body));
    assert.equal(rotated.body.code.length, 8);
    assert.equal(rotated.body.createdBy, 'TeachA Tester');
    assert.ok(rotated.body.updatedAt);
    assert.ok(rotated.body.rotatedAt);
    assert.ok(!JSON.stringify(rotated.body).includes(storedBefore.hash));
    const storedAfter = await ctx.models.InstructorAccessCode.findById('active').select('+hash').lean();
    assert.ok(await bcrypt.compare(rotated.body.code, storedAfter.hash));
    assert.notEqual(storedBefore.hash, storedAfter.hash);
    assert.ok(storedAfter.rotatedAt instanceof Date);
    assert.equal(storedAfter.createdBy, 'TeachA Tester');
    assert.ok(storedAfter.updatedAt instanceof Date);

    const stale = await register({ instructorAccessCode: ACCESS_CODE });
    assert.equal(stale.status, 400);
    assert.equal(stale.body.message, INSTRUCTOR_ACCESS_CODE_INVALID);
    const current = await register({ email: 'current@example.test', instructorAccessCode: rotated.body.code });
    assert.equal(current.status, 201, JSON.stringify(current.body));
    const logs = await ctx.models.ActivityLog.find({ entityType: 'instructorAccessCode' }).lean();
    assert.equal(logs.length, 2);
    assert.deepEqual(logs.map((entry) => entry.action).sort(), ['create', 'rotate']);
    assert.equal(logs.find((entry) => entry.action === 'rotate').actorName, 'TeachA Tester');
    const serialized = JSON.stringify(logs);
    assert.ok(!serialized.includes(rotated.body.code));
    assert.ok(!serialized.includes(storedAfter.hash));
    assert.ok(!JSON.stringify(current.body).includes(storedAfter.hash));
  });

  test('access code attempts are limited independently by email and IP and seed emails cannot bypass registration limits', async () => {
    const limited = [];
    for (let index = 0; index < 11; index += 1) {
      limited.push(await call('POST', '/auth/register', {
        body: teacher({ instructorAccessCode: 'ABCDEFGH' }),
        headers: { 'X-Forwarded-For': `10.8.${index}.1` },
      }));
    }
    assert.ok(limited.slice(0, 10).every((response) => response.status === 400));
    assert.equal(limited[10].status, 429);

    const seedEmail = 'seed-instructor@example.test';
    await ctx.models.User.create({ role: 'instructor', firstName: 'Seed', lastName: 'Teacher', email: seedEmail, passwordHash: 'x', status: 'active', isSeedData: true });
    process.env.DEMO_SKIP_LOGIN_LIMIT = 'true';
    try {
      const spoofed = [];
      for (let index = 0; index < 11; index += 1) {
        spoofed.push(await call('POST', '/auth/register', {
          body: teacher({ email: seedEmail, instructorAccessCode: 'ABCDEFGH' }),
          headers: { 'X-Forwarded-For': `10.9.${index}.1` },
        }));
      }
      assert.ok(spoofed.slice(0, 10).every((response) => response.status === 400));
      assert.equal(spoofed[10].status, 429);
    } finally {
      delete process.env.DEMO_SKIP_LOGIN_LIMIT;
    }
  });

  test('rotation requires an authenticated instructor with Course access', async () => {
    const path = '/users/instructor-access-code';
    const statusPath = '/users/instructor-access-code/status';
    assert.equal((await call('POST', path)).status, 401);
    assert.equal((await call('POST', path, { token: fx.tokens.ana })).status, 403);
    assert.equal((await call('GET', statusPath)).status, 401);
    assert.equal((await call('GET', statusPath, { token: fx.tokens.ana })).status, 403);
    const regular = await ctx.models.User.create({ role: 'instructor', firstName: 'Regular', lastName: 'Teacher', email: 'regular@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: false });
    assert.equal((await call('POST', path, { token: ctx.issueToken(regular) })).status, 403);
    assert.equal((await call('GET', statusPath, { token: ctx.issueToken(regular) })).status, 403);
    const status = await call('GET', statusPath, { token: fx.tokens.teachA });
    const stored = await ctx.models.InstructorAccessCode.findById('active').select('+hash').lean();
    assert.equal(status.status, 200);
    assert.equal(status.body.configured, true);
    assert.ok(!JSON.stringify(status.body).includes(stored.hash));
    const authorized = await call('POST', path, { token: fx.tokens.teachA });
    assert.equal(authorized.status, 201);
  });

  test('a failed audit-log write rolls back code rotation and its audit row', async () => {
    const before = await ctx.models.InstructorAccessCode.findById('active').select('+hash revision').lean();
    const count = await ctx.models.ActivityLog.countDocuments({ entityType: 'instructorAccessCode' });
    const originalCreate = ctx.models.ActivityLog.create;
    ctx.models.ActivityLog.create = async () => { throw new Error('forced activity log failure'); };
    try {
      await assert.rejects(() => rotateInstructorAccessCode({ _id: fx.teachA._id, name: 'TeachA Tester', role: 'instructor' }), /forced activity log failure/);
    } finally {
      ctx.models.ActivityLog.create = originalCreate;
    }
    const after = await ctx.models.InstructorAccessCode.findById('active').select('+hash revision').lean();
    assert.equal(after.hash, before.hash);
    assert.equal(after.revision, before.revision);
    assert.equal(await ctx.models.ActivityLog.countDocuments({ entityType: 'instructorAccessCode' }), count);
  });

  test('a registration overlapping a committed rotation cannot use the old code', async () => {
    const originalCompare = bcrypt.compare;
    let calls = 0;
    let signalSecondCompare;
    const secondCompareStarted = new Promise((resolve) => { signalSecondCompare = resolve; });
    let releaseSecondCompare;
    const waitForRelease = new Promise((resolve) => { releaseSecondCompare = resolve; });
    bcrypt.compare = async (...args) => {
      calls += 1;
      if (calls === 2) {
        signalSecondCompare();
        await waitForRelease;
      }
      return originalCompare(...args);
    };
    try {
      const registering = register({ email: 'race@example.test', instructorAccessCode: ACCESS_CODE });
      await secondCompareStarted;
      const rotation = await call('POST', '/users/instructor-access-code', { token: fx.tokens.teachA });
      assert.equal(rotation.status, 201, JSON.stringify(rotation.body));
      releaseSecondCompare();
      const result = await registering;
      assert.equal(result.status, 400);
      assert.equal(result.body.message, INSTRUCTOR_ACCESS_CODE_INVALID);
      assert.equal(await ctx.models.User.countDocuments({ email: 'race@example.test' }), 0);
    } finally {
      releaseSecondCompare();
      bcrypt.compare = originalCompare;
    }
  });

  test('makes an unconfirmed account, sends a code, gives no token', async () => {
    const r = await register();
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.deepEqual(r.body, { verificationRequired: true, email: 'm***@example.test', cooldownSeconds: 60, token: null });
    const user = await saved();
    assert.equal(user.status, 'pending');
    assert.equal(user.emailVerified, false);
    assert.equal(user.canEditCourseContent, false, 'new teachers cannot edit course content by default');
    assert.equal(mail.countFor(EMAIL), 1);
    const code = mail.codeFor(EMAIL);
    assert.match(code, /^\d{6}$/);
    // Only the hash is stored, and it never leaves the server.
    assert.notEqual(user.emailVerification.codeHash, code);
    assert.ok(codeMatches(code, user.emailVerification.codeHash));
    assert.ok(user.emailVerification.registeredAt);
    assert.ok(!JSON.stringify(r.body).includes(code));
    assert.equal(await ctx.models.Section.countDocuments({ sectionName: 'BSA 4-1' }), 0, 'no section before the code');
  });

  test('the right code turns the account on, opens the first section and signs the teacher in', async () => {
    await register();
    const r = await verify(mail.codeFor(EMAIL));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.token);
    assert.match(r.body.welcome, /Welcome to AgriCore/);
    assert.equal(r.body.user.status, 'active');
    assert.equal(r.body.user.emailVerified, true);
    assert.ok(!('emailVerification' in r.body.user) && !('passwordHash' in r.body.user), 'nothing secret in the answer');
    const user = await saved();
    assert.equal(user.emailVerification.codeHash, null, 'the code is spent');
    assert.ok(user.emailVerification.verifiedAt);
    const section = await ctx.models.Section.findOne({ sectionName: 'BSA 4-1' }).lean();
    assert.equal(String(section.instructorId), String(user._id));
    assert.ok(section.joinPasswordSetAt);
    // The token works on protected routes, and a student can now join.
    assert.equal((await ctx.call('GET', '/auth/me', { token: r.body.token })).status, 200);
    const option = (await ctx.call('GET', '/sections/options')).body.find((o) => o.sectionName === 'BSA 4-1');
    assert.equal(option.isOpen, true);
    // The same code cannot be used twice.
    assert.equal((await verify(mail.codeFor(EMAIL))).status, 400);
  });

  test('a wrong code: one line, and the 5th wrong try stops the code working', async () => {
    await register();
    const code = mail.codeFor(EMAIL);
    for (let i = 0; i < 5; i += 1) {
      const r = await verify(wrongOf(code));
      assert.equal(r.status, 400);
      assert.equal(r.body.message, 'That code is not correct.');
    }
    const r = await verify(code);
    assert.equal(r.status, 400, 'even the right code no longer works');
    assert.equal(r.body.message, 'That code is not correct.');
    assert.equal((await saved()).emailVerification.codeHash, null);
    // A new code works again.
    await setState({ lastSentAt: new Date(Date.now() - 61000) });
    assert.equal((await resend()).status, 200);
    assert.equal((await verify(mail.codeFor(EMAIL))).status, 200);
  });

  test('an expired code: a new one is sent with a clear message', async () => {
    await register();
    const old = mail.codeFor(EMAIL);
    await setState({ expiresAt: new Date(Date.now() - 1000), lastSentAt: new Date(Date.now() - 16 * 60000) });
    const r = await verify(old);
    assert.equal(r.status, 400);
    assert.equal(r.body.message, 'That code has expired. We sent you a new one.');
    assert.equal(r.body.code, 'code_expired');
    assert.equal(mail.countFor(EMAIL), 2);
    const fresh = mail.codeFor(EMAIL);
    assert.equal((await verify(fresh)).status, 200);
  });

  test('the code expires in 15 minutes', async () => {
    await register();
    const { expiresAt } = (await saved()).emailVerification;
    const minutes = (new Date(expiresAt).getTime() - Date.now()) / 60000;
    assert.ok(minutes > 14.5 && minutes <= 15, String(minutes));
  });
});

describe('resending a code', () => {
  test('60 second wait between codes, and at most 3 codes in 15 minutes', async () => {
    await register();
    const early = await resend();
    assert.equal(early.status, 429);
    assert.match(early.body.message, /^Please wait \d+ seconds before asking for a new code\.$/);
    assert.ok(Number(early.headers.get('retry-after')) > 50);

    await setState({ lastSentAt: new Date(Date.now() - 61000) });
    assert.equal((await resend()).status, 200);
    await setState({ lastSentAt: new Date(Date.now() - 61000) });
    const third = await resend();
    assert.deepEqual([third.status, third.body.cooldownSeconds], [200, 60]);
    assert.equal(mail.countFor(EMAIL), 3);

    await setState({ lastSentAt: new Date(Date.now() - 61000) });
    const fourth = await resend();
    assert.equal(fourth.status, 429, 'the 4th code in 15 minutes is refused');
    assert.match(fourth.body.message, /too many times/);
    assert.equal(mail.countFor(EMAIL), 3);

    // After the 15 minutes a code can be sent again.
    await setState({ windowStartedAt: new Date(Date.now() - 16 * 60000) });
    assert.equal((await resend()).status, 200);
  });

  test('an unknown email gets exactly the same answers', async () => {
    await register();
    const real = await (async () => {
      await setState({ lastSentAt: new Date(Date.now() - 61000) });
      return resend();
    })();
    const unknown = await resend('nobody@example.test');
    assert.deepEqual([unknown.status, unknown.body], [real.status, real.body]);
    const realWait = await resend();
    const unknownWait = await resend('nobody@example.test');
    assert.deepEqual([unknownWait.status, unknownWait.body.code], [realWait.status, realWait.body.code]);
    assert.equal(mail.countFor('nobody@example.test'), 0, 'nothing is sent');

    const wrongReal = await verify('123456');
    const wrongUnknown = await verify('123456', 'nobody@example.test');
    assert.deepEqual([wrongUnknown.status, wrongUnknown.body], [wrongReal.status, wrongReal.body]);
    // A confirmed account answers like an unknown one too.
    const confirmed = await verify('123456', fx.teachA.email);
    assert.deepEqual([confirmed.status, confirmed.body], [wrongReal.status, wrongReal.body]);
    assert.equal((await resend(fx.teachA.email)).status, 200);
    assert.equal(mail.countFor(fx.teachA.email), 0);
  });
});

describe('signing in before the code is typed', () => {
  test('only the right password shows the code screen; a wrong one reveals nothing', async () => {
    await register();
    const right = await call('POST', '/auth/login', { body: { identifier: EMAIL, password: PASSWORD } });
    assert.equal(right.status, 403);
    assert.equal(right.body.code, 'email_unverified');
    assert.equal(right.body.email, 'm***@example.test');
    assert.ok(!('token' in right.body));
    assert.equal(mail.countFor(EMAIL), 1, 'signing in does not send a code by itself');

    const wrong = await call('POST', '/auth/login', { body: { identifier: EMAIL, password: 'wrong password 1' } });
    const unknown = await call('POST', '/auth/login', { body: { identifier: 'nobody@example.test', password: 'wrong password 1' } });
    assert.deepEqual([wrong.status, wrong.body], [unknown.status, unknown.body]);
    assert.equal(wrong.status, 401);
  });

  test('a token made for an unconfirmed teacher opens nothing', async () => {
    await register();
    const user = await ctx.models.User.findOne({ email: EMAIL });
    const token = ctx.issueToken(user);
    assert.equal((await ctx.call('GET', '/auth/me', { token })).status, 403);
    await ctx.models.User.updateOne({ _id: user._id }, { $set: { status: 'active' } });
    assert.equal((await ctx.call('GET', '/auth/me', { token })).status, 403, 'still refused while emailVerified is false');
  });
});

describe('registering again, and the 24 hour cleanup', () => {
  test('the email of an unconfirmed teacher can register again: it replaces the old account', async () => {
    await register();
    const first = await saved();
    const r = await register({ firstName: 'Mara', sectionName: 'BSA 4-1' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(await ctx.models.User.countDocuments({ email: EMAIL }), 1);
    const second = await saved();
    assert.notEqual(String(second._id), String(first._id));
    assert.equal(second.firstName, 'Mara');
    assert.equal(mail.countFor(EMAIL), 2);
    // A confirmed account is never replaced.
    assert.equal((await verify(mail.codeFor(EMAIL))).status, 200);
    assert.equal((await register({ sectionName: 'BSA 4-2' })).status, 409);
  });

  test('unconfirmed teachers and their unopened sections are removed after 24 hours', async () => {
    await register();
    const user = await saved();
    const { insertedId } = await ctx.models.Section.collection.insertOne({ sectionName: 'Never opened', instructorId: user._id, joinPasswordHash: null, joinPasswordSetAt: null });
    const unopened = { _id: insertedId };
    assert.deepEqual(await removeStaleUnverifiedTeachers(), { users: 0, sections: 0 }, 'not yet');
    const later = new Date(Date.now() + 24 * 60 * 60 * 1000 + 1000);
    assert.deepEqual(await removeStaleUnverifiedTeachers(later), { users: 1, sections: 1 });
    assert.equal(await ctx.models.User.countDocuments({ email: EMAIL }), 0);
    assert.equal(await ctx.models.Section.countDocuments({ _id: unopened._id }), 0);
    // Confirmed teachers, students and older waiting accounts (no registeredAt) stay.
    await ctx.models.User.create({ role: 'instructor', firstName: 'Old', lastName: 'Wait', email: 'old@example.test', passwordHash: 'x', status: 'pending', emailVerified: false });
    const counts = await ctx.models.User.countDocuments();
    await removeStaleUnverifiedTeachers(later);
    assert.equal(await ctx.models.User.countDocuments(), counts);
  });
});

describe('a section opens only when its instructor is confirmed', () => {
  test('a section linked to an unconfirmed instructor is closed and cannot be joined', async () => {
    await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { emailVerified: false } });
    const option = (await ctx.call('GET', '/sections/options')).body.find((o) => String(o._id) === String(fx.sectionA._id));
    assert.equal(option.isOpen, false);
    const join = await call('POST', '/auth/register', { body: { role: 'student', firstName: 'Rosa', lastName: 'Lim', email: 'rosa@example.test', password: PASSWORD, schoolId: '2025-1001', sectionId: String(fx.sectionA._id), sectionPassword: TEST_SECTION_PASSWORD, acceptedTerms: true } });
    assert.equal(join.status, 400);
    await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { emailVerified: true } });
    assert.equal((await ctx.call('GET', '/sections/options')).body.find((o) => String(o._id) === String(fx.sectionA._id)).isOpen, true);
  });
});

describe('settings', () => {
  test('INSTRUCTOR_EMAIL_DOMAINS limits teacher sign up only', async () => {
    assert.deepEqual(instructorDomainsFrom({}), []);
    assert.deepEqual(instructorDomainsFrom({ INSTRUCTOR_EMAIL_DOMAINS: ' dorsu.edu.ph, @Example.org ,' }), ['dorsu.edu.ph', 'example.org']);
    assert.equal(emailDomainAllowed('a@dorsu.edu.ph', ['dorsu.edu.ph']), true);
    assert.equal(emailDomainAllowed('a@mail.dorsu.edu.ph', ['dorsu.edu.ph']), true);
    assert.equal(emailDomainAllowed('a@notdorsu.edu.ph', ['dorsu.edu.ph']), false);
    process.env.INSTRUCTOR_EMAIL_DOMAINS = 'school.test';
    const r = await register();
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'instructor_domain');
    assert.equal((await register({ email: 'maria@school.test' })).status, 201);
    const student = await call('POST', '/auth/register', { body: { role: 'student', firstName: 'Rosa', lastName: 'Lim', email: 'rosa@example.test', password: PASSWORD, schoolId: '2025-1001', sectionId: String(fx.sectionA._id), sectionPassword: TEST_SECTION_PASSWORD, acceptedTerms: true } });
    assert.equal(student.status, 201, 'students are not limited');
  });

  test('INSTRUCTOR_DEFAULT_CONTENT_EDIT=true lets new teachers edit content', async () => {
    process.env.INSTRUCTOR_DEFAULT_CONTENT_EDIT = 'true';
    await register();
    assert.equal((await saved()).canEditCourseContent, true);
  });

  test('masked email', () => {
    assert.equal(maskEmail('juan@dorsu.edu.ph'), 'j***@dorsu.edu.ph');
    assert.equal(maskEmail('bad'), '');
  });
});

describe('course content editing', () => {
  test('a new teacher manages their sections but gets 403 on shared content; the script turns it on', async () => {
    await register();
    const { token } = (await verify(mail.codeFor(EMAIL))).body;
    assert.equal((await ctx.call('GET', '/sections/mine', { token })).status, 200, 'their own sections');
    assert.equal((await ctx.call('GET', '/modules', { token })).status, 200, 'they can see and preview lessons');
    const lesson = await ctx.models.Lesson.findOne().lean();
    for (const [method, path, body] of [
      ['POST', '/modules', { title: 'X', moduleNumber: 9 }],
      ['PATCH', `/lessons/${lesson._id}`, { title: 'Y' }],
      ['POST', '/missions', { title: 'Z' }],
      ['PATCH', '/lessons/reorder', { moduleId: String(lesson.moduleId), lessonIds: [] }],
    ]) {
      const r = await ctx.call(method, path, { token, body });
      assert.equal(r.status, 403, `${method} ${path}`);
      assert.equal(r.body.message, 'You can view this module. Ask an instructor with Course access for edit access.');
    }
    assert.deepEqual(await setContentEdit(EMAIL, true), { found: true, changed: true, value: true, name: 'Maria Santos' });
    const r = await ctx.call('PATCH', `/lessons/${lesson._id}`, { token, body: { title: 'Y' } });
    assert.notEqual(r.status, 403);
    assert.equal((await setContentEdit('nobody@example.test', true)).found, false);
  });

  test('instructors with no explicit Course access are not editors', async () => {
    await ctx.models.User.collection.updateOne({ _id: fx.teachA._id }, { $unset: { canEditCourseContent: '' } });
    const lesson = await ctx.models.Lesson.findOne().lean();
    const r = await ctx.call('PATCH', `/lessons/${lesson._id}`, { token: fx.tokens.teachA, body: { title: lesson.title } });
    assert.equal(r.status, 403, JSON.stringify(r.body));
  });
});

describe('the email', () => {
  test('subject, big code, expiry and ignore lines, escaped name, plain text part', async () => {
    const m = verificationEmail({ firstName: '<b>Ana</b>', code: '042917' });
    assert.equal(m.subject, 'Your AgriCore verification code');
    assert.ok(m.html.includes('042917'));
    assert.ok(m.html.includes('This code expires in 15 minutes.'));
    assert.ok(m.html.includes('If you did not create an AgriCore account, you can ignore this email.'));
    assert.ok(!m.html.includes('<b>Ana</b>') && m.html.includes('&lt;b&gt;Ana&lt;/b&gt;'));
    assert.match(m.html, /images\/email\//, 'the shared layout with the logos');
    assert.ok(m.text.includes('042917') && m.text.includes('This code expires in 15 minutes.'));
    assert.ok(!/[–—]/.test(m.html + m.text), 'no long dashes');
    await register();
    const sent = mail.sent.at(-1);
    assert.equal(sent.subject, 'Your AgriCore verification code');
    assert.ok(sent.htmlContent && sent.textContent);
  });

  test('the code is a hash at rest and compared in constant time', () => {
    assert.equal(hashCode('123456').length, 64);
    assert.equal(codeMatches('123456', hashCode('123456')), true);
    assert.equal(codeMatches('123457', hashCode('123456')), false);
    assert.equal(codeMatches('123456', null), false);
  });
});

describe('the migration', () => {
  const users = [
    { _id: 1, role: 'instructor', email: 'a@x.test', status: 'active' },
    { _id: 2, role: 'instructor', email: 'b@x.test', status: 'pending' },
    { _id: 3, role: 'instructor', email: 'c@x.test', status: 'active', emailVerified: true, canEditCourseContent: false },
    { _id: 4, role: 'student', email: 's@x.test', status: 'active' },
    { _id: 5, role: 'instructor', email: 'd@x.test', status: 'inactive' },
  ];

  test('active email verification changes, pending code state, and students are handled without changing Course access', () => {
    const plan = planInstructorVerification(users);
    assert.deepEqual(plan.map((c) => [c._id, c.set]), [
      [1, { emailVerified: true }],
      [2, { emailVerified: false }],
    ]);
    const after = users.map((u) => ({ ...u, ...(plan.find((c) => c._id === u._id)?.set ?? {}) }));
    assert.deepEqual(planInstructorVerification(after), [], 'nothing to change');
  });

  test('restore puts the old values back', () => {
    const plan = planInstructorVerification(users);
    assert.deepEqual(restoreWrites({ changes: plan }), [
      { _id: 1, update: { $unset: { emailVerified: 1 } } },
      { _id: 2, update: { $unset: { emailVerified: 1 } } },
    ]);
  });

  test('a migrated pending teacher signs in, asks for a code and is turned on with their section', async () => {
    await ctx.models.User.create({
      role: 'instructor', firstName: 'Pia', lastName: 'Reyes', email: 'pia@example.test',
      passwordHash: (await import('bcryptjs')).default.hashSync(PASSWORD, 4), status: 'pending', emailVerified: false,
      teacherRequest: { sectionName: 'BSA 4-9', joinPasswordHash: (await import('bcryptjs')).default.hashSync('Corn field 44', 4), requestedAt: new Date() },
    });
    const login = await call('POST', '/auth/login', { body: { identifier: 'pia@example.test', password: PASSWORD } });
    assert.equal(login.body.code, 'email_unverified');
    assert.equal((await resend('pia@example.test')).status, 200);
    const r = await verify(mail.codeFor('pia@example.test'), 'pia@example.test');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(await ctx.models.Section.countDocuments({ sectionName: 'BSA 4-9' }), 1);
    // An older waiting account is never timed out.
    const pia = await ctx.models.User.findOne({ email: 'pia@example.test' }).select('+emailVerification').lean();
    assert.equal(pia.emailVerification.registeredAt, null);
  });
});
