/**
 * A student's school ID is set once (at registration) and can never be changed afterwards, by an instructor or by the
 * student. Runs on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

const LOCKED = 'The school ID cannot be changed.';
let ctx;
let fx;

before(async () => {
  ctx = await startTestServer();
  fx = await seedFixture(ctx);
});
after(async () => {
  await ctx?.stop();
});

const stored = async (user) => (await ctx.models.User.findById(user._id).lean()).schoolId;

describe('an existing account keeps its school ID', () => {
  test('an instructor sending a different school ID is refused, and nothing changes', async () => {
    const before = await stored(fx.ana);
    const r = await ctx.call('PATCH', `/users/${fx.ana._id}`, { token: fx.tokens.teachA, body: { firstName: 'Changed', schoolId: '2020-0001' } });
    assert.equal(r.status, 403);
    assert.equal(r.body.message, LOCKED);
    const after = await ctx.models.User.findById(fx.ana._id).lean();
    assert.equal(after.schoolId, before);
    assert.equal(after.firstName, 'Ana', 'the rest of a refused request is not applied either');
  });

  test('clearing the school ID is refused too', async () => {
    for (const blank of ['', null]) {
      const r = await ctx.call('PATCH', `/users/${fx.ana._id}`, { token: fx.tokens.teachA, body: { schoolId: blank } });
      assert.equal(r.status, 403);
      assert.equal(r.body.message, LOCKED);
    }
    assert.ok(await stored(fx.ana));
  });

  test('a student cannot change their own school ID', async () => {
    const before = await stored(fx.ben);
    const r = await ctx.call('PATCH', `/users/${fx.ben._id}`, { token: fx.tokens.ben, body: { schoolId: '2020-0002' } });
    assert.equal(r.status, 403);
    assert.equal(r.body.message, LOCKED);
    assert.equal(await stored(fx.ben), before);
  });

  test('an instructor still edits name and section; repeating the same school ID is fine', async () => {
    const id = await stored(fx.ana);
    const r = await ctx.call('PATCH', `/users/${fx.ana._id}`, {
      token: fx.tokens.teachA,
      body: { firstName: 'Anabel', sectionId: String(fx.sectionB._id), schoolId: ` ${id} ` },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.firstName, 'Anabel');
    assert.equal(String(r.body.sectionId), String(fx.sectionB._id));
    assert.equal(r.body.schoolId, id);
    // And without the field at all.
    const r2 = await ctx.call('PATCH', `/users/${fx.ana._id}`, { token: fx.tokens.teachA, body: { lastName: 'Renamed', sectionId: String(fx.sectionA._id) } });
    assert.equal(r2.status, 200);
    assert.equal(await stored(fx.ana), id);
  });

  test('a student without a school ID cannot be given one afterwards', async () => {
    const noId = await ctx.models.User.create({ role: 'student', firstName: 'No', lastName: 'Id', email: 'noid@example.test', passwordHash: 'x', sectionId: fx.sectionA._id });
    const r = await ctx.call('PATCH', `/users/${noId._id}`, { token: fx.tokens.teachA, body: { schoolId: '2024-5555' } });
    assert.equal(r.status, 403);
    assert.equal(await stored(noId), null);
  });

  test('signing in with the school ID still works', async () => {
    const bcrypt = (await import('bcryptjs')).default;
    await ctx.models.User.updateOne({ _id: fx.cara._id }, { passwordHash: await bcrypt.hash('secret-pass-1', 4), status: 'active' });
    const id = await stored(fx.cara);
    const r = await ctx.call('POST', '/auth/login', { body: { identifier: id, password: 'secret-pass-1' } });
    assert.equal(r.status, 200);
  });
});
