/**
 * Version history and the activity log for lessons and modules
 * (utils/contentHistory.js): every write path makes a version and a log
 * entry, the original never changes, every save is a new version, restore makes
 * a new version, archive and unarchive keep everything, permissions, the
 * baseline install is idempotent, and the log holds no content or secrets.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { withArchived } from '../models/archivable.js';
import { MERGE_WINDOW_MS } from '../utils/contentHistory.js';
import { applyHistory, planHistory } from '../scripts/lib/historyInstall.js';
import { csvCell } from '../controllers/activityLog.controller.js';

let ctx;
let fx;
let other;
let otherToken;
let courseEditor;
let courseEditorToken;

before(async () => {
  ctx = await startTestServer();
});
after(async () => {
  await ctx?.stop();
});
beforeEach(async () => {
  await Promise.all(Object.values(ctx.models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  fx = await seedFixture(ctx);
  other = await ctx.models.User.create({ role: 'instructor', firstName: 'No', lastName: 'Edit', email: 'noedit@example.test', passwordHash: 'x', canEditCourseContent: false });
  otherToken = ctx.issueToken(other);
  courseEditor = await ctx.models.User.create({ role: 'admin', firstName: 'Ada', lastName: 'Editor', email: 'editor@example.test', passwordHash: 'x' });
  courseEditorToken = ctx.issueToken(courseEditor);
});

const T = () => fx.tokens.admin;
const versions = (lessonId = fx.lesson._id) => ctx.models.LessonVersion.find({ lessonId }).sort({ versionNumber: 1 }).lean();
const logs = (filter = {}) => ctx.models.ActivityLog.find(filter).sort({ at: 1 }).lean();
const editLesson = (body, token = T(), id = fx.lesson._id) => ctx.call('PATCH', `/lessons/${id}`, { token, body });
const completeStages = () => Object.fromEntries(['activity', 'analysis', 'abstraction', 'application'].map((key) => [
  key,
  {
    contentBody: `<p>${key} lesson content</p>`,
    interaction: key === 'analysis'
      ? { type: 'reflection', prompt: 'What evidence matters?', reflectionGuidance: 'Compare the evidence before deciding.' }
      : {
          type: key === 'application' ? 'scenario' : 'choice',
          prompt: `Check ${key}`,
          options: [{ id: 'right', text: 'Correct' }, { id: 'wrong', text: 'Try again' }],
          correctOptionId: 'right',
          feedbackCorrect: 'Correct.',
          feedbackIncorrect: 'Review the stage and try again.',
        },
  },
]));
/** Moves every version and log entry back in time, as if the last save was long ago. */
const ageHistory = (ms = MERGE_WINDOW_MS + 1000) => Promise.all([
  ctx.models.LessonVersion.collection.updateMany({}, [{ $set: { editedAt: { $subtract: ['$editedAt', ms] } } }]),
  ctx.models.ModuleVersion.collection.updateMany({}, [{ $set: { editedAt: { $subtract: ['$editedAt', ms] } } }]),
  ctx.models.ActivityLog.collection.updateMany({}, [{ $set: { at: { $subtract: ['$at', ms] } } }]),
]);

test('published curriculum and student records survive learning content edits', async () => {
  const { Lesson, MissionAttempt, ModuleVersion, Progress, SyllabusVersion, Term } = ctx.models;
  const otherLesson = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Second required topic' });
  const syllabus = await SyllabusVersion.create({
    versionNumber: 1, status: 'current', title: 'Published curriculum', pdfFileId: fx.module._id,
    mapping: [{ moduleId: fx.module._id, lessonIds: [fx.lesson._id, otherLesson._id] }],
  });
  const term = await Term.create({ name: 'Test batch', syllabusVersionId: syllabus._id });
  const attempt = await MissionAttempt.create({ studentId: fx.ana._id, missionId: fx.mission._id, score: 90, xpEarned: 90, timeSpentSeconds: 30, isPassed: true });
  const progress = await Progress.find().sort({ _id: 1 }).lean();
  const original = await SyllabusVersion.findById(syllabus._id).lean();
  const modulePath = `/modules/${fx.module._id}`;
  assert.equal((await editLesson({ contentBody: '<p>New explanation</p>' }, fx.tokens.ana)).status, 403);
  assert.equal((await ctx.call('PATCH', modulePath, { token: fx.tokens.ana, body: { description: 'New overview' } })).status, 403);
  assert.equal((await editLesson({ contentBody: '<p>New explanation</p>' })).status, 200);
  assert.equal((await ctx.call('PATCH', modulePath, { token: T(), body: { description: 'New overview' } })).status, 200);
  const records = await ModuleVersion.find({ moduleId: fx.module._id }).sort({ versionNumber: 1 }).lean();
  assert.deepEqual(records.map((row) => row.description), [null, 'New overview']);
  assert.equal((await versions()).at(-1).editorName, 'Admin Tester');
  assert.equal((await ctx.call('DELETE', `/lessons/${fx.lesson._id}`, { token: T() })).status, 409);
  assert.equal((await ctx.call('DELETE', modulePath, { token: T() })).status, 409);
  assert.equal((await ctx.call('PATCH', '/lessons/reorder', { token: T(), body: {
    moduleId: fx.module._id, lessonIds: [otherLesson._id, fx.lesson._id],
  } })).status, 409);
  assert.deepEqual(await SyllabusVersion.findById(syllabus._id).lean(), original);
  assert.equal(await SyllabusVersion.countDocuments(), 1);
  assert.equal(String((await Term.findById(term._id)).syllabusVersionId), String(syllabus._id));
  assert.deepEqual(await Progress.find().sort({ _id: 1 }).lean(), progress);
  assert.equal((await MissionAttempt.findById(attempt._id)).score, 90);
});

describe('lesson versions', () => {
  test('a new lesson stays a private 4 A’s draft until it is published into version 1', async () => {
    const r = await ctx.call('POST', '/lessons', { token: T(), body: { moduleId: String(fx.module._id), title: 'New one', contentBody: '<p>Hello</p>' } });
    assert.equal(r.status, 201);
    assert.equal(r.body.contentFormat, 'four-a');
    assert.equal(r.body.isPublished, false);
    assert.equal((await versions(r.body._id)).length, 0);
    const updated = await ctx.call('PATCH', `/lessons/${r.body._id}/four-a-draft`, {
      token: T(),
      body: { title: 'New one', fourAs: completeStages(), baseDraftRevision: 0 },
    });
    assert.equal(updated.status, 200);
    const published = await ctx.call('POST', `/lessons/${r.body._id}/four-a-publish`, { token: T() });
    assert.equal(published.status, 200);
    const [v1] = await versions(r.body._id);
    assert.deepEqual([v1.versionNumber, v1.changeType, v1.isOriginal, v1.editorName, v1.contentFormat, v1.fourAs.activity.contentBody], [1, 'created', true, 'Admin Tester', 'four-a', '<p>activity lesson content</p>']);
    const [log] = await logs({ entityId: v1.lessonId });
    assert.deepEqual([log.action, log.entityType, log.actorName, log.actorRole], ['create', 'lesson', 'Admin Tester', 'admin']);
  });

  test('editing a lesson made before history first saves the original, then the edit', async () => {
    const r = await editLesson({ title: 'Renamed', contentBody: '<p>New text</p>' });
    assert.equal(r.status, 200);
    const list = await versions();
    assert.deepEqual(list.map((v) => [v.versionNumber, v.changeType, v.isOriginal]), [[1, 'baseline', true], [2, 'edited', false]]);
    assert.equal(list[0].title, 'Test lesson');
    assert.equal(list[1].title, 'Renamed');
    const [log] = await logs({ action: 'edit' });
    assert.deepEqual(log.changedFields.sort(), ['content', 'title']);
  });

  test('a save that changes nothing makes no version', async () => {
    await editLesson({ title: 'Test lesson' });
    assert.equal((await versions()).length, 0);
  });

  test('every save adds a new version with an automatic summary; a typed note is ignored; nothing is overwritten', async () => {
    await editLesson({ contentBody: '<p>One</p>', changeNote: '  Fixed a typo  ' });
    await editLesson({ contentBody: '<p>Two</p>', title: 'A new title' });
    await editLesson({ theme: 'meadow' });
    const list = await versions();
    assert.deepEqual(list.map((v) => v.versionNumber), [1, 2, 3, 4]);
    assert.deepEqual(list.map((v) => v.contentBody).slice(1, 3), ['<p>One</p>', '<p>Two</p>']);
    assert.equal(list[1].changeNote, 'Edited the lesson text', 'the "What did you change?" note is no longer taken');
    assert.equal(list[2].changeNote, 'Edited the title and the lesson text');
    assert.equal(list[3].changeNote, 'Edited the theme');
    assert.ok(list.slice(1).every((v) => v.editorName && v.editedAt), 'each version keeps the editor name and time');
    assert.equal((await logs({ action: 'edit' })).length, 3);
  });

  test('a save based on an old version is refused with who changed it', async () => {
    await editLesson({ contentBody: '<p>One</p>' });
    await editLesson({ contentBody: '<p>Course editor</p>' }, courseEditorToken);
    const r = await editLesson({ contentBody: '<p>Mine</p>', baseVersion: 2 });
    assert.equal(r.status, 409);
    assert.equal(r.body.code, 'edit_conflict');
    assert.match(r.body.message, /^This lesson was changed by Ada Editor at .+. Reload to see it.$/);
    assert.equal((await versions()).at(-1).contentBody, '<p>Course editor</p>');
    assert.equal((await editLesson({ contentBody: '<p>Mine</p>', baseVersion: 3 })).status, 200);
  });

  test('restore makes a NEW version; the original never changes after many edits and restores', async () => {
    for (let i = 0; i < 4; i += 1) {
      await editLesson({ contentBody: `<p>Edit ${i}</p>` });
      await ageHistory();
    }
    const original = (await versions())[0];
    const r = await ctx.call('POST', `/lessons/${fx.lesson._id}/versions/1/restore`, { token: T() });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    let list = await versions();
    const last = list.at(-1);
    assert.deepEqual([last.changeType, last.changeNote, last.contentBody], ['restored', 'Restored version 1', original.contentBody]);
    // An edit right after a restore is a new version, not merged into the restore.
    await editLesson({ contentBody: '<p>After restore</p>' });
    list = await versions();
    assert.equal(list.at(-1).changeType, 'edited');
    assert.equal(list.at(-2).changeType, 'restored');
    // The original is exactly as it was, and cannot be changed or removed even directly.
    await ctx.models.LessonVersion.updateOne({ _id: original._id }, { $set: { title: 'Hacked' } });
    await ctx.models.LessonVersion.deleteOne({ _id: original._id });
    assert.deepEqual(await ctx.models.LessonVersion.findById(original._id).lean(), original);
    assert.ok((await logs({ action: 'restore' })).length === 1);
  });

  test('version list is light, a version opens in full, and unknown numbers are 404', async () => {
    await editLesson({ contentBody: '<p>Body</p>' });
    const list = await ctx.call('GET', `/lessons/${fx.lesson._id}/versions`, { token: T() });
    assert.equal(list.status, 200);
    assert.equal(list.body.versions.length, 2);
    assert.ok(!('contentBody' in list.body.versions[0]));
    const one = await ctx.call('GET', `/lessons/${fx.lesson._id}/versions/2`, { token: T() });
    assert.equal(one.body.contentBody, '<p>Body</p>');
    assert.equal((await ctx.call('GET', `/lessons/${fx.lesson._id}/versions/9`, { token: T() })).status, 404);
  });
});

describe('archive instead of delete', () => {
  test('a lesson is archived: hidden from students and counts, data kept, then brought back', async () => {
    const second = await ctx.models.Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Second' });
    await ctx.models.Progress.create({ studentId: fx.ana._id, lessonId: fx.lesson._id, status: 'in_progress' }).catch(() => null);
    const r = await ctx.call('DELETE', `/lessons/${fx.lesson._id}`, { token: T() });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.archived, true);
    // Students no longer see it, and the other lesson is now number 1.
    const seen = await ctx.call('GET', '/lessons', { token: fx.tokens.ana });
    assert.deepEqual(seen.body.map((l) => l.title), ['Second']);
    assert.equal((await ctx.models.Lesson.findById(second._id).lean()).lessonNumber, 1);
    assert.equal(await ctx.models.Lesson.countDocuments({ moduleId: fx.module._id }), 1);
    assert.equal((await ctx.call('GET', `/lessons/${fx.lesson._id}`, { token: fx.tokens.ana })).status, 404);
    // Nothing was deleted: the lesson, its mission and history are kept.
    const kept = await ctx.models.Lesson.findOne({ _id: fx.lesson._id }).setOptions(withArchived).lean();
    assert.equal(kept.isArchived, true);
    assert.equal(kept.archivedNumber, 1);
    assert.equal(await ctx.models.Mission.countDocuments({ lessonId: fx.lesson._id }), 1);
    const archived = await ctx.call('GET', `/lessons/archived?moduleId=${fx.module._id}`, { token: T() });
    assert.deepEqual(archived.body.map((l) => l.title), ['Test lesson']);
    // History still opens for an archived lesson.
    assert.equal((await ctx.call('GET', `/lessons/${fx.lesson._id}/versions`, { token: T() })).status, 200);
    // Back again, at the end.
    const back = await ctx.call('POST', `/lessons/${fx.lesson._id}/unarchive`, { token: T() });
    assert.equal(back.status, 200);
    assert.equal(back.body.lessonNumber, 2);
    assert.deepEqual((await logs({ entityId: fx.lesson._id })).map((l) => l.action), ['archive', 'unarchive']);
  });

  test('a module is archived only when it has no live lessons, and can be brought back', async () => {
    const blocked = await ctx.call('DELETE', `/modules/${fx.module._id}`, { token: T() });
    assert.equal(blocked.status, 409);
    const extra = await ctx.call('POST', '/modules', { token: T(), body: { title: 'Extra', gameType: 'decision-making' } });
    assert.equal(extra.status, 201);
    assert.equal((await ctx.models.ModuleVersion.find({ moduleId: extra.body._id }).lean())[0].isOriginal, true);
    const r = await ctx.call('DELETE', `/modules/${extra.body._id}`, { token: T() });
    assert.equal(r.status, 200);
    assert.deepEqual((await ctx.call('GET', '/modules', { token: fx.tokens.ana })).body.map((m) => m.title), ['Test module']);
    assert.equal((await ctx.call('GET', '/modules/archived', { token: T() })).body.length, 1);
    const back = await ctx.call('POST', `/modules/${extra.body._id}/unarchive`, { token: T() });
    assert.equal(back.body.moduleNumber, 2);
  });

  test('module edits and restores make versions; cover changes are listed as "cover"', async () => {
    await ctx.call('PATCH', `/modules/${fx.module._id}`, { token: T(), body: { title: 'Pests' } });
    await ageHistory();
    await ctx.call('PATCH', `/modules/${fx.module._id}`, { token: T(), body: { coverImage: '/images/c.webp' } });
    const list = await ctx.models.ModuleVersion.find({ moduleId: fx.module._id }).sort({ versionNumber: 1 }).lean();
    assert.deepEqual(list.map((v) => v.changeType), ['baseline', 'edited', 'edited']);
    assert.deepEqual((await logs({ entityType: 'module', action: 'edit' })).map((l) => l.changedFields), [['title'], ['cover']]);
    const r = await ctx.call('POST', `/modules/${fx.module._id}/versions/1/restore`, { token: T() });
    assert.equal(r.body.module.title, 'Test module');
    assert.equal(r.body.module.coverImage, null);
  });
});

describe('missions are archived, never deleted', () => {
  test('delete archives the level, keeps attempts, logs it, and restore brings it back', async () => {
    const id = String(fx.mission._id);
    await ctx.models.MissionAttempt.create({ missionId: fx.mission._id, studentId: fx.ana._id, score: 80, passed: true }).catch(() => null);
    const attemptsBefore = await ctx.models.MissionAttempt.countDocuments({ missionId: fx.mission._id });
    assert.equal((await ctx.call('DELETE', `/missions/${id}`, { token: fx.tokens.ana })).status, 403);
    const r = await ctx.call('DELETE', `/missions/${id}`, { token: T() });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.archived, true);
    const kept = await ctx.models.Mission.findById(id).lean();
    assert.deepEqual([kept.isArchived, kept.isPublished], [true, false]);
    assert.equal(await ctx.models.MissionAttempt.countDocuments({ missionId: fx.mission._id }), attemptsBefore);
    const listed = await ctx.call('GET', `/missions?lessonId=${fx.lesson._id}`, { token: T() });
    assert.ok(!listed.body.some((m) => String(m._id) === id));
    assert.equal((await ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana })).status, 404);
    const archived = await ctx.call('GET', `/missions/archived?lessonId=${fx.lesson._id}`, { token: T() });
    assert.deepEqual(archived.body.map((m) => String(m._id)), [id]);
    const back = await ctx.call('POST', `/missions/${id}/unarchive`, { token: T() });
    assert.equal(back.status, 200, JSON.stringify(back.body));
    const restored = await ctx.models.Mission.findById(id).lean();
    assert.deepEqual([restored.isArchived, restored.isPublished, restored.levelNumber], [false, true, 1]);
    assert.deepEqual((await logs({ entityType: 'mission' })).map((l) => l.action), ['archive', 'restore']);
  });
});

describe('permissions', () => {
  test('a student gets 403 on history, restore, archive and the log; an instructor or admin may', async () => {
    for (const [method, path] of [
      ['GET', `/lessons/${fx.lesson._id}/versions`],
      ['POST', `/lessons/${fx.lesson._id}/versions/1/restore`],
      ['DELETE', `/lessons/${fx.lesson._id}`],
      ['GET', `/modules/${fx.module._id}/activity`],
      ['GET', `/modules/${fx.module._id}/activity/export`],
      ['GET', `/modules/${fx.module._id}/versions`],
    ]) {
      assert.equal((await ctx.call(method, path, { token: fx.tokens.ana })).status, 403, `${method} ${path} (student)`);
    }
    assert.equal((await ctx.call('GET', `/modules/${fx.module._id}/activity`, { token: courseEditorToken })).status, 200);
    assert.equal((await ctx.call('GET', `/lessons/${fx.lesson._id}/versions`, { token: courseEditorToken })).status, 200);
    const versionsCsv = await ctx.call('GET', `/modules/${fx.module._id}/versions/export`, { token: courseEditorToken });
    assert.equal(versionsCsv.status, 200);
    assert.match(versionsCsv.headers.get('content-type') ?? '', /text\/csv/);
    assert.equal((await ctx.call('GET', `/modules/${fx.module._id}/versions/export`, { token: otherToken })).status, 200);
    assert.equal((await ctx.call('GET', `/modules/${fx.module._id}/versions/export`, { token: fx.tokens.ana })).status, 403);
    const activityCsv = await ctx.call('GET', `/modules/${fx.module._id}/activity/export`, { token: courseEditorToken });
    assert.equal(activityCsv.status, 200);
    assert.match(activityCsv.headers.get('content-type') ?? '', /text\/csv/);
    assert.equal((await ctx.call('GET', `/modules/${fx.module._id}/activity/export`, { token: otherToken })).status, 200);
    assert.equal((await ctx.call('GET', `/modules/${fx.module._id}/activity/export`, { token: fx.tokens.ana })).status, 403);
  });
});

describe('the history of one module', () => {
  const url = (q = '') => `/modules/${fx.module._id}/activity${q}`;
  test('only this module, its lessons and its levels; filters, paging and CSV; never content', async () => {
    await editLesson({ contentBody: '<p>Secret answer text: CHOICE-B</p>' });
    await ctx.call('PATCH', `/modules/${fx.module._id}`, { token: T(), body: { title: 'Pests' } });
    await ctx.call('PUT', `/game-settings/${fx.mission._id}`, { token: T(), body: { sectionId: fx.sectionA._id, values: { passMark: 80 } } });
    // Another module's entry never shows here.
    const otherModule = new ctx.models.Module.base.Types.ObjectId();
    await ctx.models.ActivityLog.create({ entityType: 'module', entityId: otherModule, entityTitle: 'Other', action: 'edit', actorName: 'X', actorRole: 'instructor' });

    const all = (await ctx.call('GET', url(), { token: T() })).body;
    assert.equal(all.total, 3);
    assert.deepEqual(all.items.map((e) => e.type), ['settings', 'edited', 'edited']);
    assert.match(all.items[0].sentence, /^changed the pass mark of Level 1 to 80 for /);
    assert.equal(all.items[2].sentence, `edited the lesson ${fx.lesson.title}`);
    assert.equal(String(all.items[2].lessonId), String(fx.lesson._id));
    assert.ok(all.lessons.some((l) => String(l._id) === String(fx.lesson._id)));
    assert.deepEqual(all.people.map((p) => p.name), ['Admin Tester']);
    assert.ok(!all.items.some((e) => e.entityTitle === 'Other'));

    const count = async (q) => (await ctx.call('GET', url(q), { token: T() })).body.total;
    assert.equal(await count('?kind=module'), 1);
    assert.equal(await count('?kind=lessons'), 1);
    assert.equal(await count(`?kind=lessons&lessonId=${fx.lesson._id}`), 1);
    assert.equal(await count('?kind=settings'), 1);
    assert.equal(await count(`?actorId=${fx.admin._id}`), 3);
    assert.equal(await count('?actorId=system'), 0);
    assert.equal((await ctx.call('GET', url('?kind=bad'), { token: T() })).status, 400);
    assert.equal((await ctx.call('GET', url(`?kind=lessons&lessonId=${otherModule}`), { token: T() })).status, 400);
    assert.equal((await ctx.call('GET', `/modules/${otherModule}/activity`, { token: T() })).status, 404);

    // "Load more": two pages with no gap and no repeat.
    const first = (await ctx.call('GET', url('?limit=2'), { token: T() })).body;
    assert.equal(first.items.length, 2);
    assert.ok(first.nextCursor);
    const second = (await ctx.call('GET', url(`?limit=2&cursor=${first.nextCursor}`), { token: T() })).body;
    assert.deepEqual([...first.items, ...second.items].map((e) => String(e._id)), all.items.map((e) => String(e._id)));
    assert.equal(second.nextCursor, null);
    assert.equal(second.lessons, undefined);

    const text = JSON.stringify(all) + JSON.stringify(await logs());
    assert.ok(!/CHOICE-B|<p>|passwordHash|\$2[aby]\$|joinPassword|@/.test(text), 'field names only, no emails');

    const csv = await fetch(`${ctx.base}/modules/${fx.module._id}/activity/export?kind=settings`, { headers: { Authorization: `Bearer ${T()}` } });
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    const body = await csv.text();
    const lines = body.trim().split('\r\n');
    assert.match(lines[0], /"Date","User","Role","Type","What happened"/);
    assert.equal(lines.length, 2, 'the CSV has the same filter as the list');
    assert.match(lines[1], /"Setting changed","Admin Tester changed the pass mark/);
    assert.ok(!body.includes('CHOICE-B'));
    assert.equal(csvCell('=SUM(A1)'), `"'=SUM(A1)"`, 'spreadsheet formulas are made harmless');
  });

  test('created, restored, archived and original entries read in easy words', async () => {
    await applyHistory(ctx.models, await planHistory(ctx.models));
    await editLesson({ title: 'Renamed' });
    await ageHistory();
    await editLesson({ title: 'Renamed again' });
    await ctx.call('POST', `/lessons/${fx.lesson._id}/versions/1/restore`, { token: T() });
    await ctx.call('DELETE', `/lessons/${fx.lesson._id}`, { token: T() });
    const items = (await ctx.call('GET', url('?kind=lessons'), { token: T() })).body.items;
    const types = items.map((e) => e.type);
    assert.equal(types[0], 'archived');
    assert.match(items[0].sentence, /^archived the lesson /);
    assert.ok(items.some((e) => e.type === 'restored' && /^restored version 1 of the lesson /.test(e.sentence)));
    const original = items.find((e) => e.type === 'original');
    assert.ok(original && original.actorName === 'System' && original.role === 'system');
  });
});

describe('the baseline install', () => {
  test('makes version 1 from the current content without changing anything, and is idempotent', async () => {
    await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, { $set: { contentBody: '<p>Today</p>' } });
    const beforeLesson = await ctx.models.Lesson.findById(fx.lesson._id).lean();
    const plan = await planHistory(ctx.models);
    assert.deepEqual([plan.modules.length, plan.lessons.length], [1, 1]);
    assert.equal(await applyHistory(ctx.models, plan), 2);
    const [v1] = await versions();
    assert.deepEqual([v1.versionNumber, v1.isOriginal, v1.changeType, v1.editorName, v1.contentBody, v1.changeNote], [1, true, 'baseline', 'System', '<p>Today</p>', 'Original version at the time history was added']);
    assert.deepEqual(await ctx.models.Lesson.findById(fx.lesson._id).lean(), beforeLesson, 'the lesson is unchanged');
    assert.equal((await logs({ action: 'baseline' })).length, 2);
    const again = await planHistory(ctx.models);
    assert.deepEqual([again.modules.length, again.lessons.length], [0, 0], 'nothing to change');
  });

  test('a change made outside the editor is kept as its own version before the next edit', async () => {
    await applyHistory(ctx.models, await planHistory(ctx.models));
    await ctx.models.Lesson.updateOne({ _id: fx.lesson._id }, { $set: { contentBody: '<p>By a script</p>' } });
    await editLesson({ contentBody: '<p>By the editor</p>' });
    const list = await versions();
    assert.deepEqual(list.map((v) => [v.changeType, v.contentBody]), [['baseline', ''], ['baseline', '<p>By a script</p>'], ['edited', '<p>By the editor</p>']]);
  });
});
