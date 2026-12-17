/**
 * BSA sections with a temporary password, claiming a section, and the
 * temporary password reminder. Runs on an in-memory MongoDB only (helpers.js).
 *
 *   - scripts/lib/sectionsInstall.js: makes BSA 1-A to 1-C (case is ignored),
 *     sets the temporary password (bcrypt, flagged) only where there is none or
 *     the temporary one, never touches an instructor's password, a second run
 *     changes nothing, and a restore puts everything back;
 *   - the register dropdown lists every section, open or not; a closed one
 *     still cannot be joined;
 *   - claiming: an instructor claims an unassigned section with a new
 *     password; a teacher request whose first section is an unassigned one
 *     claims it on approval; a section with an instructor cannot be claimed;
 *   - My sections says which sections still use the temporary password, and a
 *     changed password clears it; no answer carries a password or a hash.
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { sectionJoinGuard } from '../utils/sectionPassword.js';
import { teacherRequestGuard } from '../utils/teacherRequest.js';
import { mockMail } from './mailMock.js';
import { DEFAULT_SECTIONS, TEMPORARY_SECTION_PASSWORD, applySections, planIsEmpty, planSections, restoreSections } from '../scripts/lib/sectionsInstall.js';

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
  sectionJoinGuard.reset();
  teacherRequestGuard.reset();
  // These tests are about sections, not approval: new instructors are accepted right after the email check.
  await ctx.models.SystemSetting.updateOne({ _id: 'system' }, { $set: { requireInstructorApproval: false } }, { upsert: true });
});

const S = () => ctx.models.Section;
const install = async () => {
  const plan = await planSections(S());
  const created = await applySections(S(), plan);
  return { plan, created };
};
const bsa = (name) => S().findOne({ sectionName: name }).select('+joinPasswordHash').lean();
const noSecrets = (body) => {
  const text = JSON.stringify(body);
  assert.doesNotMatch(text, /joinPasswordHash|\$2[aby]\$/);
  assert.ok(!text.includes(`"${TEMPORARY_SECTION_PASSWORD}"`));
};

describe('install-sections', () => {
  test('makes BSA 1-A to 1-C unassigned with the temporary password; a second run has nothing to change', async () => {
    await S().collection.insertOne({ sectionName: 'Closed One', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null });
    const { plan, created } = await install();
    assert.deepEqual(plan.create, [...DEFAULT_SECTIONS]);
    assert.deepEqual(plan.temporary.map((r) => r.sectionName), ['Closed One']);
    assert.deepEqual(plan.kept.map((r) => r.sectionName).sort(), ['Test A', 'Test B'], 'instructor passwords are listed, never touched');
    assert.equal(created.length, 3);
    for (const name of [...DEFAULT_SECTIONS, 'Closed One']) {
      const s = await bsa(name);
      assert.equal(s.joinPasswordIsTemporary, true, name);
      assert.ok(s.joinPasswordSetAt, name);
      assert.ok(await bcrypt.compare(TEMPORARY_SECTION_PASSWORD, s.joinPasswordHash), name);
      assert.match(s.joinPasswordHash, /^\$2[aby]\$1\d\$/, 'a normal bcrypt hash');
    }
    for (const name of DEFAULT_SECTIONS) assert.equal((await bsa(name)).instructorId, null);
    const a = await S().findById(fx.sectionA._id).select('+joinPasswordHash').lean();
    assert.equal(a.joinPasswordIsTemporary ?? false, false);
    assert.equal(await bcrypt.compare(TEMPORARY_SECTION_PASSWORD, a.joinPasswordHash), false);
    const again = await planSections(S());
    assert.ok(planIsEmpty(again), 'second run: nothing to change');
    assert.equal(again.already.length, 4);
  });

  test('an existing section with the name in another case is not made again', async () => {
    await S().collection.insertOne({ sectionName: 'bsa 1-a', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null });
    const plan = await planSections(S());
    assert.deepEqual(plan.create, ['BSA 1-B', 'BSA 1-C']);
    assert.deepEqual(plan.temporary.map((r) => r.sectionName), ['bsa 1-a']);
  });

  test('restore puts passwords back and removes the sections it made when unused', async () => {
    await S().collection.insertOne({ sectionName: 'Closed One', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null });
    const plan = await planSections(S());
    const backup = JSON.parse(JSON.stringify({ sections: plan.sections }));
    backup.created = (await applySections(S(), plan)).map(String);
    const dry = await restoreSections(ctx.models, backup, { apply: false });
    assert.ok(dry.some((l) => /would remove BSA 1-A/.test(l)));
    assert.equal(await S().countDocuments({ sectionName: /^BSA/ }), 3, 'a dry restore changes nothing');
    await restoreSections(ctx.models, backup, { apply: true });
    assert.equal(await S().countDocuments({ sectionName: /^BSA/ }), 0);
    const closed = await S().findOne({ sectionName: 'Closed One' }).select('+joinPasswordHash').lean();
    assert.deepEqual([closed.joinPasswordHash, closed.joinPasswordSetAt, closed.joinPasswordIsTemporary], [null, null, false]);
  });
});

describe('sections on the register page and for instructors', () => {
  test('the dropdown lists every section; a not-open one cannot be joined; nothing secret is sent', async () => {
    await S().collection.insertOne({ sectionName: 'Closed One', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null });
    await install();
    const options = await ctx.call('GET', '/sections/options');
    noSecrets(options.body);
    const names = options.body.map((o) => o.sectionName);
    for (const n of [...DEFAULT_SECTIONS, 'Test A', 'Test B', 'Closed One']) assert.ok(names.includes(n), n);
    const one = options.body.find((o) => o.sectionName === 'BSA 1-A');
    assert.deepEqual([one.isOpen, one.claimable, one.instructorName], [true, true, null]);
    // A section with no password at all is listed but closed, and refused.
    await S().collection.insertOne({ sectionName: 'Shut', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null });
    const shut = (await ctx.call('GET', '/sections/options')).body.find((o) => o.sectionName === 'Shut');
    assert.equal(shut.isOpen, false);
    const r = await ctx.call('POST', '/auth/register', { body: { role: 'student', firstName: 'Rosa', lastName: 'Lim', email: 'rosa@example.test', password: 'my rice field 2026', schoolId: '2025-1001', sectionId: String(shut._id), sectionPassword: 'anything-1', acceptedTerms: true } });
    assert.equal(r.status, 400);
  });

  test('a student can join a BSA section with the temporary password', async () => {
    await install();
    const id = (await S().findOne({ sectionName: 'BSA 1-B' }).lean())._id;
    const r = await ctx.call('POST', '/auth/register', { body: { role: 'student', firstName: 'Rosa', lastName: 'Lim', email: 'rosa@example.test', password: 'my rice field 2026', schoolId: '2025-1001', sectionId: String(id), sectionPassword: TEMPORARY_SECTION_PASSWORD, acceptedTerms: true } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    noSecrets(r.body);
  });

  test('an instructor claims an unassigned section with a new password; it then is theirs only', async () => {
    await install();
    const list = await ctx.call('GET', '/sections/unassigned', { token: fx.tokens.teachA });
    assert.deepEqual(list.body.map((s) => s.sectionName).filter((n) => n.startsWith('BSA')), [...DEFAULT_SECTIONS]);
    assert.ok(!list.body.some((s) => s.sectionName === 'Test A'), 'an owned section is not offered');
    noSecrets(list.body);
    const id = list.body[0]._id;
    assert.equal((await ctx.call('POST', `/sections/${id}/claim`, { token: fx.tokens.teachA, body: { joinPassword: '123', confirmJoinPassword: '123' } })).status, 400, 'the usual rules apply');
    assert.equal((await ctx.call('POST', `/sections/${id}/claim`, { token: fx.tokens.teachA, body: { joinPassword: 'Rice field 7', confirmJoinPassword: 'Rice field 8' } })).status, 400, 'must match');
    assert.equal((await ctx.call('POST', `/sections/${id}/claim`, { token: fx.tokens.ana, body: { joinPassword: 'Rice field 7' } })).status, 403, 'students cannot claim');
    const ok = await ctx.call('POST', `/sections/${id}/claim`, { token: fx.tokens.teachA, body: { joinPassword: 'Rice field 7', confirmJoinPassword: 'Rice field 7' } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    noSecrets(ok.body);
    const s = await S().findById(id).select('+joinPasswordHash').lean();
    assert.equal(String(s.instructorId), String(fx.teachA._id));
    assert.equal(s.joinPasswordIsTemporary, false);
    assert.ok(await bcrypt.compare('Rice field 7', s.joinPasswordHash));
    const teachB = await ctx.models.User.create({ role: 'instructor', firstName: 'TeachB', lastName: 'Tester', email: 'teachb@example.test', passwordHash: 'x', status: 'active', assignedSectionIds: [] });
    const tokenB = ctx.issueToken(teachB);
    assert.equal((await ctx.call('POST', `/sections/${id}/claim`, { token: tokenB, body: { joinPassword: 'Corn field 9', confirmJoinPassword: 'Corn field 9' } })).status, 409, 'claimed once only');
    assert.equal((await ctx.call('POST', `/sections/${fx.sectionA._id}/claim`, { token: tokenB, body: { joinPassword: 'Corn field 9', confirmJoinPassword: 'Corn field 9' } })).status, 409, 'an owned section cannot be claimed');
    const other = await ctx.call('PUT', `/sections/${id}/password`, { token: tokenB, body: { currentPassword: 'x', joinPassword: 'Corn field 9' } });
    assert.equal(other.status, 404, 'only the owner can change it');
  });

  test('a teacher request naming an unassigned section claims it once the email code is typed, with the password they chose', async () => {
    await install();
    const mail = mockMail();
    after(() => mail.restore());
    const r = await ctx.call('POST', '/auth/register', { body: { role: 'instructor', firstName: 'Maria', lastName: 'Santos', email: 'maria@example.test', password: 'my corn field 2026', sectionName: 'bsa 1-c', sectionPassword: 'Corn field 44', confirmSectionPassword: 'Corn field 44', acceptedTerms: true } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    noSecrets(r.body);
    assert.equal((await S().findOne({ sectionName: 'BSA 1-C' }).lean()).instructorId, null, 'nothing changes before the code is typed');
    const done = await ctx.call('POST', '/auth/verify-email', { body: { email: 'maria@example.test', code: mail.codeFor('maria@example.test') } });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    mail.restore();
    const s = await S().findOne({ sectionName: 'BSA 1-C' }).select('+joinPasswordHash').lean();
    assert.equal(String(s.instructorId), String(done.body.user._id));
    assert.equal(s.joinPasswordIsTemporary, false);
    assert.ok(await bcrypt.compare('Corn field 44', s.joinPasswordHash));
    assert.equal(await S().countDocuments({ sectionName: /^bsa 1-c$/i }), 1, 'no second section');
    // An owned section's name is still taken.
    const taken = await ctx.call('POST', '/auth/register', { body: { role: 'instructor', firstName: 'Jo', lastName: 'Cruz', email: 'jo@example.test', password: 'my corn field 2026', sectionName: 'Test A', sectionPassword: 'Corn field 44', confirmSectionPassword: 'Corn field 44', acceptedTerms: true } });
    assert.equal(taken.status, 409);
  });

  test('My sections flags the temporary password until the instructor changes it', async () => {
    await install();
    const id = (await S().findOne({ sectionName: 'BSA 1-A' }).lean())._id;
    await S().updateOne({ _id: id }, { $set: { instructorId: fx.teachA._id } });
    await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $addToSet: { assignedSectionIds: id } });
    let mine = (await ctx.call('GET', '/sections/mine', { token: fx.tokens.teachA })).body;
    noSecrets(mine);
    assert.equal(mine.find((s) => s.sectionName === 'BSA 1-A').isTemporary, true);
    assert.equal(mine.find((s) => s.sectionName === 'Test A').isTemporary, false);
    await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { passwordHash: bcrypt.hashSync('Teach pass 2026', 4) } });
    const changed = await ctx.call('PUT', `/sections/${id}/password`, { token: fx.tokens.teachA, body: { currentPassword: 'Teach pass 2026', joinPassword: 'Rice field 7' } });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    mine = (await ctx.call('GET', '/sections/mine', { token: fx.tokens.teachA })).body;
    assert.equal(mine.find((s) => s.sectionName === 'BSA 1-A').isTemporary, false);
  });
});
