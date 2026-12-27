/**
 * Admin "Add instructor": only an admin, always the instructor role, invite
 * links that work once, temporary passwords shown once, and no secret ever in
 * the database as plain text, in a log or in the activity log.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { mockMail } from './mailMock.js';
import { hashInviteToken } from '../utils/instructorInvite.js';
import { PRESETS } from '../utils/permissions.js';

const GOOD = 'Sunflower2026x';
describe('admin: add instructor', () => {
  let ctx;
  let fx;
  let mail;
  let logs;
  const realLog = { log: console.log, error: console.error, warn: console.warn };
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).map((m) => m.deleteMany?.({})));
    fx = await seedFixture(ctx);
    mail = mockMail();
    logs = [];
    for (const key of Object.keys(realLog)) console[key] = (...args) => { logs.push(args.map(String).join(' ')); };
  });
  const done = () => { mail.restore(); Object.assign(console, realLog); };
  const create = (body, token = fx.tokens.admin) => ctx.call('POST', '/admin/instructors', { token: token || undefined, body });
  const tokenFromMail = (email) => {
    const mailItem = [...mail.sent].reverse().find((m) => m.to[0].email === email);
    return new URL(mailItem.textContent.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
  };

  test('only an admin can create; instructors, students and visitors cannot', async () => {
    const body = { fullName: 'Maria Santos', email: 'maria@school.test', preset: 'standard', sendInvite: true };
    assert.equal((await create(body, fx.tokens.teachA)).status, 403);
    assert.equal((await create(body, fx.tokens.ana)).status, 403);
    assert.equal((await create(body, null)).status, 401);
    assert.equal(await ctx.models.User.countDocuments({ email: 'maria@school.test' }), 0);
    done();
  });

  test('the new account is an approved instructor with the chosen preset, no sections, and must change the password', async () => {
    const r = await create({ fullName: 'Maria Dela Cruz', email: 'Maria@School.test', preset: 'readonly', sendInvite: true });
    assert.equal(r.status, 201);
    const user = await ctx.models.User.findOne({ email: 'maria@school.test' }).lean();
    assert.equal(user.role, 'instructor');
    assert.equal(user.status, 'active');
    assert.equal(user.firstName, 'Maria Dela');
    assert.equal(user.lastName, 'Cruz');
    assert.deepEqual(user.permissions, PRESETS.readonly.keys);
    assert.equal(r.body.account.preset, 'readonly');
    assert.equal(user.mustChangePassword, true);
    assert.deepEqual(user.assignedSectionIds, []);
    done();
  });

  test('the default preset is Standard instructor', async () => {
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    assert.equal(r.body.account.preset, 'standard');
    done();
  });

  test('the role is always instructor, even if the client sends another', async () => {
    for (const [n, role] of ['admin', 'student', 'ADMIN'].entries()) {
      const r = await create({ fullName: 'Sneaky Person', email: `s-${n}@school.test`, role, isAdmin: true, sendInvite: true });
      assert.equal(r.status, 201);
      assert.equal((await ctx.models.User.findOne({ email: `s-${n}@school.test` })).role, 'instructor');
    }
    done();
  });

  test('a normal register page still cannot make an admin', async () => {
    const r = await ctx.call('POST', '/auth/register', { body: { role: 'admin', firstName: 'A', lastName: 'B', email: 'sneaky@example.test', password: 'Sunflower2026!x', acceptedTerms: true } });
    assert.ok(r.status >= 400);
    assert.equal(await ctx.models.User.countDocuments({ email: 'sneaky@example.test', role: 'admin' }), 0);
    done();
  });

  test('input is checked: name, email, preset', async () => {
    assert.equal((await create({ fullName: 'Maria', email: 'a@school.test' })).status, 400);
    assert.equal((await create({ fullName: 'X', email: 'a@school.test' })).status, 400);
    assert.equal((await create({ fullName: 'M'.repeat(120) + ' Santos', email: 'a@school.test' })).status, 400);
    assert.equal((await create({ fullName: 'Maria Santos', email: 'not-an-email' })).status, 400);
    assert.equal((await create({ fullName: 'Maria Santos', email: '' })).status, 400);
    assert.equal((await create({ fullName: 'Maria Santos', email: 'a@school.test', preset: 'superuser' })).status, 400);
    done();
  });

  test('a duplicate email gets a clear, safe message that does not reveal the role', async () => {
    const asInstructor = await create({ fullName: 'Another One', email: fx.teachA.email });
    const asAdmin = await create({ fullName: 'Another One', email: fx.admin.email });
    for (const r of [asInstructor, asAdmin]) {
      assert.equal(r.status, 409);
      assert.equal(r.body.message ?? r.body.error, 'An account with this email already exists.');
      assert.doesNotMatch(JSON.stringify(r.body), /admin|instructor|student/i);
    }
    done();
  });

  test('an invite email has a single use link, stored only as a hash, expiring in 48 hours, and no password', async () => {
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    assert.equal(r.body.inviteSent, true);
    assert.equal(r.body.temporaryPassword, undefined);
    assert.equal(mail.countFor('maria@school.test'), 1);
    const token = tokenFromMail('maria@school.test');
    const stored = await ctx.models.User.findOne({ email: 'maria@school.test' }).select('+invite').lean();
    assert.equal(stored.invite.tokenHash, hashInviteToken(token));
    assert.ok(!JSON.stringify(stored).includes(token), 'the token itself is not stored');
    const hours = (stored.invite.expiresAt - Date.now()) / 3600000;
    assert.ok(hours > 47.9 && hours <= 48.01, `expires in ${hours}h`);
    assert.doesNotMatch(mail.sent[0].textContent, /temporary|your password is/i);
    // Not in any answer to the admin either.
    const list = await ctx.call('GET', '/admin/instructors', { token: fx.tokens.admin });
    assert.ok(!JSON.stringify(list.body).includes(token));
    assert.ok(!JSON.stringify(list.body).includes('tokenHash'));
    done();
  });

  test('the invite link sets a password once; the second use and a changed token fail; then login works with no forced change', async () => {
    await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    const token = tokenFromMail('maria@school.test');
    assert.equal((await ctx.call('POST', '/auth/login', { body: { identifier: 'maria@school.test', password: GOOD } })).status, 401, 'no password works before the invite is used');
    const weak = await ctx.call('POST', '/auth/invite/accept', { body: { token, newPassword: '123' } });
    assert.equal(weak.status, 400);
    const ok = await ctx.call('POST', '/auth/invite/accept', { body: { token, newPassword: GOOD } });
    assert.equal(ok.status, 200);
    const again = await ctx.call('POST', '/auth/invite/accept', { body: { token, newPassword: 'Another2026y' } });
    assert.equal(again.status, 400);
    const bad = await ctx.call('POST', '/auth/invite/accept', { body: { token: `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`, newPassword: GOOD } });
    assert.equal(bad.status, 400);
    const login = await ctx.call('POST', '/auth/login', { body: { identifier: 'maria@school.test', password: GOOD } });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'instructor');
    assert.notEqual(login.body.user.mustChangePassword, true);
    const user = await ctx.models.User.findOne({ email: 'maria@school.test' }).select('+invite').lean();
    assert.equal(user.invite, undefined);
    done();
  });

  test('an expired invite does not work', async () => {
    await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    const token = tokenFromMail('maria@school.test');
    await ctx.models.User.updateOne({ email: 'maria@school.test' }, { $set: { 'invite.expiresAt': new Date(Date.now() - 1000) } });
    assert.equal((await ctx.call('POST', '/auth/invite/accept', { body: { token, newPassword: GOOD } })).status, 400);
    done();
  });

  test('without an invite, a temporary password is returned once, stored only as a hash, never logged, and must be changed at first login', async () => {
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: false });
    const temp = r.body.temporaryPassword;
    assert.equal(typeof temp, 'string');
    assert.ok(temp.length >= 12);
    assert.equal(mail.sent.length, 0);
    const user = await ctx.models.User.findOne({ email: 'maria@school.test' }).lean();
    assert.ok(!JSON.stringify(user).includes(temp), 'not stored in plain text');
    assert.match(user.passwordHash, /^\$2[aby]\$/);
    for (const call of [ctx.call('GET', '/admin/instructors', { token: fx.tokens.admin }), ctx.call('GET', '/admin/activity', { token: fx.tokens.admin })]) {
      assert.ok(!JSON.stringify((await call).body).includes(temp), 'never in a later answer');
    }
    assert.ok(!logs.join('\n').includes(temp), 'never logged');
    const login = await ctx.call('POST', '/auth/login', { body: { identifier: 'maria@school.test', password: temp } });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.mustChangePassword, true);
    // Blocked everywhere but change-password until a new password is set.
    const blocked = await ctx.call('GET', '/admin/instructors', { token: login.body.token });
    assert.equal(blocked.status, 403);
    const change = await ctx.call('PATCH', '/auth/change-password', { token: login.body.token, body: { currentPassword: temp, newPassword: GOOD } });
    assert.equal(change.status, 200);
    const next = await ctx.call('POST', '/auth/login', { body: { identifier: 'maria@school.test', password: GOOD } });
    assert.notEqual(next.body.user.mustChangePassword, true);
    done();
  });

  test('when the email cannot be sent, a temporary password is returned once instead', async () => {
    mail.restore();
    delete process.env.BREVO_API_KEY;
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    assert.equal(r.status, 201);
    assert.equal(r.body.inviteSent, false);
    assert.equal(r.body.inviteFailed, true);
    assert.equal(typeof r.body.temporaryPassword, 'string');
    const user = await ctx.models.User.findOne({ email: 'maria@school.test' }).select('+invite').lean();
    assert.equal(user.invite, undefined, 'no dead invite is left behind');
    done();
  });

  test('the activity log says what happened and holds no secret', async () => {
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    const token = tokenFromMail('maria@school.test');
    await ctx.call('POST', `/admin/instructors/${r.body.account._id}/resend-invite`, { token: fx.tokens.admin });
    const second = tokenFromMail('maria@school.test');
    const log = await ctx.models.ActivityLog.find().lean();
    const summaries = log.map((l) => l.summary);
    assert.ok(summaries.includes('Admin created instructor account for maria@school.test.'));
    assert.ok(summaries.includes('Admin resent invite for maria@school.test.'));
    const text = JSON.stringify(log);
    assert.ok(!text.includes(token) && !text.includes(second) && !/hash|password/i.test(text.replace(/instructor account/g, '')));
    assert.ok(!logs.join('\n').includes(token) && !logs.join('\n').includes(second));
    done();
  });

  test('resend makes a new link and the old one stops working', async () => {
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: true });
    const first = tokenFromMail('maria@school.test');
    const resend = await ctx.call('POST', `/admin/instructors/${r.body.account._id}/resend-invite`, { token: fx.tokens.admin });
    assert.equal(resend.status, 200);
    const second = tokenFromMail('maria@school.test');
    assert.notEqual(first, second);
    assert.equal((await ctx.call('POST', '/auth/invite/accept', { body: { token: first, newPassword: GOOD } })).status, 400);
    assert.equal((await ctx.call('POST', '/auth/invite/accept', { body: { token: second, newPassword: GOOD } })).status, 200);
    // Once the password is set there is nothing left to resend, and only admins may ask.
    assert.equal((await ctx.call('POST', `/admin/instructors/${r.body.account._id}/resend-invite`, { token: fx.tokens.admin })).status, 409);
    assert.equal((await ctx.call('POST', `/admin/instructors/${fx.teachA._id}/resend-invite`, { token: fx.tokens.teachA })).status, 403);
    done();
  });

  test('resend replaces a temporary password: the old one stops working', async () => {
    const r = await create({ fullName: 'Maria Santos', email: 'maria@school.test', sendInvite: false });
    const temp = r.body.temporaryPassword;
    assert.equal((await ctx.call('POST', `/admin/instructors/${r.body.account._id}/resend-invite`, { token: fx.tokens.admin })).status, 200);
    assert.equal((await ctx.call('POST', '/auth/login', { body: { identifier: 'maria@school.test', password: temp } })).status, 401);
    done();
  });

  test('an instructor who already uses the app cannot be re-invited', async () => {
    assert.equal((await ctx.call('POST', `/admin/instructors/${fx.teachA._id}/resend-invite`, { token: fx.tokens.admin })).status, 409);
    done();
  });

  test('the endpoint is rate limited', async () => {
    let last;
    for (let i = 0; i < 22; i += 1) last = await create({ fullName: 'Rate Limit', email: `rl${i}@school.test`, sendInvite: true });
    assert.equal(last.status, 429);
    done();
  });
});
