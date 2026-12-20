/**
 * One small, complete sample of every game type (utils/fourAGames.js), used by
 * check:lesson-4as and the tests: each must publish, grade on the server and
 * reach students without any key. Not lesson content.
 */
const choice = (id, prompt, options, correct, extra = {}) => ({
  id, heading: '', type: 'choice', prompt, options, correctOptionId: correct, explanation: 'Look again at the example in the lesson.', ...extra,
});
const tf = (id, prompt, correct) => choice(id, prompt, [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }], correct);
const pairs = (id) => ({
  id, heading: '', type: 'choice', kind: 'match', prompt: 'Match each word to its meaning.', explanation: 'Each word goes with its meaning.',
  left: [{ id: 'l1', text: 'Pest' }, { id: 'l2', text: 'Host' }],
  right: [{ id: 'r1', text: 'Causes harm' }, { id: 'r2', text: 'Gives food and shelter' }],
  matchKey: [{ left: 'l1', right: 'r1' }, { left: 'l2', right: 'r2' }],
  options: [],
});

export const SAMPLE_ACTIVITY = Object.freeze({
  match: [pairs('m1')],
  flip: [choice('f1', 'Which word means a living thing that harms crops?', [{ id: 'a', text: 'Pest' }, { id: 'b', text: 'Host' }], 'a')],
  choice: [choice('c1', 'Which one is a pest?', [{ id: 'a', text: 'Aphid' }, { id: 'b', text: 'Ladybird' }], 'a')],
  'true-false': [tf('t1', 'Aphids suck plant sap.', 'true')],
  sort: [{
    id: 's1', heading: '', type: 'choice', kind: 'sort', prompt: 'Put each one in its group.', explanation: 'Insects have six legs.', options: [],
    groups: [{ id: 'g1', label: 'Insect' }, { id: 'g2', label: 'Not an insect' }],
    cards: [{ id: 'c1', text: 'Aphid' }, { id: 'c2', text: 'Spider' }, { id: 'c3', text: 'Beetle' }],
    sortKey: [{ card: 'c1', group: 'g1' }, { card: 'c2', group: 'g2' }, { card: 'c3', group: 'g1' }],
  }],
  order: [{
    id: 'o1', heading: '', type: 'choice', kind: 'order', prompt: 'Put the steps in order.', explanation: 'Look first, then act.', options: [],
    steps: [{ id: 'a', text: 'Look at the leaves' }, { id: 'b', text: 'Name the pest' }, { id: 'c', text: 'Choose a control' }],
    orderKey: ['a', 'b', 'c'],
  }],
  blank: [choice('b1', 'Aphids feed on plant ___.', [{ id: 'a', text: 'sap' }, { id: 'b', text: 'roots' }], 'a')],
});

export const SAMPLE_ANALYSIS = Object.freeze({
  'case-choice': [choice('a1', 'What should Mang Ben check first?', [{ id: 'a', text: 'The underside of the leaves' }, { id: 'b', text: 'The price of rice' }], 'a')],
  'case-true-false': [tf('a2', 'The yellow leaves are a sign of pest damage.', 'true')],
  'case-blank': [choice('a3', 'The insects under the leaves are ___.', [{ id: 'a', text: 'aphids' }, { id: 'b', text: 'bees' }], 'a')],
  // Think about it: a reflection prompt only (no scored questions).
  think: [],
});

export const SAMPLE_APPLICATION = Object.freeze({
  mission: [choice('p1', 'What is the best first step?', [{ id: 'a', text: 'Scout the field' }, { id: 'b', text: 'Spray at once' }], 'a')],
  'farm-decision': [choice('p2', 'Many aphids are on the young pechay. What do you do?', [
    { id: 'a', text: 'Spray water and check again in two days', feedback: 'Good: a gentle first step that keeps the helpful insects.' },
    { id: 'b', text: 'Spray a strong poison on every plant', feedback: 'Too strong: it also kills the ladybirds that eat aphids.' },
  ], 'a')],
});

const game = (gameType, extra = {}) => ({ gameType, title: 'Warm up', instructions: 'Tap to answer.', settings: { attempts: 2, shuffle: true, hints: true, feedbackCorrect: 'Great!', feedbackRetry: 'Try again.' }, ...extra });

/** A full card format lesson whose three sections use the given game types. */
export function sampleGameFourAs({ activity = 'match', analysis = 'case-choice', application = 'farm-decision' } = {}) {
  // A deep copy each time, so a caller that changes it never changes the samples.
  return structuredClone({
    activity: { contentBody: '<p>Let us warm up.</p>', questions: SAMPLE_ACTIVITY[activity], game: game(activity, activity === 'flip' ? { flipCards: [{ front: 'Pest', back: 'A living thing that harms crops' }, { front: 'Host', back: 'The plant a pest lives on' }] } : {}) },
    analysis: { contentBody: '<p>Read the case.</p>', questions: SAMPLE_ANALYSIS[analysis], game: game(analysis, { caseText: 'Mang Ben sees yellow leaves on his pechay.', thinkPrompt: 'What would you do first?' }) },
    abstraction: { contentBody: '<h2>Big idea</h2><p>Pests harm plants.</p>', questions: [] },
    application: { contentBody: '<p>Use it.</p>', questions: SAMPLE_APPLICATION[application], game: game(application), missionLevelNumber: null },
  });
}
