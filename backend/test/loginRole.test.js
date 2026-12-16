/**
 * The role chosen on the login screen: a student or instructor account used
 * with the other role is refused exactly like a wrong password (same status,
 * same body, counted as a failed attempt), so it reveals nothing.
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { loginGuard } from '../utils/loginGuard.js';

const GENERIC = 'Invalid email or password.';

describe('login role', () => {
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
  const login = (identifier, password, role) => ctx.call('POST', '/auth/login', { body: { identifier, password, ...(role ? { role } : {}) } });

  test('instructor details with the student role: generic message, no token, no user', async () => {
    const r = await login(fx.teachA.email, 'Sunflower2026', 'student');
    assert.equal(r.status, 401);
    assert.equal(r.body.message, GENERIC);
    assert.equal(r.body.token, undefined);
    assert.equal(r.body.user, undefined);
  });

  test('student details with the instructor role: the same', async () => {
    const r = await login(fx.ana.email, 'Sunflower2026', 'instructor');
    assert.equal(r.status, 401);
    assert.equal(r.body.message, GENERIC);
    assert.equal(r.body.token, undefined);
  });

  test('the matching role works', async () => {
    assert.ok((await login(fx.teachA.email, 'Sunflower2026', 'instructor')).body.token);
    assert.ok((await login(fx.ana.email, 'Sunflower2026', 'student')).body.token);
  });

  test('a mismatch answers byte for byte like a wrong password', async () => {
    const mismatch = await login(fx.teachA.email, 'Sunflower2026', 'student');
    const wrong = await login(fx.teachA.email, 'not the password', 'student');
    assert.equal(mismatch.status, wrong.status);
    assert.equal(JSON.stringify(mismatch.body), JSON.stringify(wrong.body));
  });

  test('a mismatch counts as a failed attempt in the lockout', async () => {
    for (let i = 0; i < 10; i += 1) assert.equal((await login(fx.teachA.email, 'Sunflower2026', 'student')).status, 401);
    assert.equal((await login(fx.teachA.email, 'Sunflower2026', 'instructor')).status, 429);
  });

  test('the removed role messages appear nowhere in the app', () => {
    const roots = ['../controllers', '../utils', '../routes', '../../frontend/src'].map((p) => path.resolve(import.meta.dirname, p));
    const files = roots.flatMap((root) => fs.readdirSync(root, { recursive: true }).map((f) => path.join(root, String(f)))).filter((f) => /\.(js|jsx)$/.test(f));
    for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /Please use the (Instructor|Student) login|instructor\/login|wrong_portal/, f);
  });
});
