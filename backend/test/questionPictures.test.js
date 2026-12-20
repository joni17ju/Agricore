/**
 * Pictures in 4 A's questions: the upload (real type, size, metadata such as
 * location data stripped), serving by a random key, the required description
 * (alt text) with no answer in it, the student view (pictures, never answer
 * keys), a new lesson version per publish, older questions unchanged, and the
 * browser side sizes (crop, resize, file checks).
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { seedFixture, startTestServer } from './helpers.js';
import { sampleGameFourAs } from '../utils/fourAGameSamples.js';
import { hasMetadata, imageSize, sniffType, stripMetadata } from '../utils/imageBytes.js';
import { publicFourAs } from '../utils/fourAs.js';
import { cropBox, fileProblem, fitSize, ANSWER_WORDS } from '../../frontend/src/utils/picturePrep.js';

/** A tiny JPEG header with EXIF (GPS) and a comment, then the frame size and the image data marker. */
function jpegWithExif(width = 800, height = 600) {
  const seg = (marker, body) => Buffer.concat([Buffer.from([0xff, marker]), Buffer.from([(body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  const sof = Buffer.from([8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    seg(0xe1, Buffer.from('Exif\0\0GPSLatitude 7.0731 N GPSLongitude 125.6128 E', 'latin1')),
    seg(0xfe, Buffer.from('taken at the farm of a student', 'latin1')),
    seg(0xc0, sof),
    Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 1, 2, 3, 4, 0xff, 0xd9]),
  ]);
}
/** A WebP (VP8X) with EXIF and XMP chunks. */
function webpWithExif(width = 1200, height = 900) {
  const chunk = (name, body) => {
    const head = Buffer.alloc(8);
    head.write(name, 0, 'latin1');
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body, body.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x08 | 0x04;
  vp8x.writeUIntLE(width - 1, 4, 3);
  vp8x.writeUIntLE(height - 1, 7, 3);
  const body = Buffer.concat([chunk('VP8X', vp8x), chunk('VP8L', Buffer.from([0x2f, 0, 0, 0, 0])), chunk('EXIF', Buffer.from('GPS 7.07 N')), chunk('XMP ', Buffer.from('<x:xmpmeta/>'))]);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}
const dataUrl = (buf, type = 'image/jpeg') => `data:${type};base64,${buf.toString('base64')}`;

describe('picture bytes', () => {
  test('the type comes from the bytes and metadata is stripped (JPG and WebP)', () => {
    const jpeg = jpegWithExif();
    assert.equal(sniffType(jpeg), 'image/jpeg');
    assert.ok(hasMetadata(jpeg));
    const clean = stripMetadata(jpeg);
    assert.equal(hasMetadata(clean), false);
    assert.ok(!clean.toString('latin1').includes('GPS'));
    assert.deepEqual(imageSize(clean), { width: 800, height: 600 });
    const webp = webpWithExif();
    assert.equal(sniffType(webp), 'image/webp');
    const cleanWebp = stripMetadata(webp);
    assert.equal(hasMetadata(cleanWebp), false);
    assert.deepEqual(imageSize(cleanWebp), { width: 1200, height: 900 });
    assert.equal(cleanWebp.readUInt32LE(4), cleanWebp.length - 8, 'the RIFF size is fixed');
    assert.equal(sniffType(Buffer.from('GIF89a......')), '');
  });

  test('the browser side: center crop, long side at most 1600 px, file checks', () => {
    assert.deepEqual(cropBox(4000, 3000, 'square'), { sx: 500, sy: 0, sw: 3000, sh: 3000 });
    assert.deepEqual(cropBox(3000, 4000, '4:3'), { sx: 0, sy: 875, sw: 3000, sh: 2250 });
    assert.deepEqual(fitSize(4000, 3000), { width: 1600, height: 1200 });
    assert.deepEqual(fitSize(3000, 4000, 480), { width: 360, height: 480 });
    assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 }, 'small photos are never made bigger');
    assert.equal(fileProblem({ type: 'image/gif', size: 10 }), 'Use a JPG, PNG or WebP photo.');
    assert.equal(fileProblem({ type: 'image/webp', size: 6 * 1024 * 1024 }), 'That photo is bigger than 5 MB. Choose a smaller one.');
    assert.equal(fileProblem({ type: 'image/png', size: 1000 }), '');
    assert.ok(ANSWER_WORDS.test('This is the correct one'));
    assert.ok(!ANSWER_WORDS.test('A ladybird on a rice leaf'));
  });
});

describe('question pictures (API)', () => {
  let ctx;
  let fx;
  let lessonId;
  const as = (who, method, url, body) => ctx.call(method, url, { token: fx.tokens[who], ...(body ? { body } : {}) });
  const setAccess = (permissions) => as('admin', 'PUT', `/admin/instructors/${fx.teachA._id}/permissions`, { permissions });

  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx?.stop(); });
  beforeEach(async () => {
    await Promise.all(Object.values(ctx.models).filter((model) => model?.deleteMany).map((model) => model.deleteMany({})));
    fx = await seedFixture(ctx);
    const created = await as('admin', 'POST', '/lessons', { moduleId: String(fx.module._id), title: 'Picture lesson', contentBody: '<p>Start.</p>' });
    lessonId = created.body._id;
  });

  const upload = (who = 'admin', image = dataUrl(jpegWithExif())) => as(who, 'POST', `/lessons/${lessonId}/pictures`, { image, thumb: dataUrl(jpegWithExif(320, 240)) });

  test('upload strips location data, answers a random id and serves the picture for a year', async () => {
    const saved = await upload();
    assert.equal(saved.status, 201, JSON.stringify(saved.body));
    assert.match(saved.body.pictureId, /^[a-f0-9]{24}$/);
    assert.equal(saved.body.width, 800);
    const stored = await ctx.models.LessonPicture.findOne({ key: saved.body.pictureId }).lean();
    assert.ok(!Buffer.from(stored.data.buffer).toString('latin1').includes('GPS'));
    const served = await fetch(`${ctx.base}/lesson-pictures/${saved.body.pictureId}`);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), 'image/jpeg');
    assert.match(served.headers.get('cache-control'), /max-age=31536000/);
    assert.equal(served.headers.get('cross-origin-resource-policy'), 'cross-origin');
    const bytes = Buffer.from(await served.arrayBuffer());
    assert.equal(hasMetadata(bytes), false);
    const thumb = await fetch(`${ctx.base}/lesson-pictures/${saved.body.pictureId}?size=thumb`);
    assert.equal(imageSize(Buffer.from(await thumb.arrayBuffer())).width, 320);
    assert.equal((await fetch(`${ctx.base}/lesson-pictures/${'f'.repeat(24)}`)).status, 404);
  });

  test('refuses other file types, pictures over 1600 px, students and editors without lesson content', async () => {
    assert.equal((await upload('admin', dataUrl(Buffer.from('GIF89a......'), 'image/gif'))).status, 400);
    const big = await upload('admin', dataUrl(jpegWithExif(2400, 1800)));
    assert.equal(big.status, 400);
    assert.match(big.body.message, /larger than 1600 px/);
    assert.equal((await upload('ana')).status, 403);
    await setAccess(['content.view', 'content.games']);
    assert.equal((await upload('teachA')).status, 403);
    await setAccess(['content.view', 'content.edit']);
    assert.equal((await upload('teachA')).status, 201);
  });

  async function saveDraft(fourAs) {
    const lesson = await ctx.models.Lesson.findById(lessonId).lean();
    return as('admin', 'PATCH', `/lessons/${lessonId}/four-a-draft`, { title: 'Picture lesson', fourAs, baseDraftRevision: lesson.fourAsDraft?.revision ?? 0 });
  }

  test('a picture needs its description, and the description cannot give the answer', async () => {
    const pictureId = (await upload()).body.pictureId;
    const noAlt = sampleGameFourAs({ activity: 'choice' });
    noAlt.activity.questions[0].image = { pictureId, alt: '' };
    const refused = await saveDraft(noAlt);
    assert.equal(refused.status, 400);
    assert.match(refused.body.message, /describe the picture/);
    const leaky = sampleGameFourAs({ activity: 'choice' });
    leaky.activity.questions[0].options[0].image = { pictureId, alt: 'The correct answer: sap' };
    const leak = await saveDraft(leaky);
    assert.equal(leak.status, 400);
    assert.match(leak.body.message, /without giving the answer/);
  });

  test('pictures in every type reach students with the version; keys never do; old questions stay the same', async () => {
    const pictureId = (await upload()).body.pictureId;
    const img = (alt) => ({ pictureId, alt, credit: 'Photo: AgriCore', width: 800, height: 600 });
    const fourAs = sampleGameFourAs({ activity: 'match', analysis: 'case-choice', application: 'farm-decision' });
    const match = fourAs.activity.questions[0];
    match.image = img('A rice field');
    match.left[0].image = img('Leaf with holes');
    match.right[1].text = '';
    match.right[1].image = img('Small green insects');
    fourAs.analysis.game.caseImage = img('Yellow pechay leaves');
    fourAs.analysis.questions[0].options[0].image = img('Underside of a leaf');
    fourAs.application.questions[0].image = img('Young pechay plants');
    fourAs.application.questions[0].options[1].image = img('A sprayer');
    const saved = await saveDraft(fourAs);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const published = await as('admin', 'POST', `/lessons/${lessonId}/four-a-publish`);
    assert.equal(published.status, 200, JSON.stringify(published.body));

    const view = (await as('ana', 'GET', `/lessons/${lessonId}`)).body.fourAs;
    assert.equal(view.activity.questions[0].image.alt, 'A rice field');
    assert.equal(view.activity.questions[0].left[0].image.pictureId, pictureId);
    assert.equal(view.activity.questions[0].right.find((item) => item.image?.alt === 'Small green insects').text, '');
    assert.equal(view.analysis.game.caseImage.credit, 'Photo: AgriCore');
    assert.equal(view.application.questions[0].options[1].image.alt, 'A sprayer');
    const text = JSON.stringify(view);
    assert.doesNotMatch(text, /"(matchKey|sortKey|orderKey|correctOptionId|answer|explanation|feedback)"/);
    for (const image of text.match(/"image":\{[^}]*\}/g) ?? []) {
      assert.doesNotMatch(image, /correct|right|wrong|answer/i, 'no answer words in picture fields');
      assert.deepEqual(Object.keys(JSON.parse(image.slice(8))).sort().filter((k) => !['pictureId', 'alt', 'credit', 'width', 'height', 'assetId'].includes(k)), []);
    }

    const version = await ctx.models.LessonVersion.findOne({ lessonId }).sort({ versionNumber: -1 }).lean();
    assert.equal(version.fourAs.activity.questions[0].image.pictureId, pictureId, 'the picture is saved with the lesson version');
    assert.ok(version.editedAt);

    // Answering still works the same with pictures in the items.
    const card = view.activity.questions[0];
    const pairs = card.left.map((left, i) => ({ left: left.id, right: `r${i + 1}` }));
    const graded = await as('ana', 'POST', `/lessons/${lessonId}/four-a/activity/answer`, { questionId: card.id, pairs });
    assert.equal(graded.status, 200, JSON.stringify(graded.body));
    assert.equal(graded.body.isCorrect, true, 'the server grades with its own key, pictures change nothing');
  });

  test('an older question without pictures looks exactly as before to students', () => {
    const old = { activity: { contentBody: '<p>x</p>', questions: [{ id: 'q1', heading: 'H', type: 'choice', prompt: 'P?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionId: 'a', explanation: 'E' }] } };
    assert.deepEqual(publicFourAs(old).activity.questions[0], { id: 'q1', heading: 'H', type: 'choice', prompt: 'P?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] });
  });
});
