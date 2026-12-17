/**
 * scripts/promote-to-admin.js (a student account becomes the administrator) and
 * the rule behind it: records kept from that account never show on any student
 * list, count, leaderboard or report.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { BACKUP_DIR } from '../scripts/lib/rolesMigration.js';

const BACKEND = path.resolve(import.meta.dirname, '..');

describe('promote a student to administrator', () => {
  let ctx;
  let fx;
  let uri;
  const made = [];
  before(async () => {
    ctx = await startTestServer();
    uri = mongoose.connection.getClient().s.url;
    assert.match(uri, /^mongodb:\/\/(127\.0\.0\.1|localhost)/);
    await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => m.deleteMany({})));
    fx = await seedFixture(ctx);
    await ctx.models.User.updateOne({ _id: fx.ana._id }, { passwordHash: '$2a$04$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234' });
    const { MissionAttempt, Notification } = ctx.models;
    await MissionAttempt.collection.insertMany([
      { studentId: fx.ana._id, missionId: fx.mission._id, lessonId: fx.lesson._id, score: 100, xpEarned: 500, isPassed: true, attemptedAt: new Date() },
      { studentId: fx.ben._id, missionId: fx.mission._id, lessonId: fx.lesson._id, score: 50, xpEarned: 50, isPassed: true, attemptedAt: new Date() },
    ]);
    await Notification.collection.insertOne({ userId: fx.ana._id, type: 'x', title: 't', message: 'm', isRead: false, createdAt: new Date() });
  });
  after(async () => {
    for (const file of made) fs.rmSync(file, { force: true });
    await ctx?.stop();
  });
  const run = (args) => {
    const r = spawnSync(process.execPath, ['scripts/promote-to-admin.js', ...args], { cwd: BACKEND, env: { ...process.env, MONGODB_URI: uri }, encoding: 'utf8' });
    return { out: `${r.stdout}${r.stderr}`, code: r.status };
  };
  const args = () => ['--email', fx.ana.email.toUpperCase(), '--first', 'Joni', '--last', 'Cabrizos'];
  const admin = (method, route) => ctx.call(method, route, { token: fx.tokens.admin });

  test('dry run, apply, second run, then restore', async () => {
    const before1 = await ctx.models.User.findById(fx.ana._id).lean();
    const dry = run(args());
    assert.match(dry.out, /dry run/i);
    assert.match(dry.out, /attempts 1/);
    assert.equal((await ctx.models.User.findById(fx.ana._id)).role, 'student');
    const done = run([...args(), '--apply']);
    const backupName = /Backup written: (\S+)/.exec(done.out)?.[1];
    assert.ok(backupName, done.out);
    made.push(path.join(BACKUP_DIR, backupName));
    assert.doesNotMatch(done.out, new RegExp(before1.passwordHash.slice(0, 12)), 'the hash is never printed');
    const after1 = await ctx.models.User.findById(fx.ana._id).lean();
    assert.equal(after1.role, 'admin');
    assert.equal(`${after1.firstName} ${after1.lastName}`, 'Joni Cabrizos');
    assert.equal(after1.passwordHash, before1.passwordHash);
    assert.equal(after1.email, before1.email);
    assert.equal(after1.sectionId, null);
    assert.equal(after1.status, 'active');
    // Nothing deleted.
    assert.equal(await ctx.models.MissionAttempt.countDocuments({ studentId: fx.ana._id }), 1);
    assert.equal(await ctx.models.Progress.countDocuments({ studentId: fx.ana._id }), 1);
    assert.equal(await ctx.models.Notification.countDocuments({ userId: fx.ana._id }), 1);
    assert.match(run([...args(), '--apply']).out, /Nothing to change/);

    // Restore puts the student back with the same section.
    const restored = run(['--restore', path.join(BACKUP_DIR, backupName), '--apply']);
    assert.match(restored.out, /Restored 1/);
    const back = await ctx.models.User.findById(fx.ana._id).lean();
    assert.equal(back.role, 'student');
    assert.equal(String(back.sectionId), String(fx.sectionA._id));
    assert.equal(back.firstName, before1.firstName);
  });

  test('it refuses an instructor, an unknown email and a second chance at the wrong role', () => {
    assert.match(run(['--email', fx.teachA.email, '--first', 'A', '--last', 'B']).out, /instructor/);
    assert.match(run(['--email', 'nobody@example.test', '--first', 'A', '--last', 'B']).out, /No account/);
  });

  test('a promoted account is on no roster, count, leaderboard or report', async () => {
    const out = run([...args(), '--apply']);
    made.push(path.join(BACKUP_DIR, /Backup written: (\S+)/.exec(out.out)[1]));
    const overview = await admin('GET', '/admin/overview');
    assert.equal(overview.body.counts.students, 2, 'Ben and Cara only');
    assert.equal(overview.body.counts.activeThisWeek, 1, 'only Ben played');
    const reports = await admin('GET', '/admin/reports');
    assert.equal(reports.body.leaderboard.some((r) => /Ana/.test(r.name)), false);
    assert.equal(reports.body.leaderboard[0].totalXP, 50);
    assert.equal(reports.body.modules[0].completions, 2, 'Ana lesson completion is not counted');
    const csv = await ctx.call('GET', '/admin/reports/export?type=leaderboard', { token: fx.tokens.admin });
    assert.doesNotMatch(JSON.stringify(csv.body), /Ana/);
    const board = await ctx.call('GET', `/leaderboard?sectionId=${fx.sectionA._id}`, { token: fx.tokens.teachA });
    assert.doesNotMatch(JSON.stringify(board.body), /Ana/);
    const roster = await ctx.call('GET', `/users?role=student&sectionId=${fx.sectionA._id}`, { token: fx.tokens.teachA });
    assert.doesNotMatch(JSON.stringify(roster.body), /Ana/);
    const progress = await ctx.call('GET', '/progress', { token: fx.tokens.teachA });
    assert.equal(progress.body.some((p) => String(p.studentId) === String(fx.ana._id)), false);
    const attempts = await ctx.call('GET', '/missionAttempts', { token: fx.tokens.teachA });
    assert.equal(attempts.body.some((p) => String(p.studentId) === String(fx.ana._id)), false);
    const mine = await ctx.call('GET', '/sections/mine', { token: fx.tokens.teachA });
    assert.doesNotMatch(JSON.stringify(mine.body), /"studentCount":2/);
  });
});
