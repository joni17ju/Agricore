/**
 * The visual and game question kinds: graded on the server for right and wrong
 * answers, cleaned on save, and never a key in what a student receives.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanQuestions, evaluateFourAQuestion, publicFourAs } from '../utils/fourAs.js';

const base = { prompt: 'Look and answer.', explanation: 'Because the lesson says so.', sourceAnchor: 'Key terms', answerEvidence: 'x' };
const QUESTIONS = [
  { ...base, id: 'match', kind: 'match', left: [{ id: 'a', text: 'Injury' }, { id: 'b', text: 'Damage' }], right: [{ id: 'y', text: 'Loss of yield' }, { id: 'x', text: 'A chewed leaf' }], matchKey: [{ left: 'a', right: 'x' }, { left: 'b', right: 'y' }] },
  { ...base, id: 'sort', kind: 'sort', groups: [{ id: 'g1', label: 'Insects' }, { id: 'g2', label: 'Pathogens' }], cards: [{ id: 'c1', text: 'Corn borer' }, { id: 'c2', text: 'Rice blast' }, { id: 'c3', text: 'Pod borer' }], sortKey: [{ card: 'c1', group: 'g1' }, { card: 'c2', group: 'g2' }, { card: 'c3', group: 'g1' }] },
  { ...base, id: 'order', kind: 'order', steps: [{ id: 's2', text: 'Penetration' }, { id: 's1', text: 'Inoculation' }, { id: 's3', text: 'Infection' }], orderKey: ['s1', 's2', 's3'] },
  { ...base, id: 'spot', kind: 'spot', picture: { assetId: 'fig-1', ratio: 1.5 }, spotRegions: [{ cx: 0.3, cy: 0.4, rx: 0.15, ry: 0.15 }] },
  { ...base, id: 'pic', kind: 'picture-choice', options: [{ id: 'o1', text: 'Healthy', assetId: 'fig-1' }, { id: 'o2', text: 'Sick', assetId: 'fig-2' }], correctOptionId: 'o2' },
  { ...base, id: 'plain', picture: { assetId: 'fig-1' }, options: [{ id: 'o1', text: 'Yes' }, { id: 'o2', text: 'No' }], correctOptionId: 'o1' },
];
const clean = cleanQuestions(QUESTIONS, 'analysis');
const byId = Object.fromEntries(clean.map((q) => [q.id, q]));

test('each kind is graded on the server, right and wrong', () => {
  const cases = [
    ['match', { pairs: [{ left: 'a', right: 'x' }, { left: 'b', right: 'y' }] }, { pairs: [{ left: 'a', right: 'y' }, { left: 'b', right: 'x' }] }],
    ['sort', { placements: [{ card: 'c1', group: 'g1' }, { card: 'c2', group: 'g2' }, { card: 'c3', group: 'g1' }] }, { placements: [{ card: 'c1', group: 'g2' }, { card: 'c2', group: 'g2' }, { card: 'c3', group: 'g1' }] }],
    ['order', { order: ['s1', 's2', 's3'] }, { order: ['s2', 's1', 's3'] }],
    ['spot', { x: 0.35, y: 0.45 }, { x: 0.9, y: 0.9 }],
    ['pic', { optionId: 'o2' }, { optionId: 'o1' }],
    ['plain', { optionId: 'o1' }, { optionId: 'o2' }],
  ];
  for (const [id, right, wrong] of cases) {
    assert.equal(evaluateFourAQuestion(byId[id], right).isCorrect, true, `${id} right`);
    assert.equal(evaluateFourAQuestion(byId[id], wrong).isCorrect, false, `${id} wrong`);
    assert.equal(evaluateFourAQuestion(byId[id], {}).isCorrect, false, `${id} empty`);
  }
  assert.equal(evaluateFourAQuestion(byId.match, { pairs: [{ left: 'a', right: 'x' }] }).isCorrect, false, 'half the pairs is wrong');
  assert.equal(evaluateFourAQuestion(byId.spot, { x: 'a', y: 2 }).isCorrect, false, 'bad numbers');
});

test('what a student receives has no key of any kind', () => {
  const sent = publicFourAs({ activity: { contentBody: '', questions: clean }, analysis: { contentBody: '' }, abstraction: { contentBody: '' }, application: { contentBody: '' } });
  const text = JSON.stringify(sent);
  for (const secret of ['matchKey', 'sortKey', 'orderKey', 'spotRegions', 'correctOptionId', 'explanation', 'answerEvidence', 'sourceAnchor', '"cx"']) assert.doesNotMatch(text, new RegExp(secret), secret);
  const kinds = Object.fromEntries(sent.activity.questions.map((q) => [q.id, q]));
  assert.equal(kinds.match.left.length, 2);
  assert.equal(kinds.sort.groups.length, 2);
  assert.equal(kinds.order.steps.length, 3);
  assert.deepEqual(kinds.spot.picture, { assetId: 'fig-1', ratio: 1.5 });
  assert.equal(kinds.pic.options[1].assetId, 'fig-2');
  assert.equal(kinds.plain.kind, undefined, 'a question without a kind stays plain');
});

test('incomplete game cards are refused when publishing, kept in drafts', () => {
  assert.throws(() => cleanQuestions([{ ...QUESTIONS[0], matchKey: [{ left: 'a', right: 'x' }] }], 'activity'), /partner/);
  assert.throws(() => cleanQuestions([{ ...QUESTIONS[3], spotRegions: [{ cx: 0.5, cy: 0.5, rx: 0.02, ry: 0.02 }] }], 'activity'), /large enough/);
  assert.throws(() => cleanQuestions([{ ...QUESTIONS[1], sortKey: [] }], 'activity'), /every card/);
  assert.equal(cleanQuestions([{ id: 'd', kind: 'match' }], 'activity', { strict: false })[0].kind, 'match');
});

test('old questions without a kind clean exactly as before', () => {
  const [old] = cleanQuestions([{ id: 'q', prompt: 'P', explanation: 'E', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionId: 'a' }], 'activity');
  assert.equal(old.kind, undefined);
  assert.equal(old.picture, undefined);
  assert.deepEqual(old.options, [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }]);
});
