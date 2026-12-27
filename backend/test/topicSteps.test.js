/** The topic card display rule: a finished topic shows 4/4; never "finished" with 0/4. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FOUR_A_STEPS, topicSteps } from '../../frontend/src/utils/topicSteps.js';
import { LESSON_STATE } from '../../frontend/src/constants/rules.js';

describe('topic card steps', () => {
  test('a finished topic with no stored steps (read before step tracking) shows 4 of 4', () => {
    const shown = topicSteps({ state: LESSON_STATE.COMPLETED, fourA: { steps: 0, stages: [] } });
    assert.equal(shown.count, 4);
    assert.deepEqual([...shown.done].sort(), FOUR_A_STEPS.map((s) => s.key).sort());
  });

  test('otherwise the real steps, segment by segment', () => {
    const shown = topicSteps({ state: LESSON_STATE.IN_PROGRESS, fourA: { steps: 2, stages: ['activity', 'abstraction'] } });
    assert.equal(shown.count, 2);
    assert.deepEqual([...shown.done], ['activity', 'abstraction']);
    assert.equal(topicSteps({ state: LESSON_STATE.AVAILABLE, fourA: { steps: 0, stages: [] } }).count, 0);
    assert.equal(topicSteps({ state: LESSON_STATE.AVAILABLE }).count, 0, 'no progress row yet');
  });

  test('the four segments are the 4 A\'s in order', () => {
    assert.deepEqual(FOUR_A_STEPS.map((s) => s.label), ['Activity', 'Analysis', 'Abstraction', 'Application']);
  });
});
