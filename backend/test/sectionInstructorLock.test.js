/**
 * "Change instructor" was removed from the sections page. A section's
 * instructor is set when an instructor creates or claims it and can no longer
 * be changed, even by sending the request by hand. The other section actions
 * still work. Runs on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { seedFixture, startTestServer } from './helpers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '../../frontend/src');
const LOCKED = /A section's instructor cannot be changed\. It is set when an instructor creates or claims the section\./;

let ctx;
let fx;
let teachB;
let tokenB;

before(async () => {
  ctx = await startTestServer();
  fx = await seedFixture(ctx);
  teachB = await ctx.models.User.create({ role: 'instructor', firstName: 'TeachB', lastName: 'Tester', email: 'teachb@example.test', passwordHash: 'x', status: 'active' });
  tokenB = ctx.issueToken(teachB);
  // A known account password (test data only), needed to change or claim a section password.
  const hash = (await import('bcryptjs')).default.hashSync('account-pass-1', 4);
  await ctx.models.User.updateMany({ _id: { $in: [fx.teachA._id, teachB._id] } }, { passwordHash: hash });
});
after(async () => {
  await ctx?.stop();
});

const owner = async (section) => String((await ctx.models.Section.findById(section._id).lean()).instructorId ?? '');

describe('a section keeps its instructor', () => {
  for (const [who, value] of [['another instructor', () => String(teachB._id)], ['nobody (unassign)', () => null]]) {
    test(`changing the instructor to ${who} through the rename route is refused with 403 and a clear message`, async () => {
      const r = await ctx.call('PATCH', `/sections/${fx.sectionA._id}`, { token: fx.tokens.admin, body: { instructorId: value() } });
      assert.equal(r.status, 403);
      assert.equal(r.body.code, 'section_instructor_locked');
      assert.match(r.body.message, LOCKED);
      assert.equal(await owner(fx.sectionA), String(fx.teachA._id));
    });
  }

  test('another instructor cannot take a section by hand either', async () => {
    const r = await ctx.call('PATCH', `/sections/${fx.sectionA._id}`, { token: tokenB, body: { instructorId: String(teachB._id) } });
    assert.equal(r.status, 403);
    assert.equal(await owner(fx.sectionA), String(fx.teachA._id));
  });

  test('the other half of the link (assignedSectionIds) cannot be rewritten through the user route', async () => {
    const r = await ctx.call('PATCH', `/users/${teachB._id}`, { token: tokenB, body: { assignedSectionIds: [String(fx.sectionA._id)] } });
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'section_instructor_locked');
    assert.equal((await ctx.models.User.findById(teachB._id).lean()).assignedSectionIds.length, 0);
    // Repeating the current list is not a change, so a profile save still works.
    const same = await ctx.call('PATCH', `/users/${fx.teachA._id}`, { token: fx.tokens.teachA, body: { firstName: 'Teacher', assignedSectionIds: [String(fx.sectionA._id)] } });
    assert.equal(same.status, 200);
  });

  test('the administrator renames, creates and deletes; the instructor keeps the section password and claim', async () => {
    const rename = await ctx.call('PATCH', `/sections/${fx.sectionA._id}`, { token: fx.tokens.admin, body: { sectionName: 'Test A renamed', instructorId: String(fx.teachA._id) } });
    assert.equal(rename.status, 200);
    assert.equal(rename.body.sectionName, 'Test A renamed');

    const password = await ctx.call('PUT', `/sections/${fx.sectionA._id}/password`, { token: fx.tokens.teachA, body: { currentPassword: 'account-pass-1', joinPassword: 'green-field-27' } });
    assert.equal(password.status, 200);

    const refused = await ctx.call('POST', '/sections', { token: tokenB, body: { sectionName: 'Test C', joinPassword: 'green-field-28' } });
    assert.equal(refused.status, 403, 'an instructor no longer creates sections');
    const created = await ctx.call('POST', '/sections', { token: fx.tokens.admin, body: { sectionName: 'Test C', joinPassword: 'green-field-28', instructorId: String(teachB._id) } });
    assert.equal(created.status, 201);
    assert.equal(await owner(created.body), String(teachB._id), 'the administrator named the instructor');

    const free = { _id: (await ctx.models.Section.collection.insertOne({ sectionName: 'Test D', instructorId: null, joinPasswordHash: null, joinPasswordSetAt: null })).insertedId };
    const claim = await ctx.call('POST', `/sections/${free._id}/claim`, { token: tokenB, body: { joinPassword: 'green-field-29', confirmJoinPassword: 'green-field-29' } });
    assert.equal(claim.status, 200);
    assert.equal(await owner(free), String(teachB._id), 'claiming sets the instructor');

    const empty = await ctx.models.Section.create({ sectionName: 'Test E', instructorId: teachB._id, joinPasswordHash: 'x', joinPasswordSetAt: new Date() });
    assert.equal((await ctx.call('DELETE', `/sections/${empty._id}`, { token: tokenB })).status, 403, 'an instructor cannot delete sections');
    const removed = await ctx.call('DELETE', `/sections/${empty._id}`, { token: fx.tokens.admin });
    assert.equal(removed.status, 200);
  });
});

describe('the sections page has no Change instructor', () => {
  const read = (rel) => fs.readFileSync(path.join(FRONTEND, rel), 'utf8');
  test('no button, dialog or service call is left', () => {
    const page = read('pages/instructor/SectionsPage.jsx');
    assert.doesNotMatch(page, /Change instructor|Assign instructor|AssignInstructorModal|assignInstructor|type: 'assign'/);
    for (const label of ['Rename section', 'Delete section', 'ClaimSectionModal', 'SectionPasswordModal', 'SectionFormModal']) assert.match(page, new RegExp(label));
    assert.doesNotMatch(read('components/instructor/ManagementModals.jsx'), /AssignInstructorModal|Save assignment/);
    const service = read('services/sectionService.js');
    assert.doesNotMatch(service, /assignInstructor|setSectionInstructor/);
    assert.doesNotMatch(service, /instructorId: instructorId/);
  });
});
