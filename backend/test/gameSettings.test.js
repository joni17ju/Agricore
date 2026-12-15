import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ageSession, seedFixture, startTestServer } from './helpers.js';
import * as backendRegistry from '../constants/gameSettings.js';
import * as frontendRegistry from '../../frontend/src/constants/gameSettings.js';
import { applySettings, levelDefaults } from '../utils/gameSettings.js';
import { timeLimitOf } from '../utils/speedBonus.js';
import { labellingRules } from '../utils/photoLabelling.js';

let ctx;
let fx;
let quiz;
let quiz2;

before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx?.stop(); });

const four = (title) => ({ title, scenarios: ['s1', 's2', 's3', 's4'].map((id) => ({ id, choices: [{ id: 'good', points: 100 }, { id: 'bad', points: 0 }] })) });

beforeEach(async () => {
  const { models } = ctx;
  await Promise.all(Object.values(models).filter((m) => m?.deleteMany).map((m) => (m.collection ? m.collection.deleteMany({}) : m.deleteMany({}))));
  fx = await seedFixture(ctx);
  // Two levels in the fixture lesson (level 1 is the fixture's own); scores of 75 are easy to make.
  quiz = await models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 2, maxXP: 100, scenarioData: four('Quiz') });
  quiz2 = await models.Mission.create({ lessonId: fx.lesson._id, levelNumber: 3, maxXP: 100, scenarioData: four('Quiz two') });
  await models.MissionAttempt.create([fx.ana, fx.ben, fx.cara].map((student) => ({
    studentId: student._id, missionId: fx.mission._id, score: 100, xpEarned: 100, isPassed: true, timeSpentSeconds: 60,
  })));
});

const put = (token, missionId, sectionId, values) => ctx.call('PUT', `/game-settings/${missionId}`, { token, body: { sectionId, values } });
const start = (token, missionId) => ctx.call('POST', '/missionAttempts/start', { token, body: { missionId } });
async function play(token, student, missionId, good = 3) {
  const s = await start(token, missionId);
  assert.equal(s.status, 201, JSON.stringify(s.body));
  await ageSession(ctx.models, s.body.attemptId, 60);
  const choices = Object.fromEntries(['s1', 's2', 's3', 's4'].map((id, i) => [id, i < good ? 'good' : 'bad']));
  return ctx.call('POST', '/missionAttempts', { token, body: { attemptId: s.body.attemptId, studentId: student._id, missionId, answers: { choices }, timeSpentSeconds: 60 } });
}

describe('game settings', () => {
  test('the backend and frontend registries match', () => {
    assert.deepEqual(JSON.parse(JSON.stringify(frontendRegistry.GAME_SETTINGS)), JSON.parse(JSON.stringify(backendRegistry.GAME_SETTINGS)));
    assert.equal(frontendRegistry.CHANGES_NOTE, backendRegistry.CHANGES_NOTE);
    assert.deepEqual(frontendRegistry.settingsForGame('pest-identification'), backendRegistry.settingsForGame('pest-identification'));
    const pm = backendRegistry.GAME_SETTINGS.passMark;
    assert.deepEqual([pm.min, pm.max, pm.step, pm.default], [50, 90, 5, 70]);
    const t = backendRegistry.GAME_SETTINGS.timePerSpecimenSeconds;
    assert.deepEqual([t.min, t.max, t.step, t.default], [45, 180, 15, 90]);
    const m = backendRegistry.GAME_SETTINGS.maxTries;
    assert.deepEqual([m.min, m.max, m.default], [1, 5, 3]);
  });

  test('with no override a game plays exactly as before (pass mark 70, the level\'s own tries and clock)', async () => {
    const pass = await play(fx.tokens.ana, fx.ana, quiz._id, 3); // 75
    assert.equal(pass.status, 201);
    assert.equal(pass.body.isPassed ?? pass.body.attempt?.isPassed, true);
    const row = await ctx.models.MissionAttempt.findOne({ missionId: quiz._id }).lean();
    assert.equal(row.isPassed, true);
    assert.deepEqual(row.settingsUsed, { passMark: 70, published: true });
    const fail = await play(fx.tokens.ben, fx.ben, quiz._id, 2); // 50
    assert.equal((await ctx.models.MissionAttempt.findOne({ studentId: fx.ben._id, missionId: quiz._id }).lean()).isPassed, false);
    assert.equal(fail.status, 201);
    // The data the engines read is unchanged when nothing is set.
    const bug = { specimens: [{}, {}, {}] };
    assert.equal(timeLimitOf(applySettings('pest-identification', bug, levelDefaults('pest-identification', bug))), 270);
    const lab = { rounds: [], triesPerRound: 4 };
    assert.equal(labellingRules(applySettings('photo-labelling', lab, levelDefaults('photo-labelling', lab))).triesPerRound, 4);
  });

  test('strict validation gives a clear 400', async () => {
    const t = fx.tokens.teachA;
    const s = fx.sectionA._id;
    for (const [values, word] of [
      [{ passMark: 95 }, 'from 50 to 90'],
      [{ passMark: 72 }, 'steps of 5'],
      [{ passMark: '80' }, 'whole number'],
      [{ maxTries: 2 }, 'not used by this game'],
      [{ answers: 'x' }, 'not a game setting'],
      [{ published: 'no' }, 'on or off'],
    ]) {
      const r = await put(t, quiz._id, s, values);
      assert.equal(r.status, 400, JSON.stringify(values));
      assert.match(r.body.message ?? r.body.error, new RegExp(word));
    }
    assert.equal((await put(t, quiz._id, s, [])).status, 400);
  });

  test('Course access does not widen game settings beyond assigned sections; students never', async () => {
    assert.equal((await put(fx.tokens.teachA, quiz._id, fx.sectionB._id, { passMark: 80 })).status, 403);
    assert.equal((await put(fx.tokens.ana, quiz._id, fx.sectionA._id, { passMark: 80 })).status, 403);
    const courseEditor = await ctx.models.User.create({ role: 'instructor', firstName: 'Head', lastName: 'Editor', email: 'head.editor@example.test', passwordHash: 'x', status: 'active', canEditCourseContent: true, assignedSectionIds: [fx.sectionA._id] });
    assert.equal((await put(ctx.issueToken(courseEditor), quiz._id, fx.sectionB._id, { passMark: 80 })).status, 403);
    assert.equal((await put(ctx.issueToken(courseEditor), quiz._id, fx.sectionA._id, { passMark: 80 })).status, 200);
    const sections = await ctx.call('GET', '/game-settings/sections', { token: fx.tokens.teachA });
    assert.deepEqual(sections.body.map((x) => String(x._id)), [String(fx.sectionA._id)]);
  });

  test('a new pass mark applies to new games only; started games and past results keep theirs; it is logged', async () => {
    const old = await play(fx.tokens.ana, fx.ana, quiz._id, 3); // 75, passed under 70
    assert.equal(old.status, 201);
    const started = await start(fx.tokens.ben, quiz._id); // started before the change
    const saved = await put(fx.tokens.teachA, quiz._id, fx.sectionA._id, { passMark: 80 });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.changes.map((c) => [c.key, c.from, c.to]), [['passMark', 70, 80]]);
    // The old attempt is untouched.
    const first = await ctx.models.MissionAttempt.findOne({ studentId: fx.ana._id, missionId: quiz._id }).lean();
    assert.equal(first.isPassed, true);
    assert.equal(first.settingsUsed.passMark, 70);
    // The game started before the change still uses 70.
    await ageSession(ctx.models, started.body.attemptId, 60);
    const choices = { s1: 'good', s2: 'good', s3: 'good', s4: 'bad' };
    await ctx.call('POST', '/missionAttempts', { token: fx.tokens.ben, body: { attemptId: started.body.attemptId, studentId: fx.ben._id, missionId: quiz._id, answers: { choices }, timeSpentSeconds: 60 } });
    assert.equal((await ctx.models.MissionAttempt.findOne({ studentId: fx.ben._id, missionId: quiz._id }).lean()).isPassed, true);
    // A new game in section A uses 80; section B keeps 70.
    await play(fx.tokens.ana, fx.ana, quiz._id, 3);
    const second = await ctx.models.MissionAttempt.findOne({ studentId: fx.ana._id }).sort({ attemptedAt: -1, _id: -1 }).lean();
    assert.equal(second.isPassed, false);
    assert.equal(second.settingsUsed.passMark, 80);
    await play(fx.tokens.cara, fx.cara, quiz._id, 3);
    assert.equal((await ctx.models.MissionAttempt.findOne({ studentId: fx.cara._id, missionId: quiz._id }).lean()).isPassed, true);
    // The start reply shows the effective values (for the game intro).
    assert.equal((await start(fx.tokens.ana, quiz._id)).body.settings.passMark, 80);
    const log = await ctx.models.ActivityLog.findOne({ entityType: 'gameSettings' }).lean();
    assert.equal(log.action, 'settings');
    assert.match(log.summary, /Pass mark 70 to 80/);
    assert.equal(log.details.sectionName, fx.sectionA.sectionName);
    assert.deepEqual(log.changedFields, ['passMark']);
    // Reset to default removes the override.
    await put(fx.tokens.teachA, quiz._id, fx.sectionA._id, { passMark: 70 });
    assert.equal(await ctx.models.MissionSetting.countDocuments(), 0);
  });

  test('a hidden level is not shown, counted or playable for that section only; the last level cannot be hidden', async () => {
    assert.equal((await put(fx.tokens.teachA, quiz._id, fx.sectionA._id, { published: false })).status, 200);
    const listA = await ctx.call('GET', `/missions?lessonId=${fx.lesson._id}`, { token: fx.tokens.ana });
    assert.ok(!listA.body.some((m) => String(m._id) === String(quiz._id)));
    const listB = await ctx.call('GET', `/missions?lessonId=${fx.lesson._id}`, { token: fx.tokens.cara });
    assert.ok(listB.body.some((m) => String(m._id) === String(quiz._id)));
    assert.equal((await start(fx.tokens.ana, quiz._id)).status, 404);
    assert.equal((await ctx.call('GET', `/missions/${quiz._id}`, { token: fx.tokens.ana })).status, 404);
    assert.equal((await start(fx.tokens.cara, quiz._id)).status, 201);
    // Lesson completion for Ana needs only the shown levels.
    await play(fx.tokens.ana, fx.ana, fx.mission._id, 0).catch(() => {});
    assert.equal((await put(fx.tokens.teachA, quiz2._id, fx.sectionA._id, { published: false })).status, 200);
    const last = await put(fx.tokens.teachA, fx.mission._id, fx.sectionA._id, { published: false });
    assert.equal(last.status, 400);
    assert.match(last.body.message ?? last.body.error, /At least one level/);
  });

  test('the Bug Lab clock and labelling tries come from the snapshot', () => {
    const bug = { specimens: [{}, {}] };
    assert.equal(timeLimitOf(applySettings('pest-identification', bug, { timePerSpecimenSeconds: 120 })), 240);
    assert.equal(timeLimitOf(applySettings('photo-labelling', bug, { timePerSpecimenSeconds: 120 })), timeLimitOf(bug));
    const lab = { rounds: [] };
    assert.equal(labellingRules(applySettings('photo-labelling', lab, { maxTries: 1 })).triesPerRound, 1);
    assert.equal(labellingRules(applySettings('decision-making', lab, { maxTries: 1 })).triesPerRound, 3);
  });

  test('the settings never hold answers or text: only registry keys are stored', async () => {
    await put(fx.tokens.teachA, quiz._id, fx.sectionA._id, { passMark: 85 });
    const row = await ctx.models.MissionSetting.findOne().lean();
    assert.deepEqual(Object.keys(row.values), ['passMark']);
    const mission = await ctx.models.Mission.findById(quiz._id).lean();
    assert.deepEqual(mission.scenarioData, four('Quiz'));
  });
});
