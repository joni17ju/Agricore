/**
 * Batches (school years) for Course access instructors: the name rule, creating the next
 * batch ahead of time, making it current, and the sections in each batch.
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFixture, startTestServer } from './helpers.js';
import { applyTerms, planTerms } from '../scripts/lib/termsInstall.js';
import { cleanBatchName } from '../utils/terms.js';

let ctx;
let fx;
let courseToken;
let regularToken;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  fx = await seedFixture(ctx);
  courseToken = fx.tokens.teachA;
  const regular = await models.User.create({ role: 'instructor', firstName: 'Regular', lastName: 'Teacher', email: 'regular@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: false });
  regularToken = ctx.issueToken(regular);
  await applyTerms(await planTerms({ TERM_NAME: 'A.Y. 2026-2027' }));
});

const current = () => ctx.models.Term.findOne({ isCurrent: true }).lean();

describe('batch names', () => {
  test('only "A.Y. YYYY-YYYY" with the second year right after the first', () => {
    assert.equal(cleanBatchName('A.Y. 2027-2028'), 'A.Y. 2027-2028');
    assert.equal(cleanBatchName(' 2027-2028 '), 'A.Y. 2027-2028');
    assert.equal(cleanBatchName('AY 2027 - 2028'), 'A.Y. 2027-2028');
    for (const bad of ['A.Y. 2027-2029', 'A.Y. 2028-2027', 'Batch 2027', '', 'A.Y. 27-28', 'A.Y. 2027-2028 first sem']) {
      assert.throws(() => cleanBatchName(bad), (e) => e.status === 400, bad);
    }
  });
});

describe('a Course access instructor manages batches', () => {
  test('creates the next batch (not current), refuses a bad or repeated name and regular instructors', async () => {
    assert.equal((await ctx.call('POST', '/terms', { token: regularToken, body: { name: 'A.Y. 2027-2028' } })).status, 403);
    assert.equal((await ctx.call('POST', '/terms', { token: courseToken, body: { name: 'A.Y. 2027-2029' } })).status, 400);
    const r = await ctx.call('POST', '/terms', { token: courseToken, body: { name: '2027-2028' } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.name, 'A.Y. 2027-2028');
    assert.equal((await current()).name, 'A.Y. 2026-2027', 'creating does not change the current batch');
    assert.equal((await ctx.call('POST', '/terms', { token: courseToken, body: { name: 'A.Y. 2027-2028' } })).status, 409);
    // A new section still joins the current batch.
    const list = await ctx.call('GET', '/terms', { token: courseToken });
    assert.equal(list.body.find((t) => t.name === 'A.Y. 2027-2028').isCurrent, false);
  });

  test('makes a created batch current: the old one ends with its snapshot; a repeat is refused', async () => {
    const old = await current();
    const next = (await ctx.call('POST', '/terms', { token: courseToken, body: { name: 'A.Y. 2027-2028' } })).body;
    assert.equal((await ctx.call('POST', `/terms/${next._id}/current`, { token: courseToken, body: { currentTermId: old._id } })).status, 400, 'needs confirm');
    const r = await ctx.call('POST', `/terms/${next._id}/current`, { token: courseToken, body: { currentTermId: old._id, confirm: true } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await current()).name, 'A.Y. 2027-2028');
    const ended = await ctx.models.Term.findById(old._id).lean();
    assert.ok(ended.endedAt && !ended.isCurrent);
    assert.ok(await ctx.models.TermSnapshot.countDocuments({ termId: old._id }));
    assert.equal((await ctx.call('POST', `/terms/${next._id}/current`, { token: courseToken, body: { currentTermId: next._id, confirm: true } })).status, 409, 'already current');
    assert.equal((await ctx.call('POST', `/terms/${old._id}/current`, { token: courseToken, body: { currentTermId: next._id, confirm: true } })).status, 409, 'an ended batch stays ended');
    assert.equal(await ctx.models.Term.countDocuments({ isCurrent: true }), 1);
  });

  test('lists the sections of a batch with their students; regular instructors are refused', async () => {
    const term = await current();
    assert.equal((await ctx.call('GET', `/terms/${term._id}/sections`, { token: regularToken })).status, 403);
    const r = await ctx.call('GET', `/terms/${term._id}/sections`, { token: courseToken });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.sections.length, await ctx.models.Section.countDocuments());
    assert.ok(r.body.sections.every((s) => s.schoolYear === 'A.Y. 2026-2027' && typeof s.students === 'number'));
    const ana = r.body.sections.find((s) => String(s._id) === String(fx.ana.sectionId));
    assert.ok(ana.students >= 1);
  });
});
