/** The Activity log filter says "All"; old "everything" values still work. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
  await as('admin', 'PUT', `/admin/instructors/${fx.teachA._id}/permissions`, { permissions: ['content.view'] });
});
const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], ...(body ? { body } : {}) });

describe('Activity log filter', () => {
  test('the first option reads "All"; no admin page offers "Everything" as a filter label', () => {
    const page = read('frontend/src/pages/admin/AdminActivityPage.jsx');
    assert.match(page, /\{ value: '', label: 'All' \}/);
    assert.doesNotMatch(page, /label: 'Everything'/);
    const dir = new URL('../../frontend/src/pages/admin/', import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.jsx'))) assert.doesNotMatch(readFileSync(new URL(file, dir), 'utf8'), /label: 'Everything'|>Everything</, file);
  });

  test('old links: the value "everything" (and "all") show every change; a type still filters', async () => {
    const everything = (await as('admin', 'GET', '/admin/activity?type=everything')).body;
    const all = (await as('admin', 'GET', '/admin/activity?type=all')).body;
    const none = (await as('admin', 'GET', '/admin/activity')).body;
    assert.ok(none.length >= 1);
    assert.equal(everything.length, none.length);
    assert.equal(all.length, none.length);
    const users = (await as('admin', 'GET', '/admin/activity?type=user')).body;
    assert.ok(users.every((row) => row.entityType === 'user'));
    const page = read('frontend/src/pages/admin/AdminActivityPage.jsx');
    assert.match(page, /typeFrom\(params\.get\('type'\)\)/);
  });
});
