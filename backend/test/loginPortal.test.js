/**
 * The student login and the instructor login: the server refuses an account of
 * the other role, after the password is checked, with no token and no user.
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { loginGuard } from '../utils/loginGuard.js';

describe('login portal', () => {
  let ctx;
  let fx;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    loginGuard.reset();
    await ctx.models.User.updateMany({}, { $set: { passwordHash: await bcrypt.hash('Sunflower2026', 4), status: 'active' } });
  });
  const login = (identifier, password, portal) => ctx.call('POST', '/auth/login', { body: { identifier, password, ...(portal ? { portal } : {}) } });

  test('instructor details on the student login: refused, no token, no user', async () => {
    const r = await login(fx.teachA.email, 'Sunflower2026', 'student');
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'wrong_portal');
    assert.equal(r.body.message, 'This is an instructor account. Please use the Instructor login.');
    assert.equal(r.body.token, undefined);
    assert.equal(r.body.user, undefined);
    assert.doesNotMatch(JSON.stringify(r.body), /TeachA|@example/);
  });

  test('student details on the instructor login: refused', async () => {
    const r = await login(fx.ana.email, 'Sunflower2026', 'instructor');
    assert.equal(r.status, 403);
    assert.equal(r.body.message, 'This is a student account. Please use the Student login.');
    assert.equal(r.body.token, undefined);
  });

  test('the right login works', async () => {
    assert.ok((await login(fx.teachA.email, 'Sunflower2026', 'instructor')).body.token);
    assert.ok((await login(fx.ana.email, 'Sunflower2026', 'student')).body.token);
  });

  test('a wrong password gives the usual answer, never the portal message', async () => {
    const r = await login(fx.teachA.email, 'wrong one', 'student');
    assert.equal(r.status, 401);
    assert.equal(r.body.message, 'Incorrect email/school ID or password.');
  });

  test('a mismatch does not lock the account', async () => {
    for (let i = 0; i < 12; i += 1) assert.equal((await login(fx.teachA.email, 'Sunflower2026', 'student')).status, 403);
    assert.equal((await login(fx.teachA.email, 'Sunflower2026', 'instructor')).status, 200);
  });
});
