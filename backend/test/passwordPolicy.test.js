/**
 * The password policy (utils/passwordPolicy.js, the same file on the
 * frontend): the rules themselves, the same rules on every route that sets a
 * password (registration, password reset, change password, the instructor's
 * Add Student), existing accounts still signing in, and the light limit on
 * failed sign-ins (429, then back to normal).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { PASSWORD_MESSAGES, validatePassword } from '../utils/passwordPolicy.js';
import * as browserPolicy from '../../frontend/src/utils/passwordPolicy.js';
import { LOGIN_LIMITS, loginGuard } from '../utils/loginGuard.js';
import { temporaryPassword } from '../utils/passwordCheck.js';
import { issueResetToken } from '../middleware/auth.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const PERSON = { firstName: 'Juan', lastName: 'Dela Cruz', email: 'juan.delacruz@dorsu.edu.ph', schoolId: '2023-0795' };
const codes = (password, ctx = PERSON) => validatePassword(password, ctx).problems.map((p) => p.code);

describe('the password rules', () => {
  test('the browser and the server use identical copies of the rules and the weak list', () => {
    assert.equal(read('../utils/passwordPolicy.js'), read('../../frontend/src/utils/passwordPolicy.js'));
    assert.equal(read('../utils/weakPasswords.js'), read('../../frontend/src/utils/weakPasswords.js'));
  });

  test('obviously weak passwords are refused, with plain reasons', () => {
    assert.ok(codes('jjjjjjjj').includes('repeated'), 'one repeated character');
    assert.ok(codes('12345678').includes('sequence'), 'a simple sequence');
    assert.ok(codes('abcdefgh').includes('sequence'));
    assert.ok(codes('qwertyui').includes('sequence'));
    assert.ok(codes('abcd1234').includes('sequence'), 'two simple runs');
    assert.deepEqual(codes('password1'), ['common']);
    assert.deepEqual(codes('PassWord1'), ['common'], 'compared case-insensitively');
    assert.ok(codes('Qwerty 123').length > 0 && codes('pass word 1').includes('common'), 'spaces ignored');
    for (const p of ['iloveyou1', 'admin123', 'welcome1', 'agricore123']) assert.deepEqual(codes(p), ['common'], p);
    assert.ok(codes('agricore').includes('common') && codes('Dorsu').includes('common'), 'the app and school names on their own');
    assert.deepEqual(codes('abc12'), ['short']);
    assert.deepEqual(codes('sunflowers'), ['number']);
    assert.deepEqual(codes('20261234'), ['letter']);
    assert.equal(PASSWORD_MESSAGES.short, 'Use at least 8 characters.');
    assert.equal(PASSWORD_MESSAGES.number, 'Add at least one number.');
    assert.equal(PASSWORD_MESSAGES.common, 'That password is too common. Try another one.');
  });

  test('a password with the person\'s name, email name or school ID is refused', () => {
    for (const p of ['Juan2026x', 'delacruz99', 'DelaCruz 2026', 'juandelacruz1', '20230795ab', 'my 2023-0795 pass']) assert.ok(codes(p).includes('personal'), p);
    assert.deepEqual(codes('Juan2026x', {}), [], 'without the person, the same password is fine');
  });

  test('normal passwords and passphrases are accepted, with no uppercase or symbol needed', () => {
    for (const p of ['Sunflower2026', 'sunflower2026', 'correct horse battery staple 7', 'my rice field 2026', 'banana2026']) {
      const r = validatePassword(p, PERSON);
      assert.ok(r.ok, `${p}: ${r.problems.map((x) => x.code)}`);
    }
    assert.equal(validatePassword('banana2026').strength, 'okay');
    assert.equal(validatePassword('correct horse battery staple 7').strength, 'strong');
    assert.equal(validatePassword('jjjjjjjj').strength, 'weak');
  });

  test('up to 64 characters, never more than bcrypt can use (no silent cut)', () => {
    assert.ok(validatePassword(`my long field note ${'x'.repeat(40)} 2026`.slice(0, 64)).ok, '64 characters');
    assert.deepEqual(codes(`${'a'.repeat(60)}12345`, {}), ['long']);
    // 40 two-byte letters and a number: 41 characters but 81 bytes.
    assert.deepEqual(codes(`${'ñ'.repeat(40)}7`, {}), ['bytes']);
  });

  test('the checklist matches the problems', () => {
    const r = validatePassword('jjjjjjjj', PERSON);
    assert.deepEqual(r.checks, { length: true, letter: true, number: false, notCommon: false, notPersonal: true });
  });

  test('the browser gives exactly the same answers', () => {
    const samples = ['', 'a', 'jjjjjjjj', '12345678', 'password1', 'Sunflower2026', 'Juan2026x', 'correct horse battery staple 7', `${'ñ'.repeat(40)}7`, 'qwerty 123', 'zyx98765', 'Tomato-4821-River'];
    for (let i = 0; i < 300; i += 1) samples.push(Math.random().toString(36).slice(2, 2 + (i % 14)) + (i % 3 ? String(i) : ''));
    for (const p of samples) assert.deepEqual(browserPolicy.validatePassword(p, PERSON), validatePassword(p, PERSON), p);
  });

  test('a server-made temporary password always meets the rules', () => {
    for (let i = 0; i < 200; i += 1) assert.ok(validatePassword(temporaryPassword(PERSON), PERSON).ok);
  });
});

let ctx;
let fx;
describe('the rules on every route that sets a password', () => {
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
  });
  const login = (identifier, password) => ctx.call('POST', '/auth/login', { body: { identifier, password } });
  const setPassword = async (user, password) => ctx.models.User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(password, 4), status: 'active' } });
  const noEcho = (res, password) => assert.ok(!JSON.stringify(res.body).includes(password), 'the password is never sent back');

  test('registration: weak refused with every problem listed; a good one accepted', async () => {
    const body = (password, n) => ({ firstName: 'Maria', lastName: 'Santos', email: `maria${n}@example.test`, password, schoolId: `2024-77${n}0`, sectionId: fx.sectionA._id, acceptedTerms: true });
    for (const [i, weak] of ['jjjjjjjj', '12345678', 'password1', 'short1', 'nonumbers', 'Maria2026x', 'santos20247710'].entries()) {
      const r = await ctx.call('POST', '/auth/register', { body: body(weak, 1) });
      assert.equal(r.status, 400, weak);
      assert.equal(r.body.code, 'weak_password', weak);
      assert.ok(Array.isArray(r.body.problems) && r.body.problems.length >= 1, weak);
      noEcho(r, weak);
      if (i === 0) assert.deepEqual(r.body.problems, [PASSWORD_MESSAGES.number, PASSWORD_MESSAGES.repeated], 'all problems at once');
    }
    const ok = await ctx.call('POST', '/auth/register', { body: body('my rice field 2026', 2) });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    noEcho(ok, 'my rice field 2026');
    assert.equal(await ctx.models.User.countDocuments({ email: /^maria/ }), 1, 'only the good one was created');
  });

  test('change password: the same rules; then the new one signs in', async () => {
    await setPassword(fx.ana, 'old pass 2020');
    const change = (newPassword) => ctx.call('PATCH', '/auth/change-password', { token: fx.tokens.ana, body: { currentPassword: 'old pass 2020', newPassword } });
    for (const weak of ['jjjjjjjj', 'password1', 'Ana12345x', 'short1']) assert.equal((await change(weak)).status, 400, weak);
    const r = await change('Sunflower2026');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200);
  });

  test('password reset: the same rules when the new password is saved', async () => {
    const expires = new Date(Date.now() + 10 * 60000);
    await ctx.models.User.updateOne({ _id: fx.ben._id }, { $set: { status: 'active', passwordReset: { verifiedAt: new Date(), expiresAt: expires, attemptCount: 0, requestCount: 1, windowStartedAt: new Date() } } });
    const resetToken = issueResetToken(fx.ben, 600);
    const reset = (newPassword) => ctx.call('POST', '/auth/reset-password', { body: { resetToken, newPassword } });
    for (const weak of ['jjjjjjjj', '12345678', 'password1', 'Ben12345x', 'xy1']) {
      const r = await reset(weak);
      assert.equal(r.status, 400, weak);
      noEcho(r, weak);
    }
    assert.equal((await reset('correct horse battery staple 7')).status, 200);
    assert.equal((await login(fx.ben.email, 'correct horse battery staple 7')).status, 200);
  });

  test('instructor Add Student: a typed password follows the rules; none given means a random one, shown once', async () => {
    const add = (n, extra) => ctx.call('POST', '/users', { token: fx.tokens.teachA, body: { firstName: 'Lito', lastName: 'Reyes', email: `lito${n}@example.test`, schoolId: `2024-55${n}0`, sectionId: fx.sectionA._id, ...extra } });
    for (const weak of ['jjjjjjjj', 'password1', 'agricore123', 'Lito2026x']) assert.equal((await add(1, { password: weak })).status, 400, weak);
    const typed = await add(2, { password: 'Harvest 2026' });
    assert.equal(typed.status, 201, JSON.stringify(typed.body));
    assert.equal(typed.body.temporaryPassword, undefined, 'a typed password is not sent back');
    assert.equal((await login('lito2@example.test', 'Harvest 2026')).status, 200);
    const made = await add(3, {});
    assert.equal(made.status, 201);
    assert.ok(validatePassword(made.body.temporaryPassword).ok, 'the server-made password meets the rules');
    assert.equal((await login('lito3@example.test', made.body.temporaryPassword)).status, 200);
    assert.notEqual((await login('lito3@example.test', 'agricore123')).status, 200, 'no shared default any more');
  });

  test('existing accounts keep signing in, even with a weak password; the settings tip flag follows', async () => {
    await setPassword(fx.cara, 'jjjjjjjj');
    const r = await login(fx.cara.email, 'jjjjjjjj');
    assert.equal(r.status, 200, 'an old weak password still works');
    assert.equal(r.body.user.passwordIsWeak, true, 'only a flag for a friendly tip');
    assert.equal(r.body.user.passwordHash, undefined);
    const token = r.body.token;
    assert.equal((await ctx.call('PATCH', '/auth/change-password', { token, body: { currentPassword: 'jjjjjjjj', newPassword: 'Sunflower2026' } })).status, 200);
    const again = await login(fx.cara.email, 'Sunflower2026');
    assert.equal(again.body.user.passwordIsWeak, false);
  });

  test('failed sign-ins: 10 for one account give a 429 for a few minutes, then all is normal again', async () => {
    await setPassword(fx.ana, 'Sunflower2026');
    for (let i = 0; i < LOGIN_LIMITS.perAccount; i += 1) {
      const r = await login(fx.ana.email, `wrong guess ${i}`);
      assert.equal(r.status, 401);
      assert.equal(r.body.message, 'Incorrect email/school ID or password.', 'the generic message');
    }
    const blocked = await login(fx.ana.email, 'Sunflower2026');
    assert.equal(blocked.status, 429, 'paused, even with the right password');
    assert.equal(blocked.body.message, 'Too many attempts. Try again in a few minutes.');
    // An unknown account is counted the same way (no hint about which accounts exist).
    for (let i = 0; i < LOGIN_LIMITS.perAccount; i += 1) await login('nobody@example.test', 'whatever 1');
    assert.equal((await login('nobody@example.test', 'whatever 1')).status, 429);
    await setPassword(fx.ben, 'Mango river 7');
    assert.equal((await login(fx.ben.email, 'Mango river 7')).status, 200, 'other accounts are not affected');
    const start = Date.now();
    loginGuard.now = () => start + LOGIN_LIMITS.pauseMs + 1000;
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200, 'after a few minutes it works again');
  });

  test('a whole computer lab behind one address is not blocked by a few typos', async () => {
    await setPassword(fx.ana, 'Sunflower2026');
    // 30 typos spread over many classmates (3 each): below every limit.
    for (let i = 0; i < 30; i += 1) await login(`classmate${i % 10}@example.test`, 'typo 123');
    assert.equal((await login(fx.ana.email, 'Sunflower2026')).status, 200);
  });
});
