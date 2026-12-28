import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVideo, youtubeIds } from '../scripts/check-lesson-videos.js';

test('finds YouTube ids in links, embeds and the editor placeholder', () => {
  const text = 'see https://www.youtube.com/watch?v=05ITJlgPcR0 and https://youtu.be/Rdq4Lohi3XQ '
    + '<iframe src="https://www.youtube-nocookie.com/embed/6TGNIMEPS2k?rel=0"></iframe> '
    + '<div data-video=\\"youtube\\" data-id=\\"xmD8Uqywm3o\\"></div> <div data-id="j8vD_VUGXYI" data-video="youtube"></div> '
    + '<div data-video="vimeo" data-id="123456789"></div>';
  assert.deepEqual(youtubeIds(text).sort(), ['05ITJlgPcR0', '6TGNIMEPS2k', 'Rdq4Lohi3XQ', 'j8vD_VUGXYI', 'xmD8Uqywm3o'].sort());
});

test('reads the oEmbed answer: 200 ok, 401 embedding off, 404 not found, no answer', async () => {
  const fake = (status) => async () => ({ status });
  assert.equal((await checkVideo('05ITJlgPcR0', fake(200))).ok, true);
  assert.match((await checkVideo('05ITJlgPcR0', fake(401))).why, /embedding turned off/);
  assert.match((await checkVideo('05ITJlgPcR0', fake(404))).why, /not found/);
  const down = await checkVideo('05ITJlgPcR0', async () => { throw new Error('offline'); });
  assert.equal(down.ok, null);
});
