/** Student pages share one background layer; a lesson keeps its own paper look. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { hasLeafBackground } from '../../frontend/src/utils/pageBackground.js';

const read = (path) => readFileSync(new URL(`../../frontend/src/${path}`, import.meta.url), 'utf8');

describe('student page background', () => {
  test('the same background on every student page except a lesson', () => {
    for (const path of ['/student', '/student/modules', '/student/modules/abc', '/student/modules/abc/mission', '/student/missions', '/student/leaderboard', '/student/profile', '/student/notifications']) assert.equal(hasLeafBackground(path), true, path);
    for (const path of ['/student/lessons/abc', '/student/lessons']) assert.equal(hasLeafBackground(path), false, path);
  });

  test('one layer fills the page area; the leaderboard has no background of its own', () => {
    const css = read('components/layout/layout.css');
    assert.match(css, /\.app-backdrop \{[^}]*position: absolute;[^}]*inset: 0;/);
    assert.match(css, /\.app-area \{ position: relative;/);
    assert.doesNotMatch(read('components/leaderboard/leaderboard.css'), /\.lb-page::before|--lb-leaf/);
  });
});
