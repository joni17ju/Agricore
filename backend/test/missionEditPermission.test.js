/**
 * The "Edit mission content" permission (editMissionContent): where it shows in Manage instructors,
 * the presets, and the script that gives it to Standard instructor and Course editor accounts
 * (dry run, --apply with a backup, a second run that changes nothing, --restore).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { PERMISSION_GROUPS, PRESETS, permissionsOf, presetOf } from '../utils/permissions.js';
import { planGrantMissionContentKey } from '../scripts/lib/permissionChangesPlan.js';

const KEY = 'editMissionContent';
const SCRIPT = fileURLToPath(new URL('../scripts/add-mission-edit-permission.js', import.meta.url));
/** A list as it was stored before the key: the old mission key in its place. */
const without = (keys) => keys.map((k) => (k === KEY ? 'content.missions' : k));

describe('the Edit mission content permission', () => {
  test('in the Course content group, with its label and helper line', () => {
    const course = PERMISSION_GROUPS.find((g) => g.key === 'content');
    const item = course.items.find((i) => i.key === KEY);
    assert.equal(item.label, 'Edit mission content');
    assert.equal(item.help, 'Change the texts, pictures and XP rewards of the mission games. The game rules cannot be changed here.');
  });

  test('presets: on for Standard instructor and Course editor, off for Read only; admin always has it', () => {
    assert.ok(PRESETS.standard.keys.includes(KEY));
    assert.ok(PRESETS.editor.keys.includes(KEY));
    assert.ok(!PRESETS.readonly.keys.includes(KEY));
    assert.ok(permissionsOf({ role: 'admin' }).includes(KEY));
    assert.ok(permissionsOf({ role: 'instructor' }).includes(KEY), 'no stored list: the standard set');
    assert.ok(!permissionsOf({ role: 'student' }).includes(KEY));
  });

  test('the plan: only old Standard and Course editor lists get it', () => {
    const users = [
      { _id: 'std', role: 'instructor', email: 's@x', status: 'active', permissions: without(PRESETS.standard.keys) },
      { _id: 'ed', role: 'instructor', email: 'e@x', status: 'active', permissions: without(PRESETS.editor.keys) },
      { _id: 'ro', role: 'instructor', email: 'r@x', status: 'active', permissions: PRESETS.readonly.keys },
      { _id: 'cu', role: 'instructor', email: 'c@x', status: 'active', permissions: ['content.view', 'students.view'] },
      { _id: 'chosen', role: 'instructor', email: 'x@x', status: 'active', permissions: PRESETS.standard.keys.filter((k) => k !== KEY) },
      { _id: 'none', role: 'instructor', email: 'n@x', status: 'active' },
      { _id: 'has', role: 'instructor', email: 'h@x', status: 'active', permissions: PRESETS.standard.keys },
    ];
    const plan = planGrantMissionContentKey(users);
    assert.deepEqual(plan.map((c) => c._id), ['std', 'ed']);
    assert.equal(presetOf(plan[0].set.permissions), 'standard');
    assert.equal(presetOf(plan[1].set.permissions), 'editor');
    const after = users.map((u) => plan.find((c) => c._id === u._id) ? { ...u, permissions: plan.find((c) => c._id === u._id).set.permissions } : u);
    assert.equal(planGrantMissionContentKey(after).length, 0);
  });
});

describe('Manage instructors and the script', () => {
  let ctx;
  let fx;
  let uri;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agricore-mission-perm-'));
  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx);
    const { connection } = (await import('mongoose')).default;
    uri = `mongodb://${connection.host}:${connection.port}/${connection.name}?directConnection=true`;
  });
  after(async () => {
    await ctx?.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, env: { ...process.env, MONGODB_URI: uri }, encoding: 'utf8' });

  test('the permission list from the server shows the new item and presets', async () => {
    const res = await ctx.call('GET', '/admin/permissions', { token: fx.tokens.admin });
    assert.equal(res.status, 200);
    assert.ok(JSON.stringify(res.body).includes('Edit mission content'));
  });

  test('dry run, apply with a backup, second run, restore', async () => {
    const { User } = ctx.models;
    await User.updateOne({ _id: fx.teachA._id }, { $set: { permissions: without(PRESETS.standard.keys) } });
    const ro = await User.create({ role: 'instructor', firstName: 'Read', lastName: 'Only', email: 'ro@class.agricore.local', passwordHash: 'x', permissions: PRESETS.readonly.keys });

    const dry = run();
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /To get the Edit mission content permission: 1\./);
    assert.match(dry.stdout, /Dry run: nothing was changed/);
    assert.ok(!(await User.findById(fx.teachA._id).lean()).permissions.includes(KEY));

    const applied = run('--apply');
    assert.equal(applied.status, 0, applied.stderr);
    const backup = /Backup: (\S+)/.exec(applied.stdout)[1];
    assert.ok(fs.existsSync(path.join(dir, backup)));
    assert.ok((await User.findById(fx.teachA._id).lean()).permissions.includes(KEY));
    assert.ok(!(await User.findById(ro._id).lean()).permissions.includes(KEY), 'Read only is not changed');

    assert.match(run().stdout, /Nothing to change\./);

    const restored = run('--restore', backup, '--apply');
    assert.equal(restored.status, 0, restored.stderr);
    assert.ok(!(await User.findById(fx.teachA._id).lean()).permissions.includes(KEY));
  });

  test('the activity log filter: published, restored, reset and XP changes', async () => {
    const { ActivityLog } = ctx.models;
    const kinds = ['missionPublish', 'missionRestore', 'missionReset', 'missionXp'];
    await ActivityLog.create([...kinds.map((action) => ({ entityType: 'mission', entityTitle: 'Level', action, summary: action })), { entityType: 'lesson', entityTitle: 'Lesson', action: 'edit', summary: 'edit' }]);
    const list = async (type) => (await ctx.call('GET', `/admin/activity?type=${type}`, { token: fx.tokens.admin })).body.map((r) => r.summary);
    for (const kind of kinds) assert.deepEqual(await list(kind), [kind]);
    assert.deepEqual((await list('mission')).sort(), [...kinds].sort());
    const page = fs.readFileSync(fileURLToPath(new URL('../../frontend/src/pages/admin/AdminActivityPage.jsx', import.meta.url)), 'utf8');
    for (const kind of kinds) assert.ok(page.includes(`value: '${kind}'`), kind);
    assert.equal((await ctx.call('GET', '/admin/activity?type=missionXp', { token: fx.tokens.teachA })).status, 403);
  });
});
