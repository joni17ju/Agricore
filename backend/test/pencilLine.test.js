/** The pencil line of the match pairs card: same seed, same hand; the ends stay on the cards. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { pencilPath, pointOn } from '../../frontend/src/utils/pencilLine.js';

const LINE = { x1: 100, y1: 30, x2: 128, y2: 162 };
const numbers = (d) => d.match(/-?[\d.]+/g).map(Number);

describe('pencil line', () => {
  test('the same pair always gives the same line, another pair another line', () => {
    assert.equal(pencilPath(LINE, 'a>b'), pencilPath({ ...LINE }, 'a>b'));
    assert.notEqual(pencilPath(LINE, 'a>b'), pencilPath(LINE, 'a>c'));
  });

  test('both ends sit exactly on the points, at every size', () => {
    for (const line of [LINE, { x1: 0, y1: 0, x2: 56, y2: 0 }, { x1: 10, y1: 400, x2: 38, y2: 20 }]) {
      for (const shift of [0, 1.6]) {
        const n = numbers(pencilPath(line, 'seed', { shift }));
        assert.deepEqual([n[0], n[1], n.at(-2), n.at(-1)], [line.x1, line.y1, line.x2, line.y2]);
      }
    }
  });

  test('the wobble is slight: never more than 2 px from the smooth curve', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const n = numbers(pencilPath(LINE, seed));
      for (let i = 1; i < 8; i += 1) {
        const at = pointOn(LINE, i / 8);
        const [x, y] = [n[2 + (i - 1) * 6 + 4], n[2 + (i - 1) * 6 + 5]];
        assert.ok(Math.hypot(x - at.x, y - at.y) <= 2, `${seed} point ${i}`);
      }
    }
  });
});
