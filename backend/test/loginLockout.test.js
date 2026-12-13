/**
 * The login lockout (utils/loginGuard.js): failed tries counted independently
 * per account and network address, a successful sign-in clearing account counts,
 * the 429 with the real minutes and
 * Retry-After, the much higher ceiling per address, the same answer for
 * unknown emails, the settings from the environment, the memory cap, and the
 * DEMO_SKIP_LOGIN_LIMIT testing flag (off by default, seed accounts only).
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { LOGIN_LIMITS, createLoginGuard, demoSkipEnabled, loginGuard, loginLimitsFrom, tooManyAttemptsMessage } from '../utils/loginGuard.js';

describe('login lockout rules', () => {
  test('defaults: 10 per account and address, 100 per address, 15 minutes; the environment can change them', () => {
    assert.deepEqual({ ...loginLimitsFrom({}) }, { perAccount: 10, perAddress: 100, windowMs: 15 * 60000, pauseMs: 5 * 60000 });
    const set = loginLimitsFrom({ LOGIN_MAX_FAILED: '6', LOGIN_WINDOW_MINUTES: '30', LOGIN_IP_MAX_FAILED: '200' });
    assert.deepEqual([set.perAccount, set.windowMs, set.perAddress], [6, 30 * 60000, 200]);
    assert.equal(loginLimitsFrom({ LOGIN_MAX_FAILED: 'abc', LOGIN_IP_MAX_FAILED: '-3' }).perAccount, 10, 'a bad value falls back to the safe default');
    assert.equal(LOGIN_LIMITS.perAccount, 10);
  });

  test('the message shows the real minutes left', () => {
    assert.equal(tooManyAttemptsMessage(300), 'Too many attempts. Please try again in 5 minutes.');
    assert.equal(tooManyAttemptsMessage(61), 'Too many attempts. Please try again in 2 minutes.');
    assert.equal(tooManyAttemptsMessage(20), 'Too many attempts. Please try again in 1 minute.');
  });

  test('the demo flag is off unless set to exactly true', () => {
    assert.equal(demoSkipEnabled({}), false);
    assert.equal(demoSkipEnabled({ DEMO_SKIP_LOGIN_LIMIT: 'false' }), false);
    assert.equal(demoSkipEnabled({ DEMO_SKIP_LOGIN_LIMIT: '1' }), false);
    assert.equal(demoSkipEnabled({ DEMO_SKIP_LOGIN_LIMIT: 'true' }), true);
  });

  test('memory stays small: old entries are forgotten and the count is capped', () => {
    const guard = createLoginGuard(loginLimitsFrom({}));
    let t = 0;
    guard.now = () => t;
    for (let i = 0; i < 50; i += 1) guard.failed(`user${i}@x.test`, '10.0.0.1');
    assert.equal(guard.size(), 101);
    t = 16 * 60000;
    guard.sweep();
    assert.equal(guard.size(), 0, 'nothing older than the window is kept');
    for (let i = 0; i < 30; i += 1) guard.failed(`u${i}@x.test`, `10.0.1.${i}`);
    guard.sweep(10);
    assert.ok(guard.size() <= 10);
  });

  test('email counts span addresses and IP counts span emails', () => {
    const guard = createLoginGuard({ perAccount: 3, perAddress: 4, windowMs: 60000, pauseMs: 30000 });
    guard.failed('teacher@example.test', '10.0.0.1');
    guard.failed('TEACHER@example.test', '10.0.0.2');
    guard.failed('teacher@example.test', '10.0.0.3');
    assert.ok(guard.blockedFor('teacher@example.test', '10.0.0.4') > 0, 'normalized account counter spans addresses');
    assert.equal(guard.blockedFor('another@example.test', '10.0.0.4'), 0, 'the account threshold is independent');

    const ipGuard = createLoginGuard({ perAccount: 10, perAddress: 3, windowMs: 60000, pauseMs: 30000 });
    ipGuard.failed('one@example.test', '10.0.0.9');
    ipGuard.failed('two@example.test', '10.0.0.9');
    ipGuard.failed('three@example.test', '10.0.0.9');
    assert.ok(ipGuard.blockedFor('four@example.test', '10.0.0.9') > 0, 'different emails share the IP counter');
    assert.equal(ipGuard.blockedFor('four@example.test', '10.0.0.10'), 0, 'another IP has a separate counter');
  });
});

describe('login lockout on the server', () => {
  let ctx;
  let fx;
  before(async () => {
    ctx = await startTestServer();
  });
  after(async () => {
    await ctx?.stop();
  });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    loginGuard.reset();
    loginGuard.now = () => Date.now();
    await ctx.models.User.updateMany({}, { $set: { passwordHash: await bcrypt.hash('Sunflower2026', 4), status: 'active' } });
  });
  afterEach(() => {
    delete process.env.DEMO_SKIP_LOGIN_LIMIT;
  });
  const from = (ip) => ({ 'X-Forwarded-For': ip });
  const login = (identifier, password, ip = '10.0.0.1') => ctx.call('POST', '/auth/login', { body: { identifier, password }, headers: from(ip) });
  const fail = async (identifier, n, ip) => {
    for (let i = 0; i < n; i += 1) assert.equal((await login(identifier, `wrong ${i}`, ip)).status, 401);
  };

  test('10 failed tries lock that account on that address with a 429, the minutes left and Retry-After', async () => {
    await fail(fx.ana.email, 10);
    const r = await login(fx.ana.email, 'Sunflower2026');
    assert.equal(r.status, 429);
    assert.equal(r.body.message, 'Too many attempts. Please try again in 5 minutes.');
    assert.equal(r.body.code, 'too_many_attempts');
    const retry = Number(r.headers.get('retry-after'));
    assert.ok(retry > 240 && retry <= 300, `Retry-After ${retry}`);
    loginGuard.now = () => Date.now() + 3 * 60000 + 30000;
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).body.message, 'Too many attempts. Please try again in 2 minutes.');
    loginGuard.now = () => Date.now() + 5 * 60000 + 1000;
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200, 'then it works again');
  });

  test('account lock spans IP addresses while another account on that IP remains available', async () => {
    await fail(fx.ana.email, 10);
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 429);
    assert.equal((await login(fx.ben.email, 'Sunflower2026')).status, 200, 'a classmate on the same address signs in');
    assert.equal((await login(fx.ana.email, 'Sunflower2026', '10.0.0.2')).status, 429, 'the same account remains locked from another address');
  });

  test('a successful sign-in clears the count', async () => {
    await fail(fx.ana.email, 9);
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200);
    await fail(fx.ana.email, 9);
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200, 'still not locked: the count started again');
  });

  test('a much higher ceiling per address stops mass guessing', async () => {
    for (let i = 0; i < 100; i += 1) await login(`guess${i % 20}@example.test`, 'nope 1234', '10.9.9.9');
    const r = await login(fx.ana.email, 'Sunflower2026', '10.9.9.9');
    assert.equal(r.status, 429, 'every account is paused from that address');
    assert.match(r.body.message, /^Too many attempts\. Please try again in \d+ minutes?\.$/);
    assert.equal((await login(fx.ana.email, 'Sunflower2026', '10.0.0.3')).status, 200, 'other addresses are fine');
  });

  test('an unknown email gets exactly the same answers as a real one', async () => {
    const real = await login(fx.ana.email, 'wrong 1');
    const unknown = await login('nobody@example.test', 'wrong 1');
    assert.deepEqual([unknown.status, unknown.body], [real.status, real.body]);
    await fail(fx.ana.email, 9);
    await fail('nobody@example.test', 9);
    const a = await login(fx.ana.email, 'wrong');
    const b = await login('nobody@example.test', 'wrong');
    assert.deepEqual([b.status, b.body], [a.status, a.body]);
    assert.equal(a.status, 429);
  });

  test('DEMO_SKIP_LOGIN_LIMIT=true lets only seed accounts skip the lockout; it is off by default', async () => {
    await ctx.models.User.updateOne({ _id: fx.ana._id }, { $set: { isSeedData: true } });
    await fail(fx.ana.email, 10);
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 429, 'off by default: a seed account is locked like any other');

    loginGuard.reset();
    process.env.DEMO_SKIP_LOGIN_LIMIT = 'true';
    await fail(fx.ana.email, 15);
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200, 'a seed account is never locked with the flag on');
    await fail(fx.ben.email, 10);
    assert.equal((await login(fx.ben.email, 'Sunflower2026')).status, 429, 'a real account is still locked');
    await fail('nobody@example.test', 10);
    assert.equal((await login('nobody@example.test', 'x')).status, 429, 'unknown emails are still locked');
  });
});
