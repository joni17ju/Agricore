/**
 * The instructor roster: Edit and Add student were removed. An instructor can no longer change a
 * student's name, email or section, or add a student, even by sending the request by hand. Deactivate,
 * reactivate and remove still work. Runs on an in-memory MongoDB only (see helpers.js).
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';

let ctx;
let fx;

before(async () => {
  ctx = await startTestServer();
  fx = await seedFixture(ctx);
});
after(async () => {
  await ctx?.stop();
});

const patch = (user, body, token = fx.tokens.teachA) => ctx.call('PATCH', `/users/${user._id}`, { token, body });
const load = (user) => ctx.models.User.findById(user._id).lean();

describe('instructor roster: no edit and no add', () => {
  for (const [what, body] of [
    ['name', { firstName: 'Changed' }],
    ['last name', { lastName: 'Changed' }],
    ['email', { email: 'changed@example.test' }],
    ['section', { sectionId: () => String(fx.sectionB._id) }],
    ['name with a status change', { firstName: 'Changed', status: 'active' }],
  ]) {
    test(`changing a student's ${what} is refused with 403 and a clear message; nothing changes`, async () => {
      const before = await load(fx.ben);
      const sent = Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === 'function' ? v() : v]));
      const r = await patch(fx.ben, sent);
      assert.equal(r.status, 403);
      assert.equal(r.body.code, 'student_edit_removed');
      assert.match(r.body.message, /cannot change a student's name, email or section/);
      const after = await load(fx.ben);
      assert.equal(after.firstName, before.firstName);
      assert.equal(after.lastName, before.lastName);
      assert.equal(after.email, before.email);
      assert.equal(String(after.sectionId), String(before.sectionId));
    });
  }

  test('sending a field with its current value is not an edit (status still applies)', async () => {
    const r = await patch(fx.ben, { firstName: 'Ben', status: 'active' });
    assert.equal(r.status, 200);
  });

  test('adding a student is refused with 410 and a clear message', async () => {
    const r = await ctx.call('POST', '/users', { token: fx.tokens.teachA, body: { role: 'student', firstName: 'New', lastName: 'Kid', email: 'new@example.test', sectionId: String(fx.sectionA._id) } });
    assert.equal(r.status, 410);
    assert.equal(r.body.code, 'add_student_removed');
    assert.equal(await ctx.models.User.countDocuments({ email: 'new@example.test' }), 0);
  });

  test('deactivate and reactivate still work', async () => {
    const off = await patch(fx.ben, { status: 'inactive' });
    assert.equal(off.status, 200);
    assert.equal((await load(fx.ben)).status, 'inactive');
    const on = await patch(fx.ben, { status: 'active' });
    assert.equal(on.status, 200);
    assert.equal((await load(fx.ben)).status, 'active');
  });

  test('remove (delete) still works', async () => {
    const extra = await ctx.models.User.create({ role: 'student', firstName: 'Gone', lastName: 'Soon', email: 'gone@example.test', passwordHash: 'x', status: 'active', sectionId: fx.sectionA._id });
    const r = await ctx.call('DELETE', `/users/${extra._id}`, { token: fx.tokens.teachA });
    assert.equal(r.status, 200);
    assert.equal(await ctx.models.User.countDocuments({ _id: extra._id }), 0);
  });

  test('an instructor still edits their own name, and a student their own', async () => {
    assert.equal((await patch(fx.teachA, { firstName: 'Teacher' })).status, 200);
    assert.equal((await patch(fx.ana, { firstName: 'Anita' }, fx.tokens.ana)).status, 200);
  });
});
