/**
 * "Approve students automatically" on a section: the right section password
 * makes an active, enrolled student with a welcome notice and email; a wrong
 * password makes nothing; the switch off keeps the account request; only the
 * section's instructor or an instructor with course access may change it.
 * In-memory MongoDB only (helpers.js); emails go to a fake transport.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { TEST_SECTION_PASSWORD, seedFixture, startTestServer } from './helpers.js';
import { SECTION_JOIN_LIMITS, sectionJoinGuard } from '../utils/sectionPassword.js';
import { approvalEmailSettings, approvalEmailsIdle } from '../utils/approvalEmail.js';
import { applyAutoApprove, planAutoApprove, restoreAutoApprove } from '../scripts/set-auto-approve.js';

let ctx;
let fx;
let sent;
let logs;
let failMail;
const original = { ...approvalEmailSettings };

before(async () => { ctx = await startTestServer(); });
after(async () => {
  Object.assign(approvalEmailSettings, original);
  await ctx?.stop();
});
beforeEach(async () => {
  await approvalEmailsIdle();
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  sectionJoinGuard.reset();
  sectionJoinGuard.now = () => Date.now();
  sent = [];
  logs = [];
  failMail = false;
  Object.assign(approvalEmailSettings, {
    transport: async (mail) => {
      if (failMail) throw Object.assign(new Error('provider down'), { status: 503 });
      sent.push(mail);
      return { messageId: 'fake' };
    },
    isConfigured: () => true,
    retryDelayMs: 5,
    gapMs: 5,
    log: (line) => logs.push(line),
  });
});

let n = 0;
const student = (extra = {}) => {
  n += 1;
  return {
    role: 'student',
    firstName: 'Rosa',
    lastName: `Cruz${n}`,
    email: `rosa.cruz${n}@dorsu.edu.ph`,
    password: 'my rice field 2026',
    schoolId: `2026-${String(3000 + n)}`,
    sectionId: String(fx.sectionA._id),
    sectionPassword: TEST_SECTION_PASSWORD,
    acceptedTerms: true,
    ...extra,
  };
};
const register = (body) => ctx.call('POST', '/auth/register', { body });
const turn = (value, token = fx.tokens.teachA, id = fx.sectionA._id) => ctx.call('PUT', `/sections/${id}/auto-approve`, { token, body: { autoApproveStudents: value } });

describe('approve students automatically', () => {
  test('switch on: the right password gives an active, enrolled student, a welcome notice and email, no request', async () => {
    assert.equal((await turn(true)).status, 200);
    const body = student();
    const res = await register(body);
    assert.equal(res.status, 201);
    assert.equal(res.body.accountReady, true);
    assert.equal(res.body.requiresApproval, false);
    assert.equal(res.body.token, null, 'logging in stays separate');
    const user = await ctx.models.User.findOne({ email: body.email }).lean();
    assert.equal(user.status, 'active');
    assert.equal(String(user.sectionId), String(fx.sectionA._id));
    assert.ok(user.enrolledAt && user.autoApprovedAt);
    const notes = await ctx.models.Notification.find().lean();
    assert.deepEqual(notes.map((x) => [String(x.userId), x.title]), [[String(user._id), 'Your account is ready']], 'no request notice for instructors');
    await approvalEmailsIdle();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].subject, 'Your AgriCore account is ready');
    assert.match(sent[0].text, /Your account is ready, you can log in now/);
    assert.doesNotMatch(sent[0].text + sent[0].html, new RegExp(TEST_SECTION_PASSWORD));
    // The pending list stays empty; the roster shows how they joined.
    const requests = await ctx.call('GET', '/account-requests', { token: fx.tokens.teachA });
    assert.equal(requests.body.requests.length, 0);
    assert.equal(requests.body.sections.find((s) => String(s._id) === String(fx.sectionA._id)).autoApproveStudents, true);
    const roster = await ctx.call('GET', `/users?role=student`, { token: fx.tokens.teachA });
    const row = (roster.body.users ?? roster.body).find((u) => u.email === body.email);
    assert.ok(row?.autoApprovedAt, 'the roster has the label field');
    // They can log in at once.
    const login = await ctx.call('POST', '/auth/login', { body: { identifier: body.email, password: body.password, role: 'student' } });
    assert.equal(login.status, 200);
  });

  test('switch on: a wrong password creates nothing, and the wrong try limit still applies', async () => {
    await turn(true);
    const users = await ctx.models.User.countDocuments();
    assert.equal((await register(student({ sectionPassword: 'not the one 1' }))).status, 400);
    assert.equal(await ctx.models.User.countDocuments(), users);
    for (let i = 1; i < SECTION_JOIN_LIMITS.perSection; i += 1) await register(student({ sectionPassword: `wrong-${i}-x` }));
    assert.equal((await register(student())).status, 429);
    assert.equal(await ctx.models.User.countDocuments(), users);
  });

  test('switch off: the account request flow is unchanged', async () => {
    const body = student();
    const res = await register(body);
    assert.equal(res.status, 201);
    assert.equal(res.body.requiresApproval, true);
    assert.equal(res.body.accountReady, undefined);
    const user = await ctx.models.User.findOne({ email: body.email }).lean();
    assert.equal(user.status, 'pending');
    assert.equal(user.autoApprovedAt, null);
    assert.equal(await ctx.models.Notification.countDocuments({ title: 'New account request' }) > 0, true);
    await approvalEmailsIdle();
    assert.equal(sent.length, 0);
  });

  test('a section of an older batch never approves automatically', async () => {
    const [old, current] = await ctx.models.Term.create([{ name: 'A.Y. 2025-2026', isCurrent: false, startedAt: new Date('2025-08-01') }, { name: 'A.Y. 2026-2027', isCurrent: true, startedAt: new Date('2026-08-01') }]);
    assert.ok(current);
    await ctx.models.Section.updateOne({ _id: fx.sectionA._id }, { $set: { termId: old._id, autoApproveStudents: true } });
    const body = student();
    assert.equal((await register(body)).body.requiresApproval, true);
    assert.equal((await ctx.models.User.findOne({ email: body.email }).lean()).status, 'pending');
  });

  test('an email failure never breaks the registration', async () => {
    await turn(true);
    failMail = true;
    const body = student();
    const res = await register(body);
    assert.equal(res.status, 201);
    assert.equal(res.body.accountReady, true);
    await approvalEmailsIdle();
    assert.equal((await ctx.models.User.findOne({ email: body.email }).lean()).status, 'active');
    assert.ok(logs.some((line) => /failed/.test(line)));
  });

  test('who may change the switch, and the activity log', async () => {
    const teachB = await ctx.models.User.create({ role: 'instructor', firstName: 'TeachB', lastName: 'Tester', email: 'teachb@example.test', passwordHash: 'x', assignedSectionIds: [fx.sectionB._id] });
    await ctx.models.Section.updateOne({ _id: fx.sectionB._id }, { instructorId: teachB._id });
    const tokenB = ctx.issueToken(teachB);
    // Not the owner and no course access: 404, nothing changes.
    assert.equal((await turn(true, tokenB)).status, 404);
    assert.equal((await ctx.models.Section.findById(fx.sectionA._id).lean()).autoApproveStudents, false);
    // A student: refused.
    assert.equal((await turn(true, fx.tokens.ana)).status, 403);
    // The owner of section B may change it.
    assert.equal((await turn(true, tokenB, fx.sectionB._id)).status, 200);
    // teachA has course access: may change section B too.
    assert.equal((await turn(false, fx.tokens.teachA, fx.sectionB._id)).status, 200);
    assert.equal((await turn('yes')).status, 400);
    const section = await ctx.models.Section.findById(fx.sectionB._id).lean();
    assert.equal(section.autoApproveStudents, false);
    assert.equal(String(section.autoApproveUpdatedBy), String(fx.teachA._id));
    const log = await ctx.models.ActivityLog.find({ entityType: 'section' }).sort({ at: 1 }).lean();
    assert.deepEqual(log.map((x) => x.action), ['auto-approve-on', 'auto-approve-off']);
    assert.doesNotMatch(JSON.stringify(log), /password/i);
    // The section card shows the state.
    const mine = await ctx.call('GET', '/sections/mine', { token: tokenB });
    assert.equal(mine.body[0].autoApproveStudents, false);
  });

  test('the set-auto-approve script: turns sections on, leaves pending students alone, second run has nothing, restore puts it back', async () => {
    const waiting = await ctx.models.User.create({ role: 'student', firstName: 'Old', lastName: 'Request', email: 'old.request@dorsu.edu.ph', passwordHash: 'x', schoolId: '2026-0999', sectionId: fx.sectionA._id, status: 'pending' });
    const only = await planAutoApprove({ names: ['test a', 'Nope'] });
    assert.deepEqual(only.changes.map((x) => x.sectionName), ['Test A']);
    assert.deepEqual(only.missing, ['Nope']);
    const plan = await planAutoApprove();
    assert.deepEqual(plan.changes.map((x) => x.sectionName), ['Test A', 'Test B']);
    const backup = await applyAutoApprove(plan);
    assert.equal(await ctx.models.Section.countDocuments({ autoApproveStudents: true }), 2);
    assert.equal((await ctx.models.User.findById(waiting._id).lean()).status, 'pending', 'older requests stay pending');
    assert.equal((await planAutoApprove()).changes.length, 0, 'second run: nothing to change');
    assert.equal(await restoreAutoApprove(backup), 2);
    assert.equal(await ctx.models.Section.countDocuments({ autoApproveStudents: true }), 0);
  });
});
