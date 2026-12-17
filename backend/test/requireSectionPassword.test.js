/**
 * "Require a section password" on a section: off means students join without
 * the password (one sent is ignored); on means the check and its limits work
 * as before, and the old password still works after turning it on again.
 * Only the section's instructor or one with course access may change it.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { TEST_SECTION_PASSWORD, seedFixture, startTestServer } from './helpers.js';
import { SECTION_JOIN_LIMITS, sectionJoinGuard } from '../utils/sectionPassword.js';
import { approvalEmailSettings, approvalEmailsIdle } from '../utils/approvalEmail.js';
import { applyRequirePassword, planRequirePassword, restoreRequirePassword } from '../scripts/set-require-password.js';

let ctx;
let fx;
const original = { ...approvalEmailSettings };
before(async () => { ctx = await startTestServer(); });
after(async () => { Object.assign(approvalEmailSettings, original); await ctx?.stop(); });
beforeEach(async () => {
  await approvalEmailsIdle();
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
  fx = await seedFixture(ctx);
  sectionJoinGuard.reset();
  sectionJoinGuard.now = () => Date.now();
  Object.assign(approvalEmailSettings, { transport: async () => ({ messageId: 'fake' }), isConfigured: () => true, retryDelayMs: 1, gapMs: 1, log: () => {} });
});

let n = 0;
const student = (extra = {}) => {
  n += 1;
  return { role: 'student', firstName: 'Lea', lastName: `Diaz${n}`, email: `lea.diaz${n}@dorsu.edu.ph`, password: 'my rice field 2026', schoolId: `2026-${String(4000 + n)}`, sectionId: String(fx.sectionA._id), acceptedTerms: true, ...extra };
};
const register = (body) => ctx.call('POST', '/auth/register', { body });
const turn = (value, token = fx.tokens.teachA, id = fx.sectionA._id) => ctx.call('PUT', `/sections/${id}/require-password`, { token, body: { requireSectionPassword: value } });
const hashOf = async (id = fx.sectionA._id) => (await ctx.models.Section.findById(id).select('+joinPasswordHash').lean()).joinPasswordHash;

describe('require a section password', () => {
  test('off: no password needed, a sent one is ignored, the hash is kept; the form list says so', async () => {
    const hash = await hashOf();
    assert.equal((await turn(false)).status, 200);
    assert.equal((await register(student())).status, 201);
    assert.equal((await register(student({ sectionPassword: 'anything at all' }))).status, 201);
    assert.equal(await hashOf(), hash, 'the stored password is untouched');
    const options = await ctx.call('GET', '/sections/options');
    const a = options.body.find((s) => String(s._id) === String(fx.sectionA._id));
    assert.equal(a.requiresPassword, false);
    assert.equal(a.isOpen, true);
    assert.doesNotMatch(JSON.stringify(options.body), /joinPasswordHash|\$2[aby]\$/);
  });

  test('on: a missing or wrong password still fails, and the limit still applies', async () => {
    assert.equal((await register(student())).status, 400);
    assert.equal((await register(student({ sectionPassword: 'wrong one 1' }))).status, 400);
    for (let i = 1; i < SECTION_JOIN_LIMITS.perSection; i += 1) await register(student({ sectionPassword: `wrong-${i}-x` }));
    assert.equal((await register(student({ sectionPassword: TEST_SECTION_PASSWORD }))).status, 429);
  });

  test('turning it on again keeps the old password working', async () => {
    await turn(false);
    await turn(true);
    assert.equal((await register(student())).status, 400);
    assert.equal((await register(student({ sectionPassword: TEST_SECTION_PASSWORD }))).status, 201);
  });

  test('off still keeps the batch rule and auto approve', async () => {
    await turn(false);
    await ctx.call('PUT', `/sections/${fx.sectionA._id}/auto-approve`, { token: fx.tokens.teachA, body: { autoApproveStudents: true } });
    const ok = await register(student());
    assert.equal(ok.body.accountReady, true);
    const [old] = await ctx.models.Term.create([{ name: 'A.Y. 2025-2026', isCurrent: false, startedAt: new Date('2025-08-01') }, { name: 'A.Y. 2026-2027', isCurrent: true, startedAt: new Date('2026-08-01') }]);
    await ctx.models.Section.updateOne({ _id: fx.sectionA._id }, { $set: { termId: old._id } });
    const closed = await register(student());
    assert.equal(closed.status, 400);
    assert.equal(closed.body.code, 'section_not_open');
  });

  test('who may change it, and the activity log', async () => {
    const teachB = await ctx.models.User.create({ role: 'instructor', firstName: 'TeachB', lastName: 'Tester', email: 'teachb@example.test', passwordHash: 'x', assignedSectionIds: [fx.sectionB._id] });
    await ctx.models.Section.updateOne({ _id: fx.sectionB._id }, { instructorId: teachB._id });
    const tokenB = ctx.issueToken(teachB);
    assert.equal((await turn(false, tokenB)).status, 404, 'not the owner, no course access');
    assert.equal((await turn(false, fx.tokens.ana)).status, 403, 'a student');
    assert.equal((await turn('no')).status, 400);
    assert.equal((await turn(false, tokenB, fx.sectionB._id)).status, 200, 'the owner');
    assert.equal((await turn(true, fx.tokens.admin, fx.sectionB._id)).status, 200, 'the administrator');
    const log = await ctx.models.ActivityLog.find({ entityType: 'section' }).sort({ at: 1 }).lean();
    assert.deepEqual(log.map((x) => x.action), ['require-password-off', 'require-password-on']);
    assert.doesNotMatch(JSON.stringify(log), /\$2[aby]\$|Rice/);
    const mine = await ctx.call('GET', '/sections/mine', { token: tokenB });
    assert.equal(mine.body[0].requireSectionPassword, true);
  });

  test('the set-require-password script: turns sections off, keeps every hash, second run has nothing, restore puts it back', async () => {
    const before = [await hashOf(fx.sectionA._id), await hashOf(fx.sectionB._id)];
    assert.deepEqual((await planRequirePassword({ names: ['test b'] })).changes.map((x) => x.sectionName), ['Test B']);
    const plan = await planRequirePassword();
    assert.deepEqual(plan.changes.map((x) => x.sectionName), ['Test A', 'Test B']);
    const backup = await applyRequirePassword(plan);
    assert.equal(await ctx.models.Section.countDocuments({ requireSectionPassword: false }), 2);
    assert.deepEqual([await hashOf(fx.sectionA._id), await hashOf(fx.sectionB._id)], before, 'hashes unchanged');
    assert.equal((await planRequirePassword()).changes.length, 0, 'second run: nothing to change');
    assert.equal((await register(student())).status, 201);
    assert.equal(await restoreRequirePassword(backup), 2);
    assert.equal((await register(student())).status, 400, 'password needed again');
    assert.equal((await register(student({ sectionPassword: TEST_SECTION_PASSWORD }))).status, 201);
  });
});
