/**
 * scripts/grant-instructor-permissions.js: one account, named keys. Unknown
 * keys refused, dry run, backup, a second run that changes nothing, restore,
 * a masked email and nothing secret in the output or the backup. Then the
 * Manage access drawer shows both boxes ticked.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { CHROME, FRONTEND, openPage } from './browserPage.js';
import { seedFixture, startTestServer } from './helpers.js';
import { PRESETS } from '../utils/permissions.js';
import { planUndo, shortEmail } from '../scripts/lib/grantPermissionsPlan.js';

const KEYS = ['editMissionContent', 'content.games'];
const LABELS = ['Edit mission content', "Edit 4 A's practice types and settings"];
const SCRIPT = fileURLToPath(new URL('../scripts/grant-instructor-permissions.js', import.meta.url));

test('the email is masked', () => {
  assert.equal(shortEmail('c.reyes@dorsu.edu.ph'), 'c.r***@dorsu.edu.ph');
  assert.equal(shortEmail('ana@dorsu.edu.ph'), 'a***@dorsu.edu.ph');
  assert.equal(shortEmail('nothing'), '***');
});

describe('the script', () => {
  let ctx;
  let fx;
  let uri;
  let teacher;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agricore-grant-'));
  const EMAIL = 'c.reyes@class.agricore.local';
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, MONGODB_URI: uri, DOTENV_CONFIG_PATH: path.join(dir, 'none') } });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const grant = (...more) => run('--email', EMAIL, '--keys', KEYS.join(','), ...more);
  const stored = async () => (await ctx.models.User.findById(teacher._id).lean()).permissions;
  const old = PRESETS.standard.keys.filter((key) => !KEYS.includes(key));

  before(async () => {
    ctx = await startTestServer();
    fx = await seedFixture(ctx);
    const { connection } = (await import('mongoose')).default;
    uri = `mongodb://${connection.host}:${connection.port}/${connection.name}?directConnection=true`;
    teacher = await ctx.models.User.create({ role: 'instructor', firstName: 'Carmela', lastName: 'Reyes', email: EMAIL, passwordHash: 'very-secret-hash', permissions: old });
  });
  after(async () => {
    await ctx?.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('refuses unknown keys, a missing email, an unknown account and a student', async () => {
    const bad = run('--email', EMAIL, '--keys', 'editMissionContent,content.everything', '--apply');
    assert.equal(bad.status, 1);
    assert.match(bad.out, /Unknown permission key\(s\): content\.everything\. Nothing was changed/);
    assert.equal(run('--keys', KEYS[0], '--apply').status, 1);
    assert.match(run('--email', 'x.nobody@class.agricore.local', '--keys', KEYS[0], '--apply').out, /No instructor account for x\.n\*\*\*@class/);
    const student = await ctx.models.User.findOne({ role: 'student' }).lean();
    assert.equal(run('--email', student.email, '--keys', KEYS[0], '--apply').status, 1);
    assert.deepEqual(await stored(), old);
  });

  test('dry run, apply with a backup, second run, nothing secret printed', async () => {
    assert.match(run('--email', EMAIL, '--keys', ...KEYS).out, /To give: content\.games, editMissionContent/, 'keys split by PowerShell still count');
    const dry = grant();
    assert.equal(dry.status, 0, dry.out);
    assert.match(dry.out, /To give: content\.games, editMissionContent/);
    assert.match(dry.out, /Dry run: nothing was changed/);
    assert.deepEqual(await stored(), old);

    const done = grant('--apply');
    assert.equal(done.status, 0, done.out);
    assert.deepEqual([...(await stored())].sort(), [...old, ...KEYS].sort());
    const again = grant('--apply');
    assert.match(again.out, /Nothing to change\./);

    const file = path.join(dir, /Backup: (\S+)/.exec(done.out)[1]);
    for (const text of [dry.out, done.out, again.out, fs.readFileSync(file, 'utf8')]) {
      assert.doesNotMatch(text, /very-secret-hash|passwordHash|mongodb:|c\.reyes@/);
    }
    assert.match(done.out, /c\.r\*\*\*@class\.agricore\.local/);
  });

  test('Manage instructors shows both boxes ticked', { skip: !CHROME }, async () => {
    const list = await ctx.call('GET', '/admin/instructors', { token: fx.tokens.admin });
    const people = Array.isArray(list.body) ? list.body : list.body.instructors ?? list.body.items;
    const person = people.find((p) => p.email === EMAIL);
    const catalog = (await ctx.call('GET', '/admin/permissions', { token: fx.tokens.admin })).body;
    const SRC = `${FRONTEND.replace(/\\/g, '/')}/src`;
    const page = await openPage('grant-access', `import { createRoot } from 'react-dom/client';
import { ToastProvider } from '${SRC}/context/ToastContext.jsx';
import ManageAccessDrawer from '${SRC}/components/admin/ManageAccessDrawer.jsx';
const root = createRoot(document.getElementById('root'));
window.show = (person, catalog) => root.render(<ToastProvider><ManageAccessDrawer person={person} catalog={catalog} onClose={() => {}} /></ToastProvider>);
`);
    try {
      const tab = await page.tab({ width: 1366 });
      await tab.evaluate((p, c) => window.show(p, c), person, catalog);
      await tab.waitForSelector('.access-check');
      const ticked = await tab.$$eval('.access-check', (rows) => rows.filter((r) => r.querySelector('input').checked).map((r) => r.querySelector('span').firstChild.textContent));
      for (const label of LABELS) assert.ok(ticked.includes(label), `${label} in ${ticked}`);
    } finally {
      await page.browser.close();
    }
  });

  test('restore: dry run first, then the old list; an account without a list gets none again', async () => {
    const file = path.join('backups', fs.readdirSync(path.join(dir, 'backups'))[0]);
    assert.match(run('--restore', file).out, /back to the list from before[\s\S]*Dry run/);
    assert.match(run('--restore', file, '--apply').out, /Restored 1 account/);
    assert.deepEqual(await stored(), old);
    assert.match(run('--restore', file, '--apply').out, /Nothing to change/);
    assert.equal(run('--restore', 'backups/none.json', '--apply').status, 1);
    // No stored list means the standard set, which has both keys already.
    await ctx.models.User.updateOne({ _id: teacher._id }, { $unset: { permissions: 1 } });
    assert.match(grant('--apply').out, /Nothing to change/);
    assert.equal(await stored(), undefined);
  });

  test('restore after an administrator changed the list takes out only the given keys', () => {
    const row = { before: ['content.view'], after: ['content.view', 'content.games'], added: ['content.games'] };
    assert.deepEqual(planUndo({ permissions: ['content.view', 'content.games', 'students.view'] }, row), { permissions: ['content.view', 'students.view'], changedSince: true });
    assert.equal(planUndo({ permissions: ['students.view'] }, row), null);
  });
});
