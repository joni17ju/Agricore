/**
 * Instructor sign up (2026-12-28): any email domain, no section fields, one
 * account per email, a code by email, then approval. In-memory MongoDB and a
 * pretend email provider only.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { mockMail } from './mailMock.js';
import { teacherRequestGuard } from '../utils/teacherRequest.js';
import { loginGuard } from '../utils/loginGuard.js';
import { DISPOSABLE_DOMAINS, isDisposableEmail, isEmailAddress } from '../utils/emailRules.js';
import { resetResendShadow } from '../controllers/emailVerification.controller.js';

let ctx;
let fx;
let mail;
let n = 0;
const PASSWORD = 'my rice field 2026';
const TAKEN = 'An account with this email already exists. Try logging in or use Forgot password.';

before(async () => {
  ctx = await startTestServer();
  mail = mockMail();
  await ctx.models.User.init();
});
after(async () => {
  mail?.restore();
  await ctx?.stop();
});
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  mail.sent.length = 0;
  teacherRequestGuard.reset();
  loginGuard.reset();
  resetResendShadow();
  n += 1;
});

// Each test gets its own address, so the per-address limits never mix tests.
const call = (method, path, opts = {}) => ctx.call(method, path, { ...opts, headers: { 'X-Forwarded-For': `10.9.${n % 250}.1` } });
const register = (extra = {}) => call('POST', '/auth/register', { body: { role: 'instructor', firstName: 'Maria', lastName: 'Santos', email: 'maria@gmail.com', password: PASSWORD, acceptedTerms: true, ...extra } });
const accounts = (email) => ctx.models.User.countDocuments({ email });

describe('email rules', () => {
  test('any domain is accepted; malformed addresses are not', async () => {
    for (const email of ['a@dorsu.edu.ph', 'juan.cruz+ag@gmail.com', 'x@mail.school.org', 'ana@yahoo.com.ph']) assert.equal(isEmailAddress(email), true, email);
    for (const email of ['', 'a', 'a@', '@b.com', 'a@b', 'a b@c.com', 'a..b@c.com', '.a@c.com', 'a@-c.com', 'a@c.c0m', `${'x'.repeat(65)}@c.com`, `a@${'x'.repeat(250)}.com`, 'a@@c.com']) {
      assert.equal(isEmailAddress(email), false, email);
    }
    const front = await import('../../frontend/src/utils/validation.js');
    for (const email of ['a@dorsu.edu.ph', 'a@b', 'a..b@c.com', 'ana@yahoo.com.ph']) assert.equal(front.isEmailAddress(email), isEmailAddress(email), email);
    for (const email of ['a@dorsu.edu.ph', 'b@gmail.com', 'c@outlook.com']) assert.equal((await register({ email })).status, 201, email);
    const bad = await register({ email: 'not-an-email' });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.code, 'bad_email');
  });

  test('throwaway mail services are refused', async () => {
    assert.ok(DISPOSABLE_DOMAINS.length >= 24);
    assert.equal(isDisposableEmail('a@sub.mailinator.com'), true);
    const r = await register({ email: 'a@Mailinator.com' });
    assert.equal(r.status, 400);
    assert.equal(r.body.message, 'Please use a different email address.');
    assert.equal(await accounts('a@mailinator.com'), 0);
  });
});

describe('one account for each email', () => {
  test('a taken email gets the same answer for every role, in any letter case or with spaces', async () => {
    const student = await ctx.models.User.findOne({ role: 'student' }).lean();
    const admin = await ctx.models.User.findOne({ role: 'admin' }).lean();
    const answers = [];
    for (const email of [fx.teachA.email, student.email, admin.email, `  ${student.email.toUpperCase()}  `]) {
      const r = await register({ email });
      assert.equal(r.status, 409, email);
      answers.push(JSON.stringify(r.body));
      assert.equal(r.body.message, TAKEN);
      assert.ok(!/student|instructor|admin|pending|active/i.test(r.body.message));
    }
    assert.equal(new Set(answers).size, 1, 'no hint of role or status');
    assert.equal(mail.sent.length, 0);
  });

  test('two sign ups at the same moment make one account', async () => {
    const results = await Promise.all([register(), register({ email: ' MARIA@gmail.com ' })]);
    assert.ok(results.every((r) => [201, 409].includes(r.status)), JSON.stringify(results.map((r) => r.body)));
    assert.equal(await accounts('maria@gmail.com'), 1);
  });

  test('an unverified account is replaced by a new sign up and gets a new code', async () => {
    await register({ firstName: 'Wrong' });
    const old = mail.codeFor('maria@gmail.com');
    const r = await register({ password: 'other farm words 77' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(await accounts('maria@gmail.com'), 1);
    assert.equal((await ctx.models.User.findOne({ email: 'maria@gmail.com' }).lean()).firstName, 'Maria');
    assert.equal(mail.countFor('maria@gmail.com'), 2);
    const fresh = mail.codeFor('maria@gmail.com');
    if (fresh !== old) assert.equal((await call('POST', '/auth/verify-email', { body: { email: 'maria@gmail.com', code: old } })).status, 400, 'the old code stopped working');
  });

  test('a verified account is not replaced', async () => {
    await register();
    await call('POST', '/auth/verify-email', { body: { email: 'maria@gmail.com', code: mail.codeFor('maria@gmail.com') } });
    const again = await register();
    assert.equal(again.status, 409);
    assert.equal(again.body.message, TAKEN);
  });
});

const saved = (email = 'maria@gmail.com') => ctx.models.User.findOne({ email }).select('+emailVerification').lean();
const verify = (code, email = 'maria@gmail.com') => call('POST', '/auth/verify-email', { body: { email, code } });
const resend = (email = 'maria@gmail.com') => call('POST', '/auth/resend-verification', { body: { email } });
const login = (password = PASSWORD) => call('POST', '/auth/login', { body: { identifier: 'maria@gmail.com', password, role: 'instructor' } });
const setState = (fields) => ctx.models.User.updateOne({ email: 'maria@gmail.com' }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`emailVerification.${k}`, v])) });
const codeOf = () => mail.codeFor('maria@gmail.com');
const wrongOf = (code) => String((Number(code) + 1) % 1000000).padStart(6, '0');
const settings = (on) => ctx.models.SystemSetting.updateOne({ _id: 'system' }, { $set: { requireInstructorApproval: on } }, { upsert: true });
const past = () => new Date(Date.now() - 61 * 1000);
const mailsTo = () => mail.sent.filter((m) => m.to?.[0]?.email === 'maria@gmail.com');

describe('the code', () => {
  test('stored hashed, expires in 10 minutes, counts the tries down and locks after 5', async () => {
    await register();
    const state = (await saved()).emailVerification;
    assert.notEqual(state.codeHash, codeOf());
    assert.ok(Math.abs(new Date(state.expiresAt) - Date.now() - 10 * 60 * 1000) < 60 * 1000);
    assert.ok(mailsTo()[0].textContent.includes('expires in 10 minutes'));
    const wrong = wrongOf(codeOf());
    assert.equal((await verify(wrong)).body.message, 'That code is not correct. You have 4 tries left.');
    assert.equal((await verify(wrong)).body.message, 'That code is not correct. You have 3 tries left.');
    await verify(wrong);
    assert.equal((await verify(wrong)).body.message, 'That code is not correct. You have 1 try left.');
    const last = await verify(wrong);
    assert.equal(last.body.message, 'Too many wrong tries. Send a new code.');
    assert.equal((await verify(codeOf())).body.code, 'code_locked', 'the right code no longer works');
  });

  test('an unknown email counts down the same way', async () => {
    assert.equal((await verify('000000', 'nobody@gmail.com')).body.message, 'That code is not correct. You have 4 tries left.');
    for (let i = 0; i < 3; i += 1) await verify('000000', 'nobody@gmail.com');
    assert.equal((await verify('000000', 'nobody@gmail.com')).body.code, 'code_locked');
  });

  test('an expired code says so and sends nothing by itself', async () => {
    await register();
    await setState({ expiresAt: past() });
    const r = await verify(codeOf());
    assert.equal(r.body.message, 'This code has expired. Send a new code.');
    assert.equal(mailsTo().length, 1);
  });

  test('a new code waits 60 seconds, stops the old one, and at most 5 resends an hour', async () => {
    await register();
    const first = codeOf();
    assert.equal((await resend()).status, 429, 'too soon');
    for (let i = 0; i < 5; i += 1) {
      await setState({ lastSentAt: past() });
      assert.equal((await resend()).status, 200, `resend ${i + 1}`);
    }
    await setState({ lastSentAt: past() });
    assert.equal((await resend()).status, 429, 'the sixth resend');
    assert.equal(mailsTo().length, 6);
    if (codeOf() !== first) assert.equal((await verify(first)).status, 400);
  });
});

describe('after the code', () => {
  test('approval on: waits, the admin sees it, and gets a bell; only the right password says so', async () => {
    await settings(true);
    await register();
    const before = await ctx.call('GET', '/admin/instructors', { token: fx.tokens.admin });
    assert.ok(!before.body.some((p) => p.email === 'maria@gmail.com'), 'not in the queue before the code');
    const early = await login();
    assert.equal(early.body.message, 'Please verify your email first.');
    assert.equal((await login('wrong password 1')).body.message, 'Invalid email or password.');
    const id = (await saved())._id;
    assert.equal((await ctx.call('POST', `/admin/instructors/${id}/approve`, { token: fx.tokens.admin })).status, 409);

    const done = await verify(codeOf());
    assert.equal(done.body.message, 'Your email is verified. Waiting for the program head to approve your account. We will email you when it is done.');
    assert.equal((await login()).body.message, 'Your email is verified. Your account is waiting for approval.');
    assert.equal((await login('wrong password 1')).body.message, 'Invalid email or password.');
    const list = await ctx.call('GET', '/admin/instructors', { token: fx.tokens.admin });
    assert.ok(list.body.some((p) => p.email === 'maria@gmail.com' && p.status === 'pending'));
    const overview = await ctx.call('GET', '/admin/dashboard', { token: fx.tokens.admin });
    assert.equal(overview.body.kpis.pendingApprovals, 1);
    assert.equal(await ctx.models.Notification.countDocuments({ userId: fx.admin._id, link: '/admin/instructors' }), 1);

    mail.sent.length = 0;
    assert.equal((await ctx.call('POST', `/admin/instructors/${id}/approve`, { token: fx.tokens.admin })).status, 200);
    assert.equal(mailsTo().length, 1);
    assert.ok(mailsTo()[0].textContent.includes('Your AgriCore instructor account was approved. You can log in now.'));
    assert.ok(!JSON.stringify(mailsTo()[0]).includes(PASSWORD));
    assert.equal((await login()).status, 200);
    const actions = (await ctx.models.ActivityLog.find({ entityId: id }).lean()).map((a) => a.action);
    for (const action of ['register-instructor', 'verify-instructor', 'approve-instructor']) assert.ok(actions.includes(action), action);
    const log = JSON.stringify(await ctx.models.ActivityLog.find().lean());
    assert.ok(!log.includes(PASSWORD) && !/\b\d{6}\b/.test(log.replace(/"[0-9a-f]{24}"/g, '')), 'no secrets in the log');
  });

  test('reject sends the email and removes the request', async () => {
    await settings(true);
    await register();
    await verify(codeOf());
    mail.sent.length = 0;
    const id = (await saved())._id;
    assert.equal((await ctx.call('DELETE', `/admin/instructors/${id}`, { token: fx.tokens.admin })).status, 200);
    assert.ok(mailsTo()[0].textContent.includes('Your request was not approved. Please contact the program head.'));
    assert.equal(await accounts('maria@gmail.com'), 0);
  });

  test('approval off: active right after the code', async () => {
    await settings(false);
    await register();
    const r = await verify(codeOf());
    assert.ok(r.body.token);
    assert.equal(r.body.user.status, 'active');
  });
});

describe('the cleanup script', () => {
  test('plans, removes and restores only old unverified sign ups; a second run has nothing', async () => {
    const { applyRestore, applyUnverifiedCleanup, planRestore, planUnverifiedCleanup } = await import('../scripts/lib/unverifiedCleanupPlan.js');
    await register();
    assert.equal((await planUnverifiedCleanup()).users.length, 0, 'not old yet');
    const later = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    const plan = await planUnverifiedCleanup(later);
    assert.equal(plan.users.length, 1);
    const { EJSON } = (await import('mongoose')).default.mongo.BSON;
    const backup = EJSON.stringify(plan, { relaxed: false });
    assert.equal((await applyUnverifiedCleanup(plan)).users, 1);
    assert.equal((await planUnverifiedCleanup(later)).users.length, 0);
    await applyRestore(await planRestore(EJSON.parse(backup)));
    assert.equal(await accounts('maria@gmail.com'), 1);
    assert.equal((await planRestore(EJSON.parse(backup))).users.length, 0);
    assert.equal((await login()).body.message, 'Please verify your email first.', 'restored as it was');
  });
});
