import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { seedFixture, startTestServer } from './helpers.js';
import { orderModuleMissionLevels } from '../../frontend/src/utils/curriculum.js';
import { MAX_SYLLABUS_PDF_BYTES } from '../utils/syllabusStorage.js';

let ctx;
let fx;
let regularToken;
let extraLesson;
let extraMission;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((model) => model?.deleteMany).map((model) => (model.collection ? model.collection.deleteMany({}) : model.deleteMany({}))));
  await Promise.all(['syllabusPdfs.files', 'syllabusPdfs.chunks'].map((name) => ctx.models.SyllabusVersion.db.dropCollection(name).catch(() => {})));
  fx = await seedFixture(ctx);
  const regular = await models.User.create({
    role: 'instructor',
    firstName: 'Regular',
    lastName: 'Teacher',
    email: 'regular@example.test',
    passwordHash: 'x',
    status: 'active',
    canEditCourseContent: false,
  });
  regularToken = ctx.issueToken(regular);
  extraLesson = await models.Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Excluded topic' });
  extraMission = await models.Mission.create({
    lessonId: extraLesson._id,
    levelNumber: 1,
    maxXP: 100,
    scenarioData: { title: 'Excluded level', scenarios: [{ id: 's1', choices: [{ id: 'good', points: 100 }, { id: 'bad', points: 0 }] }] },
  });
});

async function setCurrentSyllabus({ pdfFileId = null } = {}) {
  const { SyllabusVersion, Term, Section } = ctx.models;
  const version = await SyllabusVersion.create({
    versionNumber: 1,
    title: 'Official syllabus v1',
    status: 'current',
    mapping: [{ moduleId: fx.module._id, lessonIds: [fx.lesson._id] }],
    pdfFileId,
    pdfOriginalName: pdfFileId ? 'official.pdf' : '',
    pdfSize: pdfFileId ? 15 : 0,
  });
  const term = await Term.create({ name: 'A.Y. 2025-2026', isCurrent: true, syllabusVersionId: null });
  await Section.updateOne({ _id: fx.sectionA._id }, { $set: { termId: term._id } });
  return { version, term };
}

describe('syllabus versions and batch scope', () => {
  test('the instructor overview counts only the current syllabus mapping and hides drafts', async () => {
    assert.equal((await ctx.call('GET', '/syllabus/overview', { token: fx.tokens.ana })).status, 403);
    await ctx.models.SyllabusVersion.create({ versionNumber: 4, title: 'Later draft' });
    assert.deepEqual((await ctx.call('GET', '/syllabus/overview', { token: regularToken })).body, { versions: [], syllabus: null });
    await setCurrentSyllabus();
    const overview = await ctx.call('GET', '/syllabus/overview', { token: regularToken });
    assert.equal(overview.status, 200);
    assert.deepEqual(overview.body.syllabus, {
      versionNumber: 1, title: 'Official syllabus v1', status: 'current', moduleCount: 1, lessonCount: 1,
    });
    assert.deepEqual(overview.body.versions.map(({ versionNumber }) => versionNumber), [1]);
    const editorOverview = await ctx.call('GET', '/syllabus/overview', { token: fx.tokens.teachA });
    assert.deepEqual(editorOverview.body.versions.map(({ versionNumber }) => versionNumber), [4, 1]);
    assert.equal((await ctx.call('PATCH', `/modules/${fx.module._id}`, {
      token: fx.tokens.teachA, body: { title: 'Updated module' },
    })).status, 200);
    assert.equal((await ctx.call('POST', '/modules', {
      token: fx.tokens.teachA, body: { title: 'New module', gameType: 'decision-making' },
    })).status, 201);
    assert.equal(await ctx.models.SyllabusVersion.countDocuments(), 2);
    assert.deepEqual((await ctx.call('GET', '/syllabus/overview', { token: regularToken })).body, overview.body);
    assert.equal((await ctx.call('GET', '/syllabus-versions', { token: regularToken })).status, 403);
  });

  test('versions can start empty or copy an ordered mapping, then validate changes before publishing', async () => {
    const token = fx.tokens.teachA;
    const prefix = '/syllabus-versions';
    const source = await ctx.call('POST', prefix, { token, body: { title: 'First curriculum' } });
    const otherModule = await ctx.models.Module.create({ moduleNumber: 2, title: 'Another module', gameType: 'decision-making' });
    const otherLesson = await ctx.models.Lesson.create({ moduleId: otherModule._id, lessonNumber: 1, title: 'Another lesson' });
    const mapped = [
      { moduleId: String(otherModule._id), lessonIds: [String(otherLesson._id)] },
      { moduleId: String(fx.module._id), lessonIds: [String(extraLesson._id), String(fx.lesson._id)] },
    ];
    assert.equal((await ctx.call('PATCH', `${prefix}/${source.body._id}`, { token, body: { mapping: mapped, mappingOrder: 'custom' } })).status, 200);
    const copied = await ctx.call('POST', prefix, { token, body: { title: 'Next curriculum', copyFromVersionId: source.body._id } });
    assert.equal(copied.status, 201);
    assert.equal(copied.body.versionNumber, 2);
    assert.equal(copied.body.hasPdf, false);
    assert.equal(copied.body.mappingOrder, 'custom');
    assert.deepEqual(copied.body.mapping, mapped);
    const blank = await ctx.call('POST', prefix, { token, body: { title: 'Empty curriculum' } });
    assert.equal(blank.body.versionNumber, 3);
    assert.deepEqual(blank.body.mapping, []);

    const id = copied.body._id;
    assert.equal((await ctx.call('POST', `${prefix}/${id}/review`, { token: regularToken, body: { mapping: mapped } })).status, 403);
    assert.equal((await ctx.call('POST', `${prefix}/${id}/review`, { token, body: { mapping: mapped } })).status, 400);
    const uploaded = await fetch(`${ctx.base}${prefix}/${id}/pdf`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/pdf' }, body: '%PDF-1.4\nFixture',
    });
    assert.equal(uploaded.status, 200, await uploaded.text());
    const review = await ctx.call('POST', `${prefix}/${id}/review`, { token, body: { mapping: [{ ...mapped[1], lessonIds: [String(fx.lesson._id)] }] } });
    assert.equal(review.status, 200);
    assert.equal(review.body.missionCoverage.excludedMissionLevels, 1);
    assert.equal((await ctx.models.SyllabusVersion.findById(id)).status, 'draft');
    assert.equal((await ctx.call('PATCH', `${prefix}/${id}`, { token, body: { mapping: [] } })).status, 200);
    const published = await ctx.call('POST', `${prefix}/${id}/publish`, { token, body: { mapping: mapped } });
    assert.equal(published.status, 200);
    assert.deepEqual(published.body.mapping, mapped);
    assert.equal((await ctx.call('PATCH', `${prefix}/${id}`, { token, body: { mapping: [] } })).status, 409);
    assert.deepEqual((await ctx.call('GET', `${prefix}/${source.body._id}`, { token })).body.mapping, mapped);
  });

  test('default drafts and copies use shared order without rewriting a legacy published mapping', async () => {
    const token = fx.tokens.teachA;
    const second = await ctx.models.Module.create({ moduleNumber: 2, title: 'Second module', gameType: 'decision-making' });
    const lesson = await ctx.models.Lesson.create({ moduleId: second._id, lessonNumber: 1, title: 'Other topic' });
    const firstRow = { moduleId: String(fx.module._id), lessonIds: [String(extraLesson._id), String(fx.lesson._id)] };
    const secondRow = { moduleId: String(second._id), lessonIds: [String(lesson._id)] };
    const selected = [secondRow, firstRow];
    const expected = [{ ...firstRow, lessonIds: [...firstRow.lessonIds].reverse() }, secondRow];
    const draft = await ctx.call('POST', '/syllabus-versions', { token, body: { title: 'New draft' } });
    const saved = await ctx.call('PATCH', `/syllabus-versions/${draft.body._id}`, { token, body: { mapping: selected } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.mappingOrder, 'shared');
    assert.deepEqual(saved.body.mapping, expected);

    const legacy = await ctx.models.SyllabusVersion.create({ versionNumber: 7, title: 'Legacy edition', status: 'archived', mapping: selected });
    const copied = await ctx.call('POST', '/syllabus-versions', { token, body: { title: 'Copied legacy edition', copyFromVersionId: legacy._id } });
    assert.equal(copied.status, 201);
    assert.equal(copied.body.mappingOrder, 'shared');
    assert.deepEqual(copied.body.mapping, expected);
    const published = await ctx.call('GET', `/syllabus-versions/${legacy._id}`, { token });
    assert.equal(published.body.mappingOrder, undefined);
    assert.deepEqual(published.body.mapping, selected);
  });

  test('only Course editors manage versions, and published versions become immutable', async () => {
    assert.equal((await ctx.call('POST', '/syllabus-versions', { token: regularToken, body: { title: 'Draft syllabus' } })).status, 403);
    const made = await ctx.call('POST', '/syllabus-versions', { token: fx.tokens.teachA, body: { title: 'Official syllabus v1' } });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.equal(made.body.status, 'draft');
    const saved = await ctx.call('PATCH', `/syllabus-versions/${made.body._id}`, {
      token: fx.tokens.teachA,
      body: { title: 'Official syllabus v1', mapping: [{ moduleId: fx.module._id, lessonIds: [fx.lesson._id, extraLesson._id] }] },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const invalidPdf = await fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fx.tokens.teachA}`,
        'Content-Type': 'application/pdf',
        'X-File-Name': encodeURIComponent('invalid.pdf'),
      },
      body: Buffer.from('not a PDF'),
    });
    assert.equal(invalidPdf.status, 415);
    await invalidPdf.arrayBuffer();
    const oversized = await fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fx.tokens.teachA}`, 'Content-Type': 'application/pdf' },
      body: Buffer.alloc(MAX_SYLLABUS_PDF_BYTES + 1),
    });
    assert.equal(oversized.status, 413);
    await oversized.arrayBuffer();
    const pdf = await fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${fx.tokens.teachA}`,
        'Content-Type': 'application/pdf',
        'X-File-Name': encodeURIComponent('official syllabus.pdf'),
      },
      body: Buffer.from('%PDF-1.4\nmock document'),
    });
    assert.equal(pdf.status, 200, await pdf.text());
    await ctx.models.Lesson.updateOne({ _id: extraLesson._id }, { $set: { isArchived: true } });
    const staleMapping = await ctx.call('POST', `/syllabus-versions/${made.body._id}/publish`, { token: fx.tokens.teachA });
    assert.equal(staleMapping.status, 400, JSON.stringify(staleMapping.body));
    await ctx.models.Lesson.updateOne({ _id: extraLesson._id }, { $set: { isArchived: false } });
    const published = await ctx.call('POST', `/syllabus-versions/${made.body._id}/publish`, { token: fx.tokens.teachA, body: {} });
    assert.equal(published.status, 200, JSON.stringify(published.body));
    assert.equal(published.body.status, 'current');
    const changed = await ctx.call('PATCH', `/syllabus-versions/${made.body._id}`, {
      token: fx.tokens.teachA,
      body: { title: 'Changed after publishing' },
    });
    assert.equal(changed.status, 409);

    const [assignedTerm, unassignedTerm] = await ctx.models.Term.create([
      { name: 'A.Y. 2025-2026', isCurrent: true },
      { name: 'A.Y. 2024-2025', isCurrent: false, startedAt: new Date('2024-08-01T00:00:00Z'), endedAt: new Date('2025-05-30T00:00:00Z') },
    ]);
    await ctx.models.Section.updateOne({ _id: fx.sectionA._id }, { $set: { termId: assignedTerm._id } });
    await ctx.models.Section.updateOne({ _id: fx.sectionB._id }, { $set: { termId: unassignedTerm._id } });
    const assigned = await ctx.call('PUT', `/terms/${assignedTerm._id}/syllabus`, {
      token: fx.tokens.teachA,
      body: {
        syllabusVersionId: made.body._id,
        missionCoverageAcknowledged: true,
        missionCoverageReason: 'These review levels remain part of the module mission.',
      },
    });
    assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
    const [studentPdf, otherStudentPdf] = await Promise.all([
      fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, { headers: { Authorization: `Bearer ${fx.tokens.ana}` } }),
      fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, { headers: { Authorization: `Bearer ${fx.tokens.cara}` } }),
    ]);
    assert.equal(studentPdf.status, 200);
    assert.equal(otherStudentPdf.status, 404);
    const regularInstructorPdf = await fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, { headers: { Authorization: `Bearer ${regularToken}` } });
    assert.equal(regularInstructorPdf.status, 403);
    assert.equal(studentPdf.headers.get('cache-control'), 'private, no-store');
    assert.equal(await studentPdf.text(), '%PDF-1.4\nmock document');
    await otherStudentPdf.arrayBuffer();
    await regularInstructorPdf.arrayBuffer();

    const newBatch = await ctx.call('POST', '/terms', { token: fx.tokens.teachA, body: { name: 'A.Y. 2026-2027' } });
    assert.equal(newBatch.status, 201, JSON.stringify(newBatch.body));
    assert.equal(String(newBatch.body.syllabusVersionId), String(made.body._id));

    const next = await ctx.call('POST', '/syllabus-versions', {
      token: fx.tokens.teachA,
      body: { title: 'Official syllabus v2' },
    });
    assert.equal(next.status, 201);
    assert.equal(next.body.versionNumber, 2);
    const nextId = next.body._id;
    const nextPdf = await fetch(`${ctx.base}/syllabus-versions/${nextId}/pdf`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fx.tokens.teachA}`, 'Content-Type': 'application/pdf' },
      body: Buffer.from('%PDF-1.4\nsecond document'),
    });
    assert.equal(nextPdf.status, 200, await nextPdf.text());
    const nextPublished = await ctx.call('POST', `/syllabus-versions/${nextId}/publish`, {
      token: fx.tokens.teachA,
      body: { title: 'Official syllabus v2 final', mapping: [{ moduleId: fx.module._id, lessonIds: [fx.lesson._id] }] },
    });
    assert.equal(nextPublished.status, 200, JSON.stringify(nextPublished.body));
    assert.equal(nextPublished.body.title, 'Official syllabus v2 final');
    const previous = await ctx.models.SyllabusVersion.findById(made.body._id).lean();
    assert.equal(previous.status, 'archived');
    for (const batchId of [assignedTerm._id, newBatch.body._id]) {
      const batch = await ctx.models.Term.findById(batchId).lean();
      assert.equal(String(batch.syllabusVersionId), made.body._id);
      assert.equal(batch.syllabusAssignments.length, 1);
    }
    const archivedPdf = await fetch(`${ctx.base}/syllabus-versions/${made.body._id}/pdf`, {
      headers: { Authorization: `Bearer ${fx.tokens.ana}` },
    });
    assert.equal(archivedPdf.status, 200);
    assert.equal(await archivedPdf.text(), '%PDF-1.4\nmock document');
  });

  test('students see only mapped lessons while Mission levels from excluded lessons remain in the module Mission', async () => {
    const { version, term } = await setCurrentSyllabus();
    await ctx.models.Term.updateOne({ _id: term._id }, { $set: { syllabusVersionId: version._id } });
    const assigned = await ctx.call('GET', '/syllabus/assigned', { token: fx.tokens.ana });
    assert.ok(assigned.body.assignment, JSON.stringify(assigned.body));
    assert.deepEqual(assigned.body.assignment.version.mapping.map((row) => String(row.moduleId)), [String(fx.module._id)]);
    const modules = await ctx.call('GET', '/modules', { token: fx.tokens.ana });
    const lessons = await ctx.call('GET', '/lessons?fields=summary', { token: fx.tokens.ana });
    const missions = await ctx.call('GET', '/missions', { token: fx.tokens.ana });
    assert.equal(modules.body.length, 1, `module response: ${JSON.stringify(modules)}`);
    assert.deepEqual(lessons.body.map((lesson) => String(lesson._id)), [String(fx.lesson._id)]);
    assert.ok(missions.body.some((mission) => String(mission._id) === String(extraMission._id)));
    assert.equal(String(missions.body.find((mission) => String(mission._id) === String(extraMission._id)).moduleId), String(fx.module._id));
    assert.equal((await ctx.call('GET', `/lessons/${extraLesson._id}`, { token: fx.tokens.ana })).status, 404);
    assert.equal((await ctx.call('PATCH', '/progress', {
      token: fx.tokens.ana,
      body: { studentId: fx.ana._id, lessonId: extraLesson._id, status: 'completed' },
    })).status, 403);

    const curriculum = orderModuleMissionLevels(
      { ...fx.module.toObject() },
      [{ ...fx.lesson.toObject() }],
      [...missions.body].reverse(),
    );
    assert.equal(curriculum.length, 2);
    assert.equal(curriculum[1].lesson.title, 'Excluded topic');

    const start = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: extraMission._id } });
    assert.equal(start.status, 403, 'the previous level must be passed before the excluded lesson level');
    await ctx.models.MissionAttempt.create({
      studentId: fx.ana._id,
      missionId: fx.mission._id,
      score: 100,
      xpEarned: 100,
      timeSpentSeconds: 60,
      isPassed: true,
    });
    const canPlay = await ctx.call('POST', '/missionAttempts/start', { token: fx.tokens.ana, body: { missionId: extraMission._id } });
    assert.equal(canPlay.status, 201, JSON.stringify(canPlay.body));
    const filteredProgress = await ctx.call('GET', `/progress?studentId=${fx.ana._id}`, { token: fx.tokens.ana });
    assert.ok(filteredProgress.body.every((row) => String(row.lessonId) === String(fx.lesson._id)));
  });

  test('coverage acknowledgment is required to assign a syllabus that excludes Mission levels', async () => {
    const { version, term } = await setCurrentSyllabus();
    const missingAcknowledgement = await ctx.call('PUT', `/terms/${term._id}/syllabus`, {
      token: fx.tokens.teachA,
      body: { syllabusVersionId: version._id },
    });
    assert.equal(missingAcknowledgement.status, 400);
    const assigned = await ctx.call('PUT', `/terms/${term._id}/syllabus`, {
      token: fx.tokens.teachA,
      body: {
        syllabusVersionId: version._id,
        missionCoverageAcknowledged: true,
        missionCoverageReason: 'These review levels remain part of the module mission.',
      },
    });
    assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
    assert.equal(assigned.body.missionCoverage.excludedMissionLevels, 1);
    assert.equal((await ctx.models.Term.findById(term._id).lean()).syllabusAssignments[0].missionCoverageAcknowledged, true);

    await ctx.models.Term.updateOne({ _id: term._id }, { $set: { syllabusVersionId: null } });
    const versions = await ctx.call('GET', '/syllabus/assigned', { token: fx.tokens.ana });
    assert.equal(versions.body.assignment, null);
    assert.equal((await ctx.call('GET', '/syllabus-versions', { token: fx.tokens.ana })).status, 403);
  });

  test('a new batch is not silently assigned a syllabus that needs Mission coverage acknowledgment', async () => {
    const { version } = await setCurrentSyllabus();
    const created = await ctx.call('POST', '/terms', {
      token: fx.tokens.teachA,
      body: { name: 'A.Y. 2026-2027' },
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.syllabusVersionId, null);
    const savedTerm = await ctx.models.Term.findById(created.body._id).lean();
    assert.equal(savedTerm.syllabusVersionId, null);
    assert.deepEqual(savedTerm.syllabusAssignments, []);
    assert.equal(version.status, 'current');
  });
});
