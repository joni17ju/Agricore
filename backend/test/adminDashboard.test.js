/** The administrator Overview numbers: real data only, real students only, nothing secret. */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
  // The shared fixture uses .test addresses (test accounts are never counted); make these look real.
  const { User } = ctx.models;
  await ctx.models.Module.updateOne({ _id: fx.module._id }, { title: 'Soil basics' });
  for (const u of await User.find({ role: { $in: ['student', 'instructor'] } })) await User.updateOne({ _id: u._id }, { email: `${u.firstName.toLowerCase()}@school.edu` });
});
const as = (who, path) => ctx.call('GET', path, { token: fx.tokens[who] });

describe('GET /admin/dashboard', () => {
  test('counts come from the database: real students, instructors, sections, modules', async () => {
    const r = await as('admin', '/admin/dashboard');
    assert.equal(r.status, 200);
    assert.equal(r.body.kpis.activeStudents, 3);
    assert.equal(r.body.kpis.instructors, 1);
    assert.equal(r.body.kpis.sections, 2);
    assert.equal(r.body.overview.activeStudents, 3);
    assert.equal(r.body.modules.length, 1);
    assert.equal(r.body.modules[0].students, 3);
    assert.equal(r.body.bySection.total, 3);
    assert.deepEqual(r.body.bySection.slices.map((s) => s.count).sort(), [1, 2]);
    assert.equal(r.body.instructors.length, 1);
    assert.equal(r.body.instructors[0].sections, 1);
    assert.equal(r.body.instructors[0].students, 2);
    assert.ok(Array.isArray(r.body.recent));
    assert.ok(r.body.updatedAt);
  });

  test('students who are not active, test accounts and admins or instructors are never counted', async () => {
    const { User } = ctx.models;
    await User.updateOne({ _id: fx.ben._id }, { status: 'pending' });
    await User.updateOne({ _id: fx.cara._id }, { email: 'cara@example.test' });
    const r = await as('admin', '/admin/dashboard');
    assert.equal(r.body.kpis.activeStudents, 1);
    assert.equal(r.body.bySection.total, 1);
  });

  test('pending instructors are counted for approval and listed, but are not active instructors', async () => {
    await ctx.models.User.create({ role: 'instructor', status: 'pending', firstName: 'Pia', lastName: 'Pending', email: 'pia@school.edu', passwordHash: 'x' });
    const r = await as('admin', '/admin/dashboard');
    assert.equal(r.body.kpis.pendingApprovals, 1);
    assert.equal(r.body.kpis.instructors, 1);
    assert.ok(r.body.instructors.some((p) => p.status === 'pending'));
  });

  test('an empty school gives zeros and nulls, not errors', async () => {
    await ctx.models.User.deleteMany({ role: 'student' });
    await ctx.models.Section.deleteMany({});
    const r = await as('admin', '/admin/dashboard');
    assert.equal(r.status, 200);
    assert.equal(r.body.kpis.activeStudents, 0);
    assert.equal(r.body.kpis.averageScore, null);
    assert.equal(r.body.kpis.completionRate, null);
    assert.equal(r.body.attention.total, 0);
    assert.deepEqual(r.body.bySection.slices, []);
  });

  test('the batch filter narrows every card; an unknown batch means all', async () => {
    const { Term, Section } = ctx.models;
    const year = await Term.create({ name: 'A.Y. 2026-2027', isCurrent: true, startedAt: new Date('2026-06-01') });
    await Section.updateOne({ _id: fx.sectionA._id }, { termId: year._id });
    const old = await Term.create({ name: 'A.Y. 2025-2026', startedAt: new Date('2025-06-01') });
    await Section.updateOne({ _id: fx.sectionB._id }, { termId: old._id });
    const r = await as('admin', `/admin/dashboard?batch=${year._id}`);
    assert.equal(r.body.kpis.activeStudents, 2);
    assert.equal(r.body.kpis.sections, 1);
    assert.equal(r.body.currentBatch, 'A.Y. 2026-2027');
    assert.equal(r.body.batches.length, 2);
    const bogus = await as('admin', '/admin/dashboard?batch=not-an-id');
    assert.equal(bogus.body.kpis.activeStudents, 3);
    assert.equal(bogus.body.batch, 'all');
  });

  test('never returns a password, a hash or a section code', async () => {
    const text = JSON.stringify((await as('admin', '/admin/dashboard')).body);
    assert.doesNotMatch(text, /passwordHash|joinPassword|Password|secret|token/i);
    assert.doesNotMatch(text, /\$2[aby]\$/);
  });

  test('only the administrator may ask', async () => {
    assert.equal((await as('teachA', '/admin/dashboard')).status, 403);
    assert.equal((await as('ana', '/admin/dashboard')).status, 403);
    assert.equal((await ctx.call('GET', '/admin/dashboard')).status, 401);
  });
});
