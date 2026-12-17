/**
 * scripts/create-admin.js and scripts/migrate-roles.js, run for real against the
 * in-memory database: dry run by default, --apply, "Nothing to change." the second
 * time, a backup first, restore, and no admin unless the email is given.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { after, before, describe, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { seedFixture, startTestServer } from './helpers.js';
import { BACKUP_DIR, maskEmail, planRolesMigration } from '../scripts/lib/rolesMigration.js';

const BACKEND = path.resolve(import.meta.dirname, '..');

describe('admin scripts', () => {
  let ctx;
  let fx;
  let uri;
  const made = [];
  before(async () => {
    ctx = await startTestServer();
    uri = mongoose.connection.getClient().s.url;
    assert.match(uri, /^mongodb:\/\/(127\.0\.0\.1|localhost)/);
  });
  after(async () => {
    for (const file of made) fs.rmSync(file, { force: true });
    await ctx?.stop();
  });
  const run = (script, args, extraEnv = {}) => {
    const r = spawnSync(process.execPath, [`scripts/${script}`, ...args], { cwd: BACKEND, env: { ...process.env, MONGODB_URI: uri, ...extraEnv }, encoding: 'utf8' });
    return { out: `${r.stdout}${r.stderr}`, code: r.status };
  };
  const reset = async () => {
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    await ctx.models.User.deleteMany({ role: 'admin' });
  };

  describe('create-admin', () => {
    const args = ['--first', 'Maria', '--last', 'Santos', '--email', 'Maria.Santos@Example.test', '--password', 'Cabbage-Moon-2026'];
    test('dry run makes nothing; --apply makes a forced-change admin; the second run changes nothing', async () => {
      await reset();
      const dry = run('create-admin.js', args);
      assert.match(dry.out, /dry run/i);
      assert.equal(await ctx.models.User.countDocuments({ role: 'admin' }), 0);
      const done = run('create-admin.js', [...args, '--apply']);
      assert.match(done.out, /Created the administrator/);
      assert.doesNotMatch(done.out, /Cabbage-Moon/, 'the password is never printed');
      const admin = await ctx.models.User.findOne({ role: 'admin' });
      assert.equal(admin.email, 'maria.santos@example.test');
      assert.equal(admin.mustChangePassword, true);
      assert.equal(admin.status, 'active');
      assert.ok(await bcrypt.compare('Cabbage-Moon-2026', admin.passwordHash));
      const again = run('create-admin.js', [...args, '--apply']);
      assert.match(again.out, /Nothing to change/);
      assert.equal(await ctx.models.User.countDocuments({ role: 'admin' }), 1);
    });
    test('an existing student or instructor email is refused, a weak password too', async () => {
      await reset();
      const clash = run('create-admin.js', ['--first', 'A', '--last', 'B', '--email', fx.teachA.email, '--password', 'Cabbage-Moon-2026', '--apply']);
      assert.match(clash.out, /already belongs to an instructor account/);
      assert.equal(clash.code, 1);
      const weak = run('create-admin.js', ['--first', 'A', '--last', 'B', '--email', 'a.b@example.test', '--password', 'password', '--apply']);
      assert.equal(weak.code, 1);
      assert.equal(await ctx.models.User.countDocuments({ role: 'admin' }), 0);
    });
    test('the password can come from the environment', async () => {
      await reset();
      const r = run('create-admin.js', ['--first', 'A', '--last', 'B', '--email', 'a.b@example.test', '--apply'], { ADMIN_TEMP_PASSWORD: 'Cabbage-Moon-2026' });
      assert.match(r.out, /Created/);
    });
  });

  describe('migrate-roles', () => {
    test('no email: no admin is made and the later command is printed', async () => {
      await reset();
      const r = run('migrate-roles.js', ['--apply']);
      assert.match(r.out, /Nothing to change/);
      assert.match(r.out, /--admin-email <program-head-email> --apply/);
      assert.equal(await ctx.models.User.countDocuments({ role: 'admin' }), 0);
    });
    test('dry run, apply with a backup, nothing the second time, and restore', async () => {
      await reset();
      const before = await ctx.models.User.countDocuments({});
      const dry = run('migrate-roles.js', ['--admin-email', fx.teachA.email]);
      assert.match(dry.out, /Dry run: nothing was changed/);
      assert.doesNotMatch(dry.out, new RegExp(fx.teachA.email.replace('.', '\\.')), 'the email is masked');
      assert.equal((await ctx.models.User.findById(fx.teachA._id)).role, 'instructor');
      const applied = run('migrate-roles.js', ['--admin-email', fx.teachA.email, '--apply']);
      assert.match(applied.out, /Backup written: (roles-[^\s]+\.json)/);
      const file = path.join(BACKUP_DIR, applied.out.match(/Backup written: (\S+)/)[1]);
      made.push(file);
      assert.equal((await ctx.models.User.findById(fx.teachA._id)).role, 'admin');
      assert.equal(await ctx.models.User.countDocuments({}), before, 'nothing is deleted');
      assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /@|passwordHash/, 'the backup holds ids and roles only');
      assert.match(run('migrate-roles.js', ['--admin-email', fx.teachA.email, '--apply']).out, /Nothing to change/);
      const restored = run('migrate-roles.js', ['--restore', file, '--apply']);
      assert.match(restored.out, /Restored 1 account/);
      assert.equal((await ctx.models.User.findById(fx.teachA._id)).role, 'instructor');
    });
    test('a student, an unknown email and an inactive instructor are not promoted', async () => {
      await reset();
      assert.equal(run('migrate-roles.js', ['--admin-email', fx.ana.email, '--apply']).code, 1);
      assert.equal(run('migrate-roles.js', ['--admin-email', 'nobody@example.test', '--apply']).code, 1);
      await ctx.models.User.updateOne({ _id: fx.teachA._id }, { $set: { status: 'inactive' } });
      assert.equal(run('migrate-roles.js', ['--admin-email', fx.teachA.email, '--apply']).code, 1);
      assert.equal(await ctx.models.User.countDocuments({ role: 'admin' }), 0);
    });
  });

  describe('remove-access-code', () => {
    test('dry run, apply (backup first), nothing to change the second time, restore; accounts and other settings stay', async () => {
      await reset();
      const db = mongoose.connection.db;
      await db.collection('instructorAccessCode').insertOne({ _id: 'active', hash: 'x'.repeat(20), createdAt: new Date() });
      await db.collection('systemSettings').replaceOne({ _id: 'system' }, { _id: 'system', registrationOpen: false }, { upsert: true });
      const users = await ctx.models.User.find().lean();
      const dry = run('remove-access-code.js', []);
      assert.match(dry.out, /dry run/i);
      assert.equal(await db.collection('instructorAccessCode').countDocuments(), 1);
      const done = run('remove-access-code.js', ['--apply']);
      const name = /Backup written: (\S+)/.exec(done.out)?.[1];
      assert.ok(name, done.out);
      const file = path.join(BACKUP_DIR, name);
      made.push(file);
      assert.equal(await db.collection('instructorAccessCode').countDocuments(), 0);
      const row = await db.collection('systemSettings').findOne({ _id: 'system' });
      assert.equal(row.requireInstructorApproval, true);
      assert.equal(row.registrationOpen, false, 'other settings stay');
      assert.deepEqual(await ctx.models.User.find().lean(), users, 'no account changed');
      assert.match(run('remove-access-code.js', ['--apply']).out, /Nothing to change/);
      assert.match(run('remove-access-code.js', ['--restore', file, '--apply']).out, /Restored/);
      assert.equal(await db.collection('instructorAccessCode').countDocuments(), 1);
      assert.equal((await db.collection('systemSettings').findOne({ _id: 'system' })).requireInstructorApproval, undefined);
    });
  });

  test('the planner is pure and masks emails', () => {
    assert.equal(maskEmail('maria@dorsu.edu.ph'), 'm***@dorsu.edu.ph');
    const plan = planRolesMigration([{ _id: 1, role: 'instructor', status: 'active', email: 'a@x.test', canEditCourseContent: true }], null);
    assert.equal(plan.changes.length, 0);
    assert.equal(plan.courseAccessInstructors, 1);
  });
});
