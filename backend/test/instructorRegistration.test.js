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
