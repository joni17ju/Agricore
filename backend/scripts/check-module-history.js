/**
 * Checks the module and lesson history rules against the real API on an
 * in-memory database (never the live one):
 *
 *   npm run check:module-history   (from backend/)
 *
 *   1. version 1 (the original) cannot be changed or deleted;
 *   2. an edit adds a new version (nothing is overwritten);
 *   3. a restore adds a new version;
 *   4. delete archives (lessons, modules and mission levels stay in the database);
 *   5. student API responses carry no editor names or ids;
 *   6. an instructor without content editing gets 403 on an edit;
 *   7. a save based on an outdated version is refused (409) and changes nothing.
 *
 * Exit code 1 when any check fails.
 */
import { seedFixture, startTestServer } from '../test/helpers.js';
import { withArchived } from '../models/archivable.js';

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail });

const ctx = await startTestServer();
try {
  const fx = await seedFixture(ctx);
  const { models } = ctx;
  const teach = fx.tokens.teachA;
  const viewer = await models.User.create({ role: 'instructor', firstName: 'View', lastName: 'Only', email: 'viewonly@example.test', passwordHash: 'x', canEditCourseContent: false });
  const viewerToken = ctx.issueToken(viewer);
  const courseEditor = await models.User.create({ role: 'instructor', firstName: 'Ada', lastName: 'Editor', email: 'editor@example.test', passwordHash: 'x', canEditCourseContent: true });
  const editorToken = ctx.issueToken(courseEditor);
  const lessonId = String(fx.lesson._id);
  const versions = () => models.LessonVersion.find({ lessonId: fx.lesson._id }).sort({ versionNumber: 1 }).lean();

  // 2. An edit adds a new version.
  await ctx.call('PATCH', `/lessons/${lessonId}`, { token: teach, body: { contentBody: '<p>First edit</p>' } });
  await ctx.call('PATCH', `/lessons/${lessonId}`, { token: teach, body: { contentBody: '<p>Second edit</p>' } });
  let list = await versions();
  check('an edit creates a new version', list.length === 3 && list[1].contentBody === '<p>First edit</p>' && list[2].contentBody === '<p>Second edit</p>', `${list.length} versions`);
  // No typed note any more: each version gets an automatic summary of what changed.
  check('the version gets an automatic summary', /^Edited the lesson text/.test(list[1].changeNote ?? ''), list[1].changeNote);

  // 1. Version 1 is immutable.
  const original = list[0];
  await models.LessonVersion.updateOne({ _id: original._id }, { $set: { title: 'Changed' } }).catch(() => null);
  await models.LessonVersion.deleteOne({ _id: original._id }).catch(() => null);
  const after = await models.LessonVersion.findById(original._id).lean();
  check('v1 is immutable', after && after.isOriginal && after.title === original.title && after.contentBody === original.contentBody);
  const v1 = await ctx.call('GET', `/lessons/${lessonId}/versions/1`, { token: teach });
  check('v1 can be viewed', v1.status === 200 && v1.body.isOriginal === true);

  // 3. A restore adds a new version.
  const restored = await ctx.call('POST', `/lessons/${lessonId}/versions/1/restore`, { token: teach });
  list = await versions();
  check('a restore creates a new version', restored.status === 200 && list.length === 4 && list[3].changeType === 'restored' && list[3].contentBody === original.contentBody);
  const restoreLog = await models.ActivityLog.findOne({ entityId: fx.lesson._id, action: 'restore' }).lean();
  check('a restore writes an activity log entry', Boolean(restoreLog));

  // 7. An outdated save is rejected.
  await ctx.call('PATCH', `/lessons/${lessonId}`, { token: editorToken, body: { contentBody: '<p>Course editor edit</p>' } });
  const stale = await ctx.call('PATCH', `/lessons/${lessonId}`, { token: teach, body: { contentBody: '<p>Stale</p>', baseVersion: 4 } });
  const now = await models.Lesson.findById(lessonId).lean();
  check('an outdated version save is rejected', stale.status === 409 && /^This lesson was changed by Ada Editor at .+\. Reload to see it\.$/.test(stale.body?.message ?? '') && now.contentBody === '<p>Course editor edit</p>', `${stale.status} ${stale.body?.message ?? ''}`);

  // 6. A non-editor instructor gets 403.
  const blocked = await Promise.all([
    ctx.call('PATCH', `/lessons/${lessonId}`, { token: viewerToken, body: { title: 'Nope' } }),
    ctx.call('PATCH', `/modules/${fx.module._id}`, { token: viewerToken, body: { title: 'Nope' } }),
    ctx.call('DELETE', `/missions/${fx.mission._id}`, { token: viewerToken }),
  ]);
  check('a non-editor instructor gets 403 on edit', blocked.every((r) => r.status === 403), blocked.map((r) => r.status).join(' '));
  const studentEdit = await ctx.call('PATCH', `/lessons/${lessonId}`, { token: fx.tokens.ana, body: { title: 'Nope' } });
  check('a student can never edit', studentEdit.status === 403, String(studentEdit.status));

  // 5. Student responses carry no editor info.
  const EDITOR = /createdBy|updatedBy|editorName|editedBy|archivedBy|Ada Admin|TeachA/;
  const studentCalls = await Promise.all([
    ctx.call('GET', '/modules', { token: fx.tokens.ana }),
    ctx.call('GET', `/modules/${fx.module._id}`, { token: fx.tokens.ana }),
    ctx.call('GET', `/lessons?moduleId=${fx.module._id}`, { token: fx.tokens.ana }),
    ctx.call('GET', `/lessons/${lessonId}`, { token: fx.tokens.ana }),
    ctx.call('GET', `/missions?lessonId=${lessonId}`, { token: fx.tokens.ana }),
  ]);
  const leaks = studentCalls.filter((r) => EDITOR.test(JSON.stringify(r.body)));
  check('student API responses contain no editor names', studentCalls.every((r) => r.status === 200) && leaks.length === 0, `${leaks.length} leaking`);
  const history = await ctx.call('GET', `/lessons/${lessonId}/versions`, { token: fx.tokens.ana });
  check('students cannot open the history', history.status === 403, String(history.status));

  // 4. Archive, not delete.
  const mission = await ctx.call('DELETE', `/missions/${fx.mission._id}`, { token: teach });
  const lesson = await ctx.call('DELETE', `/lessons/${lessonId}`, { token: teach });
  const module = await ctx.call('DELETE', `/modules/${fx.module._id}`, { token: teach });
  const kept = await Promise.all([
    models.Mission.findById(fx.mission._id).lean(),
    models.Lesson.findOne({ _id: fx.lesson._id }).setOptions(withArchived).lean(),
    models.Module.findOne({ _id: fx.module._id }).setOptions(withArchived).lean(),
  ]);
  check('delete archives instead of deleting', [mission, lesson, module].every((r) => r.status === 200) && kept.every((d) => d?.isArchived === true), [mission, lesson, module].map((r) => r.status).join(' '));
  const gone = await ctx.call('GET', `/lessons/${lessonId}`, { token: fx.tokens.ana });
  check('archived content disappears for students', gone.status === 404, String(gone.status));
  const staffHistory = await ctx.call('GET', `/lessons/${lessonId}/versions`, { token: teach });
  check('archived content stays in History for staff', staffHistory.status === 200 && staffHistory.body.versions.length >= 5);
  const versionsKept = await models.LessonVersion.countDocuments({ lessonId: fx.lesson._id });
  check('no version was deleted', versionsKept === 5, `${versionsKept} versions`);
} catch (error) {
  check('the check ran to the end', false, error.message);
} finally {
  await ctx.stop();
}

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok || !r.detail ? '' : `  (${r.detail})`}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed.` : `\nAll ${results.length} module history checks passed.`);
process.exit(failed ? 1 : 0);
