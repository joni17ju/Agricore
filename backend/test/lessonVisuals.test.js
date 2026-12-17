import assert from 'node:assert/strict';
import { test } from 'node:test';
import visuals from '../content/four-as/visuals.js';
import { applyEntries } from '../scripts/migrate-lesson-visuals.js';

const old = [{ id: 'a1', prompt: 'P1' }, { id: 'a2', prompt: 'P2' }, { id: 'a3', prompt: 'P3' }];
const entry = { replaces: 'a1', removes: 'a3', card: { id: 'a1m', kind: 'match', prompt: 'Tap' } };
const seedPrompt = (id) => ({ a1: 'P1', a2: 'P2', a3: 'P3' })[id];

test('a game card takes the place of one card and covers another; a second run changes nothing', () => {
  const first = applyEntries(old, [entry], { seedPrompt, assets: [] });
  assert.deepEqual(first.questions.map((q) => q.id), ['a1m', 'a2']);
  assert.equal(applyEntries(first.questions, [entry], { seedPrompt, assets: [] }).questions, null);
});

test('an edited card or a missing picture is left alone', () => {
  assert.equal(applyEntries([{ id: 'a1', prompt: 'changed' }, ...old.slice(1)], [entry], { seedPrompt, assets: [] }).questions, null);
  const pic = { ...entry, card: { ...entry.card, picture: { assetId: 'x' } } };
  assert.equal(applyEntries(old, [pic], { seedPrompt, assets: [{ assetId: 'x', url: '/a.jpg' }] }).questions, null, 'no credit');
  assert.ok(applyEntries(old, [pic], { seedPrompt, assets: [{ assetId: 'x', url: '/a.jpg', credit: 'Photo' }] }).questions);
});

test('every visual card is built and only Activity or Analysis changes', () => {
  for (const e of visuals) {
    assert.ok(e.card, `M${e.module} L${e.lesson}`);
    assert.ok(['activity', 'analysis'].includes(e.stage));
  }
});
