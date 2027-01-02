/**
 * The suggested Activity types (content/activity-types.js) and the script that
 * makes them drafts: the rules of the plan, every item found in the lesson
 * text, drafts only, a second run that changes nothing, and --restore.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { ACTIVITIES, SAME_AS_NEIGHBOUR, TYPE_NAMES, TYPE_TEXTS } from '../content/activity-types.js';
import { anchorExists, buildFourAs, hasEvidence, lessonAnchors, plainText } from '../content/four-as/helpers.js';
import { loadContent } from '../scripts/migrate-lessons-4as.js';
import { cleanFourAs, cleanQuestions, publicFourAs } from '../utils/fourAs.js';
import { checkGameQuestions, cleanGame, STAGE_GAMES } from '../utils/fourAGames.js';
import { REVIEW_NOTE, activityOf } from '../scripts/lib/activityTypes.js';
import LESSONS from '../../frontend/src/data/lessons.js';
import MODULES from '../../frontend/src/data/modules.js';

const SCRIPT = fileURLToPath(new URL('../scripts/suggest-activity-types.js', import.meta.url));
const lessonOf = (item) => LESSONS.find((l) => l.moduleId === `mod_${item.module}` && l.lessonNumber === item.lesson);

describe('the plan of activity types', () => {
  test('all 28 lessons, each with a type that exists, a reason and cards ready to publish', () => {
    assert.equal(ACTIVITIES.length, LESSONS.length);
    assert.equal(ACTIVITIES.length, 28);
    for (const item of ACTIVITIES) {
      assert.equal(lessonOf(item)?.title, item.title);
      assert.ok(STAGE_GAMES.activity.includes(item.type) && TYPE_NAMES[item.type], item.title);
      assert.ok(item.reason.length > 20, item.title);
      const { game, questions } = activityOf(item);
      checkGameQuestions(cleanGame(game, 'activity'), cleanQuestions(questions, 'activity'), 'activity');
    }
    for (const t of Object.values(TYPE_TEXTS)) assert.ok(t.intro.length <= 300);
  });

  test('Match at most once in a module, and neighbours have another type', () => {
    for (const module of [1, 2, 3, 4, 5]) {
      const types = ACTIVITIES.filter((a) => a.module === module).sort((a, b) => a.lesson - b.lesson);
      assert.ok(types.filter((a) => a.type === 'match').length <= 1, `module ${module}`);
      types.slice(1).forEach((a, i) => {
        if (!SAME_AS_NEIGHBOUR.includes(`${module}.${a.lesson}`)) assert.notEqual(a.type, types[i].type, `${module}.${a.lesson}`);
      });
    }
  });

  test('every item comes from a sentence of its own lesson, under a real heading', () => {
    for (const item of ACTIVITIES) {
      const html = lessonOf(item).contentBody;
      const plain = plainText(html);
      for (const q of item.questions) {
        assert.ok(anchorExists(q.sourceAnchor, lessonAnchors(html)), `${item.title}: ${q.sourceAnchor}`);
        assert.ok(q.answerEvidence.length <= 1000, item.title);
        for (const quote of q.answerEvidence.split('\n')) assert.ok(hasEvidence(plain, quote), `${item.title}: ${quote}`);
      }
    }
  });

  test('the stored order never gives the answer away', () => {
    for (const item of ACTIVITIES) {
      for (const q of item.questions) {
        if (q.kind === 'order') assert.notDeepEqual(q.steps.map((s) => s.id), q.orderKey, item.title);
        if (q.kind === 'sort') {
          const groups = q.sortKey.map((k) => k.group);
          assert.ok(groups.slice(1).some((g, i) => g < groups[i]), `${item.title}: cards are listed group by group`);
        }
      }
    }
  });
});

describe('the script', () => {
  let ctx;
  let uri;
  let fx;
  let Lesson;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agricore-activity-'));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, MONGODB_URI: uri, DOTENV_CONFIG_PATH: path.join(dir, 'none') } });
    return `${r.stdout}${r.stderr}`;
  };
  const published = async () => JSON.stringify((await Lesson.find({ contentFormat: 'four-a' }).sort({ _id: 1 }).lean()).map(({ fourAsDraft, ...rest }) => rest));
  const withDraft = () => Lesson.countDocuments({ 'fourAsDraft.reviewNote': REVIEW_NOTE });

  before(async () => {
    ctx = await startTestServer();
    const { connection } = (await import('mongoose')).default;
    uri = `mongodb://${connection.host}:${connection.port}/${connection.name}?directConnection=true`;
    Lesson = ctx.models.Lesson;
    fx = await seedFixture(ctx);
    await Promise.all([ctx.models.Lesson.deleteMany({}), ctx.models.Module.deleteMany({})]);
    const content = await loadContent();
    for (const m of MODULES) {
      const { _id, ...fields } = m;
      const module = await ctx.models.Module.create(fields);
      for (const l of LESSONS.filter((x) => x.moduleId === _id)) {
        const entry = content.find((c) => c.moduleNumber === m.moduleNumber).lessons.find((x) => x.lessonNumber === l.lessonNumber);
        const { fourAs } = buildFourAs(l.contentBody, { ...entry, missionLevelNumber: null }, l.mediaAssets ?? []);
        await Lesson.create({ moduleId: module._id, lessonNumber: l.lessonNumber, title: l.title, contentBody: l.contentBody, contentFormat: 'four-a', fourAs: cleanFourAs(fourAs), isPublished: true });
      }
    }
  });
  after(async () => {
    await ctx?.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('dry run changes nothing; --apply makes 28 drafts and leaves the published lessons alone', async () => {
    const start = await published();
    const dry = run();
    assert.match(dry, /New drafts: 28\. Already suggested or published: 0\. Skipped: 0\./);
    assert.match(dry, /Dry run: nothing was changed/);
    assert.equal(await withDraft(), 0);

    const done = run('--apply');
    assert.match(done, /Backup: backups/);
    assert.match(done, /Made 28 draft\(s\)/);
    assert.equal(await withDraft(), 28);
    assert.equal(await published(), start, 'students and versions see no change');
    assert.match(run('--apply'), /New drafts: 0\. Already suggested or published: 28\.[\s\S]*Nothing to change\./);

    const one = await Lesson.findOne({ title: 'Disease Cycle' }).lean();
    assert.equal(one.fourAsDraft.fourAs.activity.game.gameType, 'order');
    assert.equal(one.fourAsDraft.fourAs.activity.contentBody, `<p>${TYPE_TEXTS.order.intro}</p>`);
    assert.match(one.fourAsDraft.fourAs.activity.questions[0].answerEvidence, /Penetration is when the pathogen gets inside the plant/);
    assert.equal(one.fourAsDraft.fourAs.abstraction.contentBody, one.fourAs.abstraction.contentBody);
  });

  test('an instructor can publish a draft; students get no key and no notes', async () => {
    const lesson = await Lesson.findOne({ title: 'Disease Cycle' });
    const sent = await ctx.call('POST', `/lessons/${lesson._id}/four-a-publish`, { token: fx.tokens.admin, body: {} });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const after = await Lesson.findById(lesson._id).lean();
    assert.equal(after.fourAs.activity.game.gameType, 'order');
    assert.ok(!after.fourAsDraft);
    assert.doesNotMatch(JSON.stringify(publicFourAs(after.fourAs)), /orderKey|answerEvidence|sourceAnchor|Suggested by system/);
    assert.match(run(), /Already suggested or published: 28/);
  });

  test('--restore takes out untouched drafts only; an open draft of an instructor is skipped', async () => {
    const touched = await Lesson.findOne({ title: 'Weed Science' });
    await Lesson.updateOne({ _id: touched._id }, { $set: { 'fourAsDraft.revision': 1 } });
    const file = path.join('backups', fs.readdirSync(path.join(dir, 'backups'))[0]);
    assert.match(run('--restore', file), /take out: 26\. Kept because an instructor worked on them: 1\.[\s\S]*Dry run/);
    assert.match(run('--restore', file, '--apply'), /Took out 26 draft/);
    assert.match(run('--restore', file, '--apply'), /Nothing to change/);
    assert.equal(await withDraft(), 1);
    // An own draft without the note is never replaced, and a changed lesson text is skipped.
    await Lesson.updateOne({ _id: touched._id }, { $unset: { 'fourAsDraft.reviewNote': 1 }, $set: { 'fourAsDraft.fourAs.activity.questions': [] } });
    await Lesson.updateOne({ title: 'Plant Pathology' }, { $set: { 'fourAs.abstraction.contentBody': '<p>Another text.</p>' } });
    const out = run();
    assert.match(out, /skipped: Module 4, lesson 1 "Weed Science": an instructor has an open draft/);
    assert.match(out, /skipped: Module 2, lesson 1 "Plant Pathology": the lesson text changed/);
    assert.match(out, /New drafts: 25\./);
  });
});
