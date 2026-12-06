/**
 * The Bug Lab speed bonus rules (utils/speedBonus.js): the time limit, the
 * speed factor at 0%, 40%, 70%, 100% and past the limit, the XP multiplier,
 * the pass mark untouched, the improvement-only award on the total, and the
 * browser copy giving the same numbers.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speedFactor, speedXp, timeLimitOf } from '../utils/speedBonus.js';
import * as front from '../../frontend/src/utils/speedBonus.js';
import { calculateXpAward } from '../utils/gamification.js';

test('the time limit is the level value, or 90 seconds a specimen', () => {
  assert.equal(timeLimitOf({ timeLimitSeconds: 270 }), 270);
  assert.equal(timeLimitOf({ specimens: [{}, {}, {}] }), 270);
  assert.equal(timeLimitOf({}), 90);
});

test('speedFactor: 1 up to 40% of the limit, then a straight line to 0 at the limit, and 0 after', () => {
  const L = 270;
  assert.equal(speedFactor(0, L), 1);
  assert.equal(speedFactor(0.4 * L, L), 1);
  assert.ok(Math.abs(speedFactor(0.7 * L, L) - 0.5) < 1e-9);
  assert.equal(speedFactor(L, L), 0);
  assert.equal(speedFactor(L + 500, L), 0);
  assert.equal(speedFactor(-5, L), 1, 'a clock skew never gives more than 1');
});

test('XP is the accuracy XP times (0.8 + 0.2 x speedFactor)', () => {
  assert.deepEqual(speedXp({ maxXP: 150, score: 100, factor: 1 }), { accuracyXP: 120, speedBonusXP: 30, totalXP: 150 });
  assert.deepEqual(speedXp({ maxXP: 150, score: 100, factor: 0 }), { accuracyXP: 120, speedBonusXP: 0, totalXP: 120 });
  assert.deepEqual(speedXp({ maxXP: 150, score: 80, factor: 0.5 }), { accuracyXP: 96, speedBonusXP: 12, totalXP: 108 });
});

test('the pass mark is accuracy only, failed runs earn nothing, and replays pay only a better total', () => {
  const slow = speedXp({ maxXP: 150, score: 70, factor: 0 }).totalXP;
  assert.equal(calculateXpAward({ maxXP: 150, score: 70, isPassed: true, previousAttempts: [], runXP: slow }), slow, 'a slow 70 still passes and earns');
  assert.equal(calculateXpAward({ maxXP: 150, score: 60, isPassed: false, previousAttempts: [], runXP: 72 }), 0);
  const prev = [{ score: 100, isPassed: true, runXP: 120 }];
  assert.equal(calculateXpAward({ maxXP: 150, score: 100, isPassed: true, previousAttempts: prev, runXP: 150 }), 30);
  assert.equal(calculateXpAward({ maxXP: 150, score: 100, isPassed: true, previousAttempts: prev, runXP: 110 }), 0);
  assert.equal(calculateXpAward({ maxXP: 150, score: 100, isPassed: true, previousAttempts: [{ score: 100, isPassed: true }], runXP: 150 }), 0, 'an old attempt counts by its accuracy XP');
  assert.equal(calculateXpAward({ maxXP: 100, score: 90, isPassed: true, previousAttempts: [{ score: 80, isPassed: true }] }), 10, 'other games are unchanged');
});

test('the browser copy gives the same numbers', () => {
  for (const t of [0, 50, 108, 150, 189, 250, 270, 400]) assert.equal(front.speedFactor(t, 270), speedFactor(t, 270));
  for (const factor of [0, 0.25, 0.5, 1]) assert.deepEqual(front.speedXp({ maxXP: 150, score: 85, factor }), speedXp({ maxXP: 150, score: 85, factor }));
  assert.equal(front.timeLimitOf({ specimens: [1, 2, 3] }), timeLimitOf({ specimens: [1, 2, 3] }));
});
