/**
 * Video cards on the server: only in the Abstraction step, at most three, only
 * YouTube or Vimeo; publishing makes a new version and keeps student progress;
 * the link check answers in easy words and sends nothing but the video id.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { sanitizeLessonHtml, videoCardsIn } from '../utils/lessonHtml.js';
import { checkVideoLink, parseVideoLink } from '../utils/videoCheck.js';
import { seedFixture, startTestServer } from './helpers.js';

const ID = '6TGNIMEPS2k';
const card = ({ provider = 'youtube', id = ID, size = 'medium', title = 'Life cycle', notice = 'See the pupa.' } = {}) => `<div data-video="${provider}" data-id="${id}" data-card="true" data-size="${size}" data-title="${title}" data-notice="${notice}"></div>`;

describe('the video card markup', () => {
  test('a card keeps its own attributes and nothing else; an old plain video is unchanged', () => {
    assert.equal(sanitizeLessonHtml(card()), card());
    assert.equal(sanitizeLessonHtml(`<div data-video="youtube" data-id="${ID}"></div>`), `<div data-video="youtube" data-id="${ID}"></div>`);
    assert.equal(sanitizeLessonHtml(`<div data-video="youtube" data-id="${ID}" data-title="x" data-size="large"></div>`), `<div data-video="youtube" data-id="${ID}"></div>`, 'card words only on a card');
    const nasty = sanitizeLessonHtml(`<div data-video="youtube" data-id="${ID}" data-card="true" data-size="huge" data-title="a &lt;b&gt; c" onclick="x()"><script>alert(1)</script>text</div>`);
    assert.equal(nasty, `<div data-video="youtube" data-id="${ID}" data-card="true" data-title="a b c"></div>`);
    assert.equal(sanitizeLessonHtml(card({ provider: 'evil', id: 'x' })), '');
  });
  test('cards are counted as sent', () => {
    assert.equal(videoCardsIn('<p>data-card</p>').length, 0);
    assert.deepEqual(videoCardsIn(`<blockquote>${card()}</blockquote>${card({ provider: 'vimeo', id: '12345678' })}`).map((c) => c.isValid), [true, true]);
    assert.equal(videoCardsIn('<div data-card="true" data-video="youtube" data-id="short"></div>')[0].isValid, false);
  });
});

describe('the link check', () => {
  test('reads YouTube and Vimeo links only', () => {
    for (const link of [`https://www.youtube.com/watch?v=${ID}&t=3`, `https://youtu.be/${ID}`, `youtube.com/shorts/${ID}`, `https://www.youtube-nocookie.com/embed/${ID}`]) assert.deepEqual(parseVideoLink(link), { provider: 'youtube', id: ID }, link);
    assert.deepEqual(parseVideoLink('https://vimeo.com/12345678'), { provider: 'vimeo', id: '12345678' });
    for (const link of ['', 'https://example.com/watch?v=' + ID, 'javascript:alert(1)', 'https://youtube.com.evil.test/watch?v=' + ID, 'https://youtu.be/x']) assert.equal(parseVideoLink(link), null, link);
  });
  test('answers in easy words and asks only the video site', async () => {
    const asked = [];
    const answer = (status, body = {}) => async (url) => { asked.push(url); return { status, json: async () => body }; };
    assert.deepEqual(await checkVideoLink(`https://youtu.be/${ID}?secret=abc`, answer(200, { title: 'A <b>title</b>', author_name: 'sci-ology' })), { ok: true, provider: 'youtube', id: ID, title: 'A btitle/b', author: 'sci-ology' });
    assert.match((await checkVideoLink(`https://youtu.be/${ID}`, answer(401))).message, /cannot play inside a lesson/);
    assert.match((await checkVideoLink(`https://youtu.be/${ID}`, answer(404))).message, /cannot find this video/);
    assert.match((await checkVideoLink('https://vimeo.com/12345678', answer(200, { domain_status_code: 403 }))).message, /cannot play inside a lesson/);
    const offline = await checkVideoLink(`https://youtu.be/${ID}`, async () => { throw new Error('offline'); });
    assert.equal(offline.ok, false);
    assert.equal(offline.retry, true);
    assert.match((await checkVideoLink('https://example.com/a', answer(200))).message, /YouTube or Vimeo/);
    assert.ok(asked.every((url) => /^https:\/\/(www\.youtube\.com\/oembed|vimeo\.com\/api\/oembed\.json)\?/.test(url) && !url.includes('secret')));
    assert.equal(asked.length, 4, 'a link to another site is never opened');
  });
});

describe('saving and publishing video cards', () => {
  let ctx;
  let fx;
  const stages = (bodies = {}) => Object.fromEntries(['activity', 'analysis', 'abstraction', 'application'].map((key) => [key, {
    contentBody: bodies[key] ?? (key === 'abstraction' ? '<p>The lesson text.</p>' : ''),
    interaction: key === 'analysis'
      ? { type: 'reflection', prompt: 'Why?', reflectionGuidance: 'Think.' }
      : { type: key === 'application' ? 'scenario' : 'choice', prompt: 'Choose.', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionId: 'a', feedbackCorrect: 'Yes.', feedbackIncorrect: 'No.' },
  }]));
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
    fx = await seedFixture(ctx);
  });
  const draft = async () => (await ctx.call('POST', '/lessons', { token: fx.tokens.admin, body: { moduleId: String(fx.module._id), title: 'Insects', contentBody: '<p>Look.</p>' } })).body;
  const save = (lesson, bodies, baseDraftRevision = 0) => ctx.call('PATCH', `/lessons/${lesson._id}/four-a-draft`, { token: fx.tokens.admin, body: { title: 'Insects', fourAs: stages(bodies), baseDraftRevision } });

  test('a card is refused in Activity, Analysis and Application, and accepted in Abstraction', async () => {
    const lesson = await draft();
    for (const [key, label] of [['activity', 'Activity'], ['analysis', 'Analysis'], ['application', 'Application']]) {
      const refused = await save(lesson, { [key]: `<p>Look.</p>${card()}` });
      assert.equal(refused.status, 400, key);
      assert.match(refused.body.message, new RegExp(`only be in the Abstraction step.*${label}`));
    }
    const saved = await save(lesson, { abstraction: `<p>One.</p>${card()}<p>Two.</p>` });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.fourAsDraft.fourAs.abstraction.contentBody, `<p>One.</p>${card()}<p>Two.</p>`);
  });

  test('at most three cards, each with a real video', async () => {
    const lesson = await draft();
    assert.match((await save(lesson, { abstraction: `<p>x</p>${card().repeat(4)}` })).body.message, /up to 3 video cards/);
    assert.match((await save(lesson, { abstraction: `<p>x</p>${card({ id: 'nope' })}` })).body.message, /YouTube or Vimeo/);
    assert.equal((await save(lesson, { abstraction: `<p>x</p>${card().repeat(3)}` })).status, 200);
  });

  test('a new lesson cannot start with a card in its Activity text, and an old one-text lesson keeps the limit', async () => {
    const made = await ctx.call('POST', '/lessons', { token: fx.tokens.admin, body: { moduleId: String(fx.module._id), title: 'X', contentBody: card() } });
    assert.equal(made.status, 400);
    const old = await ctx.models.Lesson.findOne({ moduleId: fx.module._id, contentFormat: { $ne: 'four-a' } });
    const put = (contentBody) => ctx.call('PATCH', `/lessons/${old._id}`, { token: fx.tokens.admin, body: { contentBody } });
    assert.equal((await put(`<p>x</p>${card().repeat(4)}`)).status, 400);
    assert.equal((await put(`<p>x</p>${card()}`)).status, 200);
  });

  test('publishing with empty instructions works, makes a new version, and progress stays', async () => {
    const lesson = await draft();
    assert.equal((await save(lesson, { activity: '' })).status, 200);
    assert.equal((await ctx.call('POST', `/lessons/${lesson._id}/four-a-publish`, { token: fx.tokens.admin })).status, 200);
    await ctx.models.Progress.create({ studentId: fx.ana._id, lessonId: lesson._id, status: 'in-progress', fourAXp: 10 });
    await ctx.call('POST', `/lessons/${lesson._id}/four-a-draft`, { token: fx.tokens.admin });
    assert.equal((await save(lesson, { abstraction: `<p>The lesson text.</p>${card({ size: 'large' })}` })).status, 200);
    const published = await ctx.call('POST', `/lessons/${lesson._id}/four-a-publish`, { token: fx.tokens.admin });
    assert.equal(published.status, 200);
    const { versions } = (await ctx.call('GET', `/lessons/${lesson._id}/versions`, { token: fx.tokens.admin })).body;
    assert.deepEqual(versions.map((v) => v.versionNumber), [2, 1]);
    const first = (await ctx.call('GET', `/lessons/${lesson._id}/versions/1`, { token: fx.tokens.admin })).body;
    assert.ok(!JSON.stringify(first).includes('data-card'), 'version 1 never changes');
    assert.equal((await ctx.models.Progress.findOne({ studentId: fx.ana._id, lessonId: lesson._id }).lean()).fourAXp, 10);
    const student = await ctx.call('GET', `/lessons/${lesson._id}`, { token: fx.tokens.ana });
    assert.ok(student.body.fourAs.abstraction.contentBody.includes('data-size="large"'));
    assert.ok(!('correctOptionId' in student.body.fourAs.activity.interaction), 'no answer key');
    const outline = (await ctx.call('GET', `/lessons?fields=summary&moduleId=${fx.module._id}`, { token: fx.tokens.admin })).body.find((l) => String(l._id) === String(lesson._id));
    assert.equal(outline.mediaCount, 1, 'the card still counts as media');
  });

  test('the link check is for people who edit lessons', async () => {
    assert.equal((await ctx.call('POST', '/lessons/video-check', { token: fx.tokens.ana, body: { url: 'x' } })).status, 403);
    assert.equal((await ctx.call('POST', '/lessons/video-check', { body: { url: 'x' } })).status, 401);
    const wrong = await ctx.call('POST', '/lessons/video-check', { token: fx.tokens.admin, body: { url: 'https://example.com' } });
    assert.equal(wrong.status, 200);
    assert.equal(wrong.body.ok, false);
  });
});
