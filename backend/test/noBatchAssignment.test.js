/**
 * No batch assignment for sections or students (docs/admin-changes.md, part 1):
 * a new section joins the current school year by itself, nothing moves a
 * section or a student to another school year, and the School years page
 * (create, rename, make current) is untouched.
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seedFixture, startTestServer, TEST_SECTION_PASSWORD } from './helpers.js';
import { applyTerms, planTerms } from '../scripts/lib/termsInstall.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

let ctx;
let fx;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  fx = await seedFixture(ctx);
  await applyTerms(await planTerms({ TERM_NAME: 'A.Y. 2026-2027' }));
});

describe('sections always use the current school year', () => {
  test('a new section ignores a termId sent by hand and joins the current school year', async () => {
    const next = (await ctx.call('POST', '/terms', { token: fx.tokens.admin, body: { name: 'A.Y. 2027-2028' } })).body;
    const r = await ctx.call('POST', '/sections', { token: fx.tokens.admin, body: { sectionName: 'BSA 1-Z', joinPassword: TEST_SECTION_PASSWORD, termId: next._id } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const current = await ctx.models.Term.findOne({ isCurrent: true }).lean();
    const saved = await ctx.models.Section.findById(r.body._id).lean();
    assert.equal(String(saved.termId), String(current._id));
  });

  test('editing a section never moves it to another school year', async () => {
    const next = (await ctx.call('POST', '/terms', { token: fx.tokens.admin, body: { name: 'A.Y. 2027-2028' } })).body;
    const before = await ctx.models.Section.findById(fx.sectionA._id).lean();
    const r = await ctx.call('PATCH', `/sections/${fx.sectionA._id}`, { token: fx.tokens.admin, body: { sectionName: 'BSA 1-Y', termId: next._id } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const saved = await ctx.models.Section.findById(fx.sectionA._id).lean();
    assert.equal(String(saved.termId ?? ''), String(before.termId ?? ''));
  });
});

describe('admin screens have no batch picker or move control', () => {
  test('the section form, All sections and the rosters offer no school year picker', () => {
    for (const path of [
      'frontend/src/components/instructor/ManagementModals.jsx',
      'frontend/src/pages/instructor/SectionsPage.jsx',
      'frontend/src/pages/instructor/RosterPage.jsx',
    ]) {
      const source = read(path);
      assert.doesNotMatch(source, /termId\s*:/, `${path} sends no termId`);
      assert.doesNotMatch(source, /label="(School year|Batch)"[^>]*options/, `${path} has no school year picker`);
      assert.doesNotMatch(source, /(Move|Assign) to (another )?(batch|school year)/i, `${path} has no move to batch action`);
    }
  });

  test('no route sets a section or student school year', () => {
    for (const path of ['backend/routes/section.routes.js', 'backend/routes/user.routes.js', 'backend/routes/admin.routes.js']) {
      assert.doesNotMatch(read(path).replace("'/users/me/batch'", ''), /\/(term|batch|school-year)/i, `${path} has no batch assignment route`);
    }
  });

  test('the School years page keeps create, rename, make current and the batch labels', () => {
    const routes = read('backend/routes/term.routes.js');
    for (const line of ["router.post('/terms'", "router.patch('/terms/:id'", "router.post('/terms/:id/current'", "router.get('/terms/:id/sections'"]) {
      assert.ok(routes.includes(line), line);
    }
    const page = read('frontend/src/pages/instructor/SchoolYearsPage.jsx');
    for (const call of ['createBatch', 'renameTerm', 'makeBatchCurrent', 'listBatchSections']) assert.ok(page.includes(call), call);
    assert.ok(read('frontend/src/components/common/BatchBadge.jsx').length > 0);
  });
});
