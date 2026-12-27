/**
 * Manage sections: read only cards and the Edit section dialog (name, Open or
 * Closed, instructor with a confirmation), every change logged, delete only
 * for an empty section, and a closed section takes no new students.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { TEST_SECTION_PASSWORD, seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;
const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], ...(body ? { body } : {}) });
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
});

describe('Edit section (server)', () => {
  test('rename and close or open: admin only, logged, shown on the admin list', async () => {
    assert.equal((await as('teachA', 'PATCH', `/sections/${fx.sectionA._id}`, { status: 'closed' })).status, 403);
    const closed = await as('admin', 'PATCH', `/sections/${fx.sectionA._id}`, { sectionName: 'BSA 1-Z', status: 'closed' });
    assert.equal(closed.status, 200, JSON.stringify(closed.body));
    const row = (await as('admin', 'GET', '/admin/sections')).body.find((s) => String(s._id) === String(fx.sectionA._id));
    assert.equal(row.sectionName, 'BSA 1-Z');
    assert.ok(row.closedAt);
    assert.equal(row.isOpen, false);
    const log = await ctx.models.ActivityLog.findOne({ action: 'edit-section' }).lean();
    assert.match(log.summary, /renamed .* to BSA 1-Z.*, closed it to new students/);
    assert.equal((await as('admin', 'PATCH', `/sections/${fx.sectionA._id}`, { status: 'maybe' })).status, 400);
    await as('admin', 'PATCH', `/sections/${fx.sectionA._id}`, { status: 'open' });
    assert.equal((await ctx.models.Section.findById(fx.sectionA._id).lean()).closedAt, undefined);
  });

  test('a closed section takes no new students and shows as not open on the sign up list', async () => {
    await as('admin', 'PATCH', `/sections/${fx.sectionA._id}`, { status: 'closed' });
    const options = await ctx.call('GET', '/sections/options');
    const option = options.body.find((o) => String(o._id) === String(fx.sectionA._id));
    if (option) assert.equal(option.isOpen, false);
    // Even with the right section password.
    const joined = await ctx.call('POST', '/auth/register', { body: {
      role: 'student', firstName: 'New', lastName: 'Kid', email: 'newkid@example.test', password: 'my rice field 2026',
      schoolId: '2026-9999', sectionId: String(fx.sectionA._id), sectionPassword: TEST_SECTION_PASSWORD, acceptedTerms: true,
    } });
    assert.equal(joined.status, 400);
    assert.match(joined.body.message, /not open/);
  });

  test('assigning an instructor: only active and approved, logged', async () => {
    const pendingTeacher = await ctx.models.User.create({ role: 'instructor', firstName: 'Pen', lastName: 'Ding', email: 'pen@example.test', passwordHash: 'x', status: 'pending', emailVerified: false });
    assert.equal((await as('admin', 'PUT', `/admin/sections/${fx.sectionB._id}/instructor`, { instructorId: String(pendingTeacher._id) })).status, 400);
    assert.equal((await as('admin', 'PUT', `/admin/sections/${fx.sectionB._id}/instructor`, { instructorId: String(fx.teachA._id) })).status, 200);
    assert.equal(String((await ctx.models.Section.findById(fx.sectionB._id)).instructorId), String(fx.teachA._id));
    assert.ok(await ctx.models.ActivityLog.findOne({ action: 'assign-instructor' }));
  });

  test('delete only when empty (removed students do not count), logged', async () => {
    assert.equal((await as('admin', 'DELETE', `/sections/${fx.sectionA._id}`)).status, 409);
    await ctx.models.User.updateMany({ sectionId: fx.sectionA._id, role: 'student' }, { $set: { removedAt: new Date(), status: 'inactive' } });
    assert.equal((await as('admin', 'DELETE', `/sections/${fx.sectionA._id}`)).status, 200);
    assert.ok(await ctx.models.ActivityLog.findOne({ action: 'delete-section' }));
  });
});

describe('Manage sections cards (page)', () => {
  const page = read('frontend/src/pages/instructor/SectionsPage.jsx');
  const dialog = read('frontend/src/components/admin/EditSectionDialog.jsx');
  test('no instructor dropdown and no Assigned row; the instructor is read only', () => {
    assert.doesNotMatch(page, /<SelectInput|section-card__footer|>Assigned<|>Unassigned</);
    assert.match(page, /No instructor yet/);
    assert.match(page, /instructor\.email/);
    assert.match(page, /<h2><BatchBadge section=\{section\} \/><\/h2>/);
  });
  test('the pencil opens Edit section; delete shows only for an empty section', () => {
    assert.match(page, /icon="edit" label=\{`Edit section/);
    assert.match(page, /studentCount === 0 && <IconButton icon="trash"/);
  });
  test('the dialog: name, Open or Closed, instructor, a confirmation step, a toast, no batch picker', () => {
    for (const text of ['label="Section name"', "'Open'", "'Closed'", 'label="Instructor"', 'Assign ${profName(chosen)} to ${label}?', 'toast.success']) assert.ok(dialog.includes(text), text);
    assert.doesNotMatch(dialog, /termId|BatchPicker|label="School year"/);
  });
});
