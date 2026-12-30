/**
 * The mission content editor on the server: drafts, versions, restore and
 * reset, plays that keep their version, the XP reward, photos, who may do
 * what, what students receive, and the seed script.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import { builtInLevels } from './missionLevels.js';
import { applyMissionContentSeed, applyMissionContentUnseed, planMissionContentSeed, planMissionContentUnseed } from '../scripts/lib/missionContentSeed.js';
import { hasMetadata } from '../utils/imageBytes.js';
import { PERMISSION_KEYS, PRESETS } from '../utils/permissions.js';

const here = (p) => path.resolve(path.dirname(fileURLToPath(import.meta.url)), p);
const LEVELS = builtInLevels();
const level = (module, position) => structuredClone(LEVELS.find((l) => l.module === module && l.position === position));
const D1 = level(1, 1);
const [S1] = D1.scenarioData.scenarios;

/** A JPEG header with a location in its EXIF data. */
function jpeg(width, height) {
  const seg = (marker, body) => {
    const h = Buffer.alloc(4);
    h.writeUInt16BE(0xff00 | marker, 0);
    h.writeUInt16BE(body.length + 2, 2);
    return Buffer.concat([h, body]);
  };
  const sof = Buffer.from([8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]), seg(0xe1, Buffer.from('Exif\0\0GPSLatitude 7.0731 N', 'latin1')), seg(0xc0, sof), seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 3, 0xff, 0xd9]),
  ]);
}
const url = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;

describe('Mission content on the server', () => {
  let ctx;
  let fx;
  let id;
  const api = (method, p, body, token = fx.tokens.admin) => ctx.call(method, p, { token, ...(body ? { body } : {}) });
  const content = (method, tail = '', body, token) => api(method, `/missions/${id}/content${tail}`, body, token);
  const ok = async (promise, status = 200) => {
    const r = await promise;
    assert.equal(r.status, status, JSON.stringify(r.body).slice(0, 400));
    return r.body;
  };
  const publish = async (changes, maxXP) => {
    const { revision } = await ok(content('GET'));
    return ok(content('POST', '/publish', { changes, maxXP, revision }));
  };
  const start = async (token = fx.tokens.ana, extra = {}) => ok(ctx.call('POST', '/missionAttempts/start', { token, body: { missionId: id, ...extra } }), 201);
  const choices = (good) => Object.fromEntries(D1.scenarioData.scenarios.map((s) => [s.id, s.choices.find((c) => (good ? c.points === 100 : c.points < 60))?.id ?? s.choices[0].id]));
  const submit = async (attemptId, picks = choices(true), who = 'ana') => {
    await ageSession(ctx.models, attemptId, 60);
    const r = await ctx.call('POST', '/missionAttempts', { token: fx.tokens[who], body: { attemptId, studentId: fx[who]._id, missionId: id, answers: { choices: picks } } });
    assert.ok(r.status < 300, JSON.stringify(r.body).slice(0, 300));
    return r.body;
  };
  // Total XP is never stored: it is the sum of what each result earned.
  const xpOf = async (who = 'ana') => (await ctx.models.MissionAttempt.find({ studentId: fx[who]._id }).lean()).reduce((n, a) => n + a.xpEarned, 0);
  const attempts = () => ctx.models.MissionAttempt.find({ missionId: id }).sort({ _id: 1 }).lean();

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.stop(); });
  beforeEach(async () => {
    for (const m of Object.values(ctx.models)) if (m?.deleteMany) await m.deleteMany({});
    fx = await seedFixture(ctx, { missionFields: { scenarioData: D1.scenarioData } });
    id = String(fx.mission._id);
  });

  test('the module tab lists only its own levels, with their status and XP', async () => {
    const other = await ctx.models.Module.create({ moduleNumber: 2, title: 'Empty', gameType: 'plant-clinic' });
    const tab = async (m = fx.module._id, token) => ok(api('GET', `/modules/${m}/mission-content`, null, token));
    let t = await tab();
    assert.deepEqual(t.levels.map((l) => [l.status, l.hasDraft, l.maxXP, l.position]), [['default', false, 100, 1]]);
    assert.doesNotMatch(JSON.stringify(t), /points|outcome|scenarios/, 'no content, so no answers');
    assert.deepEqual((await tab(other._id)).levels, []);
    await ok(content('PUT', '/draft', { changes: [{ key: 'title', value: 'A draft title' }], revision: 0 }));
    t = await tab();
    assert.deepEqual([t.levels[0].status, t.levels[0].hasDraft, t.levels[0].lastChange.by], ['default', true, 'Admin Tester']);
    assert.notEqual(t.levels[0].title, 'A draft title');
    await publish([{ key: 'title', value: 'New title' }], 160);
    t = await tab();
    assert.deepEqual([t.levels[0].status, t.levels[0].hasDraft, t.levels[0].title, t.xp], ['published', false, 'New title', { total: 160, normal: 100, far: true }]);
  });

  test('a draft changes nothing for students; publish does', async () => {
    const seen = async () => ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana }));
    const before_ = await seen();
    const saved = await ok(content('PUT', '/draft', { changes: [{ key: 'title', value: 'Secret draft' }, { key: `scenarios.${S1.id}.prompt`, value: '' }], maxXP: 200, revision: 0 }));
    assert.equal(saved.problems.length, 1);
    assert.deepEqual(await seen(), before_);
    for (const p of [`/missions/${id}`, `/lessons/${fx.lesson._id}/missions`, `/modules/${fx.module._id}/missions`, '/missions']) {
      const r = await ctx.call('GET', p, { token: fx.tokens.ana });
      assert.doesNotMatch(JSON.stringify(r.body ?? ''), /Secret draft/);
    }
    const refused = await content('POST', '/publish', { changes: saved.draft.changes, maxXP: 200, revision: saved.revision });
    assert.deepEqual([refused.status, refused.body.code, refused.body.problems.length], [400, 'content_incomplete', 1]);
    await publish([{ key: 'title', value: 'Out now' }], 200);
    const now = await seen();
    assert.deepEqual([now.scenarioData.title, now.maxXP], ['Out now', 200]);
  });

  test('locked fields and unknown parts are refused', async () => {
    for (const key of [`scenarios.${S1.id}.choices.${S1.choices[0].id}.points`, 'scenarios', 'levelNumber', 'isPublished', '$where', '__proto__.x']) {
      for (const [m, tail] of [['PUT', '/draft'], ['POST', '/publish']]) {
        const r = await content(m, tail, { changes: [{ key, value: 100 }], revision: 0 });
        assert.deepEqual([r.status, r.body.code], [400, 'locked_field'], key);
      }
    }
    for (const part of ['scenarioData', 'levelNumber', 'gameType', 'isPublished', 'passMark', 'timeLimitSeconds', 'speedBonus']) {
      const r = await content('PUT', '/draft', { changes: [], revision: 0, [part]: 1 });
      assert.deepEqual([r.status, r.body.code], [400, 'locked_field'], part);
    }
    assert.equal((await content('PUT', '/draft', { changes: [{ key: 'title', value: '<script>1</script>' }], revision: 0 })).body.code, 'invalid_field');
    assert.equal((await content('PUT', '/draft', { changes: 'x', revision: 0 })).status, 400);
    assert.equal(await ctx.models.MissionContent.countDocuments(), 0, 'nothing was written');
    assert.equal(JSON.stringify((await ctx.models.Mission.findById(id).lean()).scenarioData), JSON.stringify(D1.scenarioData));
  });

  test('the XP reward: whole numbers from 0 to 300 only', async () => {
    for (const maxXP of [-1, 0.5, 301, '100', {}, true]) {
      for (const [m, tail] of [['PUT', '/draft'], ['POST', '/publish']]) assert.deepEqual([(await content(m, tail, { changes: [], maxXP, revision: 0 })).body.code], ['invalid_xp'], String(maxXP));
    }
    const v = await publish([], 0);
    assert.equal(v.current.maxXP, 0);
    const a = await submit((await start()).attemptId);
    assert.equal(a.xpEarned ?? a.attempt?.xpEarned ?? 0, 0);
    assert.equal((await attempts())[0].isPassed, true);
  });

  test('the decision game: no points or feedback before a card is confirmed, and the first card counts', async () => {
    const leaks = /"points"|"outcome"|"explanation"|isBest/;
    const seen = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana }));
    assert.doesNotMatch(JSON.stringify(seen), leaks);
    assert.equal(seen.scenarioData.scenarios[0].choices[0].description, S1.choices[0].description);
    const { attemptId } = await start();
    assert.doesNotMatch(JSON.stringify(await ok(ctx.call('GET', `/missionAttempts/${attemptId}/mission`, { token: fx.tokens.ana }))), leaks);
    const decide = (scenarioId, choiceId, token = fx.tokens.ana) => ctx.call('POST', `/missionAttempts/${attemptId}/decide`, { token, body: { scenarioId, choiceId } });
    const worst = S1.choices.reduce((a, b) => (b.points < a.points ? b : a));
    const best = S1.choices.reduce((a, b) => (b.points > a.points ? b : a));
    const first = await ok(decide(S1.id, worst.id));
    assert.deepEqual([first.isBest, first.points, first.outcome, first.explanation, first.best], [false, worst.points, worst.outcome, S1.explanation, { id: best.id, title: best.title }]);
    // Asking again with the best card changes nothing: not the answer, not the score.
    assert.equal((await ok(decide(S1.id, best.id))).choiceId, worst.id);
    assert.equal((await decide('nope', best.id)).status, 400);
    assert.equal((await decide(S1.id, 'nope')).status, 400);
    assert.equal((await decide('__proto__', best.id)).status, 400);
    assert.equal((await decide(S1.id, best.id, fx.tokens.ben ?? fx.tokens.teachA)).status, 403);
    const done = await submit(attemptId, choices(true));
    assert.equal(done.breakdown.results[0].choiceId, worst.id);
    assert.equal(done.score, Math.round((worst.points + 100) / 2));
    assert.deepEqual(done.review[0], { scenarioId: S1.id, best: { id: best.id, title: best.title }, explanation: S1.explanation });
    assert.equal((await decide(S1.id, best.id)).status, 409, 'nothing after the play is sent');
  });

  test('two editors: the second save is told, nothing is lost', async () => {
    const mine = await ok(content('PUT', '/draft', { changes: [{ key: 'title', value: 'One' }], revision: 0 }));
    const theirs = await content('PUT', '/draft', { changes: [{ key: 'title', value: 'Two' }], revision: 0 }, fx.tokens.teachA);
    assert.deepEqual([theirs.status, theirs.body.code], [409, 'content_conflict']);
    assert.match(theirs.body.error ?? theirs.body.message, /Admin Tester changed this level/);
    assert.equal((await content('POST', '/publish', { changes: [], revision: 0 }, fx.tokens.teachA)).status, 409);
    assert.equal((await ok(content('GET'))).draft.changes[0].value, 'One');
    assert.equal(await ctx.models.MissionContentVersion.countDocuments(), 0, 'a refused publish leaves no version');
    await ok(content('DELETE', '/draft', { revision: mine.revision }));
    assert.equal((await ok(content('GET'))).draft, null);
  });

  test('versions: publish, restore, reset, and the log', async () => {
    await publish([{ key: 'title', value: 'One' }], 120);
    await publish([{ key: 'title', value: 'Two' }], 120);
    let list = await ok(content('GET', '/versions'));
    assert.deepEqual(list.map((v) => [v.versionNumber, v.label, v.editor, v.maxXP, v.isCurrent]), [[2, 'Published', 'Admin Tester', 120, true], [1, 'Published', 'Admin Tester', 120, false]]);
    assert.ok(list[0].publishedAt);
    assert.equal(JSON.stringify(list).includes('Two'), false);
    let now = await ok(content('GET'));
    now = await ok(content('POST', '/versions/1/restore', { revision: now.revision }));
    assert.deepEqual([now.current.versionNumber, now.current.changes[0].value, now.status], [3, 'One', 'published']);
    assert.equal((await content('POST', '/versions/9/restore', { revision: now.revision })).status, 404);
    now = await ok(content('POST', '/reset', { revision: now.revision }));
    assert.deepEqual([now.current.versionNumber, now.current.isDefault, now.status, now.current.changes, now.current.maxXP], [4, true, 'default', [], null]);
    const seen = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana }));
    assert.deepEqual([seen.scenarioData.title, seen.maxXP], [D1.scenarioData.title, 100]);
    list = await ok(content('GET', '/versions'));
    assert.deepEqual(list.map((v) => v.label), ['Reset to default', 'Restored', 'Published', 'Published']);
    const log = await ctx.models.ActivityLog.find({ entityType: 'mission' }).sort({ createdAt: 1, _id: 1 }).lean();
    assert.deepEqual(log.map((l) => l.action), ['missionPublish', 'missionXp', 'missionPublish', 'missionRestore', 'missionReset', 'missionXp']);
    assert.deepEqual([log[1].details.from, log[1].details.to, log[1].details.level], [100, 120, 1]);
    assert.match(log[1].summary, /XP reward of Module 1, Level 1.* from 100 to 120/);
    assert.ok(log.every((l) => JSON.stringify(l).includes('Admin')));
  });

  test('a running play keeps its version, its answers and its XP; a new play gets the new one', async () => {
    const running = await start();
    const worst = S1.choices.reduce((a, b) => (b.points < a.points ? b : a));
    await publish([{ key: `scenarios.${S1.id}.@best`, value: worst.id }, { key: 'title', value: 'Version 1' }], 200);
    const resumed = await ok(ctx.call('GET', `/missionAttempts/${running.attemptId}/mission`, { token: fx.tokens.ana }));
    assert.deepEqual([resumed.scenarioData.title, resumed.maxXP], [D1.scenarioData.title, 100]);
    assert.equal((await ctx.call('GET', `/missionAttempts/${running.attemptId}/mission`, { token: fx.tokens.ben })).status, 403);
    await submit(running.attemptId);
    let [a] = await attempts();
    assert.deepEqual([a.score, a.xpEarned, a.levelXP, a.contentVersionId ?? null], [100, 100, 100, null]);
    assert.equal(await xpOf(), 100);

    // Ben starts on version 1; version 2 comes out while Ben plays.
    const opened = await start(fx.tokens.ben, { contentVersionId: null });
    assert.equal(opened.mission.scenarioData.title, 'Version 1', 'the page was opened before the new version, so it gets the new content');
    assert.equal('mission' in (await start(fx.tokens.cara, { contentVersionId: `${id}:v1` })), false);
    await publish([], 300);
    const picks = { ...choices(true), [S1.id]: worst.id };
    await submit(opened.attemptId, picks, 'ben');
    a = (await attempts())[1];
    assert.deepEqual([a.score, a.xpEarned, a.levelXP, a.contentVersionId], [100, 200, 200, `${id}:v1`]);
    // Ana's old result stays as it was.
    assert.equal(await xpOf(), 100);
  });

  test('a higher reward is for new results only: replays pay as before', async () => {
    await submit((await start()).attemptId);
    assert.equal(await xpOf(), 100);
    await publish([], 200);
    assert.equal(await xpOf(), 100, 'publishing does not touch earned XP');
    await submit((await start()).attemptId);
    assert.equal(await xpOf(), 100, 'the same result again pays nothing');
    await submit((await start(fx.tokens.ben)).attemptId, choices(true), 'ben');
    assert.equal(await xpOf('ben'), 200);
    const [first] = await attempts();
    assert.deepEqual([first.xpEarned, first.levelXP], [100, 100]);
  });

  test('with version 1 from the seed script a play is the same as without it', async () => {
    const seen = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana }));
    const plan = await planMissionContentSeed();
    assert.equal(plan.rows.length, 1);
    const created = await applyMissionContentSeed(plan);
    assert.equal((await planMissionContentSeed()).rows.length, 0, 'the second run has nothing to change');
    const { contentVersionId, ...again } = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana }));
    delete seen.contentVersionId;
    assert.deepEqual(again, seen);
    assert.equal(contentVersionId, `${id}:v1`);
    assert.equal((await ok(content('GET'))).status, 'default');
    await submit((await start()).attemptId);
    const [a] = await attempts();
    assert.deepEqual([a.score, a.xpEarned, a.contentVersionId], [100, 100, `${id}:v1`]);
    assert.deepEqual((await ctx.models.MissionContentVersion.findById(`${id}:v1`).lean()).snapshot.scenarioData, D1.scenarioData);
    // Undo: taken out while untouched, kept once someone edited the level.
    assert.deepEqual(await planMissionContentUnseed({ created }), { remove: created, keep: [] });
    await publish([{ key: 'title', value: 'Edited' }], 100);
    assert.deepEqual(await planMissionContentUnseed({ created }), { remove: [], keep: created });
    await applyMissionContentUnseed({ remove: [] });
    assert.deepEqual((await ok(content('GET', '/versions'))).map((v) => v.label), ['Published', 'Default content']);
  });

  test('the seed can be taken out again', async () => {
    const created = await applyMissionContentSeed(await planMissionContentSeed());
    await applyMissionContentUnseed(await planMissionContentUnseed({ created }));
    assert.deepEqual([await ctx.models.MissionContent.countDocuments(), await ctx.models.MissionContentVersion.countDocuments()], [0, 0]);
    assert.equal((await planMissionContentSeed()).rows.length, 1);
  });

  test('photos: metadata removed, too small refused, a bit small warned, other files refused', async () => {
    const up = (image, small, token) => content('POST', '/pictures', { image, ...(small ? { small } : {}) }, token);
    const r = await ok(up(url(jpeg(1600, 1200)), url(jpeg(1000, 750))), 201);
    assert.deepEqual([r.width, r.height, r.warning], [1600, 1200, undefined]);
    assert.match(r.src, /^\/api\/mission-pictures\/[a-f0-9]{24}$/);
    const p = await ctx.models.MissionPicture.findById(r.src.split('/').pop()).lean();
    assert.equal(hasMetadata(Buffer.from(p.data.buffer)), false);
    assert.equal(hasMetadata(Buffer.from(p.small.buffer)), false);
    const got = await fetch(`${ctx.base.replace(/\/api$/, '')}${r.src}?size=small`);
    assert.deepEqual([got.status, got.headers.get('content-type'), /immutable/.test(got.headers.get('cache-control'))], [200, 'image/jpeg', true]);
    assert.equal(Buffer.from(await got.arrayBuffer()).includes('GPS'), false);
    assert.match((await ok(up(url(jpeg(1000, 700))), 201)).warning, /1200 pixels or more/);
    const small = await up(url(jpeg(799, 600)));
    assert.deepEqual([small.status, small.body.code], [400, 'photo_too_small']);
    assert.equal((await up(url(jpeg(2400, 1600)))).status, 400);
    assert.equal((await up(`data:image/svg+xml;base64,${Buffer.from('<svg onload="x()"/>').toString('base64')}`)).status, 400);
    assert.equal((await up(`data:image/jpeg;base64,${Buffer.from('<html>').toString('base64')}`)).status, 400);
    assert.equal((await up(url(jpeg(1600, 1200)), null, fx.tokens.ana)).status, 403);
    assert.equal((await fetch(`${ctx.base.replace(/\/api$/, '')}/api/mission-pictures/${'0'.repeat(24)}`)).status, 404);
  });

  test('the size of a photo comes from the server, and the photo must exist', async () => {
    const l = level(4, 1);
    const module = await ctx.models.Module.create({ moduleNumber: 4, title: 'Four', gameType: 'photo-labelling' });
    const lesson = await ctx.models.Lesson.create({ moduleId: module._id, lessonNumber: 1, title: 'L' });
    const m = await ctx.models.Mission.create({ lessonId: lesson._id, levelNumber: 1, maxXP: 200, gameType: 'photo-labelling', scenarioData: l.scenarioData });
    id = String(m._id);
    const key = `rounds.${l.scenarioData.rounds[0].id}.photo`;
    const { src } = await ok(content('POST', '/pictures', { image: url(jpeg(900, 700)) }), 201);
    const value = { src, width: 5000, height: 5000, alt: 'My photo', credit: { author: 'Me', licence: 'CC BY 4.0' } };
    const saved = await ok(content('PUT', '/draft', { changes: [{ key, value }], revision: 0 }));
    assert.deepEqual([saved.draft.changes[0].value.width, saved.draft.changes[0].value.height], [900, 700]);
    assert.equal((await content('PUT', '/draft', { changes: [{ key, value: { ...value, src: `/api/mission-pictures/${'f'.repeat(24)}` } }], revision: 1 })).status, 400);
    const empty = await content('POST', '/publish', { changes: [{ key, value: { ...value, alt: '' } }], revision: 1 });
    assert.deepEqual([empty.body.code, /description/.test(empty.body.problems[0].message)], ['content_incomplete', true]);
    // The Photo credits page: only what students see now, and only the module is named.
    const credits = async () => (await ok(ctx.call('GET', '/credits/mission-photos', { token: fx.tokens.ana }))).photos;
    assert.deepEqual(await credits(), [], 'a draft is not listed');
    await publish([{ key: 'title', value: 'A new title' }, { key, value }]);
    const seen = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.admin }));
    assert.ok(seen);
    assert.deepEqual(await credits(), [{ module: 4, author: 'Me', licence: 'CC BY 4.0', licenceUrl: null, source: null }]);
    assert.equal((await ctx.call('GET', '/credits/mission-photos')).status, 401);
    await ok(content('POST', '/reset', { revision: (await ok(content('GET'))).revision }));
    assert.deepEqual(await credits(), [], 'back to the default photo: no credit to list');
  });

  test('students never get answers, drafts or the editor', async () => {
    await publish([{ key: 'title', value: 'Out' }], 100);
    for (const [m, p] of [['GET', `/modules/${fx.module._id}/mission-content`], ['GET', `/missions/${id}/content`], ['PUT', `/missions/${id}/content/draft`], ['DELETE', `/missions/${id}/content/draft`], ['POST', `/missions/${id}/content/publish`], ['GET', `/missions/${id}/content/versions`], ['POST', `/missions/${id}/content/versions/1/restore`], ['POST', `/missions/${id}/content/reset`], ['POST', `/missions/${id}/content/pictures`], ['POST', '/mission-terms']]) {
      const r = await ctx.call(m, p, { token: fx.tokens.ana, ...(m === 'GET' ? {} : { body: {} }) });
      assert.equal(r.status, 403, `${m} ${p}`);
      assert.equal((await ctx.call(m, p, m === 'GET' ? {} : { body: {} })).status, 401, `${m} ${p} without a login`);
    }
    const s = await start(fx.tokens.ana, { contentVersionId: 'old' });
    assert.equal(s.mission.scenarioData.title, 'Out');
    // A changed level of the games that check on the server: still no answers in what a student receives.
    for (const [m, pos, changes] of [[2, 1, [{ key: 'title', value: 'New' }]], [3, 1, [{ key: 'title', value: 'New' }]], [4, 1, [{ key: 'title', value: 'New' }]]]) {
      const l = level(m, pos);
      await ctx.models.Mission.updateOne({ _id: id }, { $set: { gameType: l.gameType, scenarioData: l.scenarioData } });
      await publish(changes);
      const seen = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.ana }));
      assert.equal(seen.scenarioData.title, 'New');
      assert.doesNotMatch(JSON.stringify(seen), /"(answer|diagnosis|requestMatch|accept|decoys|labels|why|plantId)":/, `Module ${m}`);
    }
  });

  test('who may edit: the permission, the presets, and always the admin', async () => {
    const as = async (permissions) => ctx.models.User.updateOne({ _id: fx.teachA._id }, permissions ? { $set: { permissions } } : { $unset: { permissions: 1 } });
    const status = async () => (await content('GET', '', null, fx.tokens.teachA)).status;
    assert.ok(PERMISSION_KEYS.includes('editMissionContent'));
    assert.deepEqual(['standard', 'editor', 'readonly'].map((p) => PRESETS[p].keys.includes('editMissionContent')), [true, true, false]);
    await as(null);
    assert.equal(await status(), 200, 'the standard set');
    await as([...PRESETS.editor.keys]);
    assert.equal(await status(), 200);
    await as([...PRESETS.readonly.keys]);
    const r = await content('GET', '', null, fx.tokens.teachA);
    assert.deepEqual([r.status, r.body.code], [403, 'permission_denied']);
    const tab = await ok(api('GET', `/modules/${fx.module._id}/mission-content`, null, fx.tokens.teachA));
    assert.equal(tab.canEdit, false);
    for (const [m, t] of [['PUT', '/draft'], ['POST', '/publish'], ['POST', '/reset'], ['POST', '/pictures']]) assert.equal((await content(m, t, {}, fx.tokens.teachA)).status, 403);
    await as(['content.view', 'editMissionContent']);
    assert.equal(await status(), 200, 'a custom set');
    assert.equal((await content('GET')).status, 200, 'admin');
    assert.equal((await api('POST', '/mission-terms', { kind: 'disease', name: 'Rust' }, fx.tokens.teachA)).status, 403, 'new terms are for the admin');
  });

  test('new terms of the Plant Clinic: admin only, plain text, no doubles', async () => {
    const l = level(2, 1);
    const module = await ctx.models.Module.create({ moduleNumber: 2, title: 'Two', gameType: 'plant-clinic' });
    const lesson = await ctx.models.Lesson.create({ moduleId: module._id, lessonNumber: 1, title: 'L' });
    const m = await ctx.models.Mission.create({ lessonId: lesson._id, levelNumber: 1, maxXP: 150, gameType: 'plant-clinic', scenarioData: l.scenarioData });
    id = String(m._id);
    const add = (body) => api('POST', '/mission-terms', body);
    const terms = await ok(add({ kind: 'disease', name: 'Test rust' }), 201);
    assert.ok(terms.diseases.some((d) => d.id === 'test-rust'));
    assert.equal((await add({ kind: 'disease', name: 'test RUST' })).status, 409);
    assert.equal((await add({ kind: 'disease', name: '<b>x</b>' })).status, 400);
    assert.equal((await add({ kind: 'symptom', name: 'Gall' })).status, 400, 'a symptom needs its meaning');
    const at = l.scenarioData.diseaseOptions.findIndex((d) => !l.scenarioData.plants.some((p) => p.diagnosis.disease === d.id));
    await publish([{ key: `diseaseOptions.${at}`, value: 'test-rust' }]);
    const seen = await ok(ctx.call('GET', `/missions/${id}`, { token: fx.tokens.admin }));
    assert.ok(JSON.stringify(seen).includes('Test rust'));
  });

  test('a level that is not published for students, or unknown, cannot be opened', async () => {
    await ctx.models.Mission.updateOne({ _id: id }, { $set: { isPublished: false } });
    assert.equal((await content('GET')).status, 404);
    assert.equal((await api('GET', '/missions/nope/content')).status, 400);
    assert.deepEqual((await ok(api('GET', `/modules/${fx.module._id}/mission-content`))).levels, []);
  });

  test('the seed script runs dry by default and only on the AgriCore database', () => {
    const src = fs.readFileSync(here('../scripts/seed-mission-content.js'), 'utf8');
    assert.match(src, /databaseAllowed\(/);
    assert.match(src, /autoIndex: false/);
    assert.match(src, /Dry run: nothing was changed/);
  });
});
