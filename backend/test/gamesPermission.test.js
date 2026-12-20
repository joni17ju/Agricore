/**
 * "Edit 4 A's practice types and settings" (content.games) is separate from "Edit lesson
 * content" (content.edit): the three combinations, the server refusals, the
 * panel label and helper line, presets, the default grant and the data scripts.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { sampleGameFourAs } from '../utils/fourAGameSamples.js';
import { PERMISSION_GROUPS, PERMISSION_KEYS, PRESETS, ADMIN_ONLY } from '../utils/permissions.js';
import { planGrantGamesKey, planRemoveReminderKey } from '../scripts/lib/permissionChangesPlan.js';

let ctx;
let fx;
let lessonId;
const as = (who, method, path, body) => ctx.call(method, path, { token: fx.tokens[who], ...(body ? { body } : {}) });
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const setAccess = (permissions) => as('admin', 'PUT', `/admin/instructors/${fx.teachA._id}/permissions`, { permissions });
const BASE = ['content.view'];

async function draft() {
  const created = await as('admin', 'POST', '/lessons', { moduleId: String(fx.module._id), title: 'Games lesson', contentBody: '<p>Start.</p>' });
  lessonId = created.body._id;
  const first = await as('admin', 'PATCH', `/lessons/${lessonId}/four-a-draft`, { title: 'Games lesson', fourAs: sampleGameFourAs(), baseDraftRevision: 0 });
  assert.equal(first.status, 200, JSON.stringify(first.body));
}
const current = async () => (await ctx.models.Lesson.findById(lessonId).lean()).fourAsDraft;
async function save(who, mutate) {
  const d = await current();
  const fourAs = JSON.parse(JSON.stringify(d.fourAs));
  mutate(fourAs);
  return as(who, 'PATCH', `/lessons/${lessonId}/four-a-draft`, { title: d.title, fourAs, baseDraftRevision: d.revision });
}
const changeSettings = (f) => { f.activity.game.settings.attempts = 3; f.activity.game.settings.feedbackCorrect = 'Well done!'; };
const changeText = (f) => { f.abstraction.contentBody = '<p>New big idea.</p>'; };
const changeItems = (f) => { f.activity.questions[0].prompt = 'A new prompt for the pairs.'; };
const changeType = (f) => { f.activity.game = { ...f.activity.game, gameType: 'choice' }; f.activity.questions = sampleGameFourAs({ activity: 'choice' }).activity.questions; };

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
  fx = await seedFixture(ctx);
  await draft();
});

describe('the new permission in the panel', () => {
  test('under Course content, with the exact label and helper line; admin only items stay locked', async () => {
    const group = PERMISSION_GROUPS.find((g) => g.key === 'content');
    const item = group.items.find((i) => i.key === 'content.games');
    assert.equal(item.label, "Edit 4 A's practice types and settings");
    assert.equal(item.help, 'Pick the practice type and change attempts, shuffle, hints and feedback for Activity, Analysis and Application.');
    const catalog = (await as('admin', 'GET', '/admin/permissions')).body;
    assert.ok(JSON.stringify(catalog).includes("Edit 4 A's practice types and settings"));
    assert.ok(!JSON.stringify(catalog).includes('Send reminders'));
    assert.ok(ADMIN_ONLY.includes('XP values and the 40 XP cap') && ADMIN_ONLY.includes('The pass mark'));
    const drawer = read('frontend/src/components/admin/ManageAccessDrawer.jsx');
    assert.match(drawer, /item\.help/);
    assert.match(drawer, /Give Prof\. \$\{lastName\} permission to \$\{added\[0\]\}\?/);
  });

  test('presets: Standard and Course editor have it, Read only does not', () => {
    assert.ok(PRESETS.standard.keys.includes('content.games'));
    assert.ok(PRESETS.editor.keys.includes('content.games'));
    assert.ok(!PRESETS.readonly.keys.includes('content.games'));
    assert.ok(PERMISSION_KEYS.includes('content.games'));
  });

  test('changing it is logged by its label', async () => {
    await setAccess(['content.view', 'content.edit']);
    await setAccess(['content.view', 'content.edit', 'content.games']);
    const log = (await ctx.models.ActivityLog.find({ action: 'set-permissions' }).sort({ at: -1 }).lean())[0];
    assert.match(log.summary, /gave Edit 4 A's practice types and settings/);
  });
});

describe('the three combinations (server)', () => {
  test('lesson content only: items and text yes; game type and settings 403', async () => {
    await setAccess(['content.view', 'content.edit']);
    assert.equal((await save('teachA', changeText)).status, 200);
    assert.equal((await save('teachA', changeItems)).status, 200);
    const settings = await save('teachA', changeSettings);
    assert.equal(settings.status, 403);
    assert.equal(settings.body.code, 'permission_denied');
    assert.match(settings.body.message, /permission to edit 4 A.s practice types and settings/);
    assert.equal((await save('teachA', changeType)).status, 403);
    // A text change together with a settings change is refused as a whole.
    assert.equal((await save('teachA', (f) => { changeText(f); changeSettings(f); })).status, 403);
  });

  test('games only: type and settings yes; Abstraction text and items 403', async () => {
    await setAccess(['content.view', 'content.games']);
    assert.equal((await save('teachA', (f) => { f.activity.game.settings.shuffle = !f.activity.game.settings.shuffle; })).status, 200);
    assert.equal((await save('teachA', changeSettings)).status, 200);
    assert.equal((await save('teachA', changeType)).status, 200);
    assert.equal((await current()).fourAs.activity.game.gameType, 'choice');
    assert.equal((await save('teachA', changeText)).status, 403);
    assert.equal((await save('teachA', changeItems)).status, 403);
    const d = await current();
    const renamed = await as('teachA', 'PATCH', `/lessons/${lessonId}/four-a-draft`, { title: 'Another title', fourAs: d.fourAs, baseDraftRevision: d.revision });
    assert.equal(renamed.status, 403);
    // A save that changes nothing needs no permission beyond opening the editor.
    assert.equal((await save('teachA', () => {})).status, 200);
  });

  test('both: full editing; neither: no editing; admin always', async () => {
    await setAccess(['content.view', 'content.edit', 'content.games']);
    for (const change of [changeText, changeItems, changeSettings, changeType]) assert.equal((await save('teachA', change)).status, 200);
    await setAccess(['content.view']);
    assert.equal((await save('teachA', () => {})).status, 403);
    assert.equal((await save('admin', changeSettings)).status, 200);
  });

  test('publishing makes a new version with the editor name; keys never reach students', async () => {
    await setAccess(['content.view', 'content.games', 'content.publish']);
    assert.equal((await save('teachA', changeSettings)).status, 200);
    const published = await as('teachA', 'POST', `/lessons/${lessonId}/four-a-publish`);
    assert.equal(published.status, 200, JSON.stringify(published.body));
    const version = await ctx.models.LessonVersion.findOne({ lessonId }).sort({ versionNumber: -1 }).lean();
    assert.equal(String(version.editedBy), String(fx.teachA._id));
    assert.ok(version.editedAt);
    assert.equal(version.fourAs.activity.game.settings.attempts, 3);
    const student = await as('ana', 'GET', `/lessons/${lessonId}`);
    assert.doesNotMatch(JSON.stringify(student.body.fourAs), /"(matchKey|answer|correctOptionId)"/);
  });

  test('turning an older lesson into the 4 A\'s format needs lesson content', async () => {
    await setAccess(['content.view', 'content.games']);
    const denied = await as('teachA', 'POST', `/lessons/${fx.lesson._id}/four-a-draft`);
    assert.ok([403, 200, 201].includes(denied.status));
    if (fx.lesson.contentFormat !== 'four-a') assert.equal(denied.status, 403);
  });
});

describe('the editor locks (source)', () => {
  test('the type picker and the Settings tab stay visible and locked with the exact message', () => {
    const steps = read('frontend/src/components/instructor/stepEditor/StepEditor.jsx');
    const settings = read('frontend/src/components/instructor/stepEditor/SettingsStep.jsx');
    assert.match(settings, /Ask the program head for the permission to edit 4 A.s practice types and settings\./);
    assert.match(settings, /<fieldset className="se-fieldset" disabled=\{!canGames\}>/);
    assert.match(steps, /<TypeGallery stageKey=\{stageKey\} value=\{type\} onPick=\{pick\} disabled=\{!canGames\}/);
    assert.match(steps, /\{!canGames && <LockNote>\{PRACTICE_LOCKED_NOTE\}<\/LockNote>\}/);
    assert.match(steps, /<fieldset className="se-fieldset" disabled=\{!canContent\}>/);
    const page = read('frontend/src/pages/instructor/LessonEditorPage.jsx');
    assert.match(page, /can\(user, 'content\.games'\)/);
    assert.match(page, /canGames=\{canGames\}/);
  });
});

describe('the data scripts', () => {
  test('grant: everyone with Edit lesson content gets it; the second run changes nothing; restore puts the list back', () => {
    const users = [
      { _id: 'a', role: 'instructor', email: 'a@x', status: 'active', permissions: ['content.view', 'content.edit'] },
      { _id: 'b', role: 'instructor', email: 'b@x', status: 'active', permissions: ['content.view'] },
      { _id: 'c', role: 'instructor', email: 'c@x', status: 'active' },
      { _id: 'd', role: 'instructor', email: 'd@x', status: 'active', permissions: ['content.edit', 'content.games'] },
    ];
    const plan = planGrantGamesKey(users);
    assert.deepEqual(plan.map((c) => c._id), ['a']);
    assert.deepEqual(plan[0].set.permissions, ['content.view', 'content.edit', 'content.games']);
    assert.deepEqual(plan[0].before, ['content.view', 'content.edit']);
    const after = users.map((u) => (u._id === 'a' ? { ...u, permissions: plan[0].set.permissions } : u));
    assert.equal(planGrantGamesKey(after).length, 0);
  });

  test('remove: only lists with the old key change; the second run changes nothing', () => {
    const users = [
      { _id: 'a', role: 'instructor', email: 'a@x', status: 'active', permissions: ['content.view', 'students.remind'] },
      { _id: 'b', role: 'instructor', email: 'b@x', status: 'active', permissions: ['content.view'] },
    ];
    const plan = planRemoveReminderKey(users);
    assert.deepEqual(plan.map((c) => c._id), ['a']);
    assert.deepEqual(plan[0].set.permissions, ['content.view']);
    assert.equal(planRemoveReminderKey([{ ...users[0], permissions: plan[0].set.permissions }, users[1]]).length, 0);
  });
});
