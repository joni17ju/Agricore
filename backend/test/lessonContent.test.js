import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandHtml, keepsOldText } from '../scripts/migrate-lesson-content.js';

const sections = [{ title: 'New part', html: '<h2>New part</h2><p>Added text.</p>' }];
const sources = [{ url: 'https://example.org/a', label: 'Source A.' }];

test('adds new subsections before References and extends References, only once', () => {
  const old = '<h2>Intro</h2><p>Old text.</p><h2>References</h2><ul><li>Old</li></ul>';
  const { html, added } = expandHtml(old, sections, sources);
  assert.deepEqual(added, ['New part']);
  assert.ok(html.indexOf('New part') < html.indexOf('References'));
  assert.ok(html.indexOf('https://example.org/a') > html.indexOf('References'));
  assert.ok(keepsOldText(old, html));
  assert.equal(expandHtml(html, sections, sources).html, html);
});

test('creates a References section when the lesson has none', () => {
  const { html } = expandHtml('<p>Only text.</p>', sections, sources);
  assert.match(html, /<h2>References<\/h2>\s*<ul>\s*<li>Source A\./);
});
