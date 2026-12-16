/**
 * npm run check:lesson-content
 * Checks the lesson content expansion (backend/content/lesson-expansions.js):
 * every lesson is either expanded or listed as already thorough, every source
 * URL is recorded in docs/lesson-content-review.md, every expanded lesson adds
 * References, the migration only adds text, and there are no long dashes.
 */
import fs from 'node:fs';
import path from 'node:path';
import entries, { THOROUGH } from '../content/lesson-expansions.js';
import { expandHtml, keepsOldText } from './migrate-lesson-content.js';

const LESSONS = { 1: 5, 2: 6, 3: 6, 4: 7, 5: 4 };
const doc = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'docs', 'lesson-content-review.md'), 'utf8');
const problems = [];
const expanded = new Set(entries.map((e) => `${e.module}-${e.lesson}`));
for (const [m, n] of Object.entries(LESSONS)) {
  for (let l = 1; l <= n; l += 1) {
    const key = `${m}-${l}`;
    if (!expanded.has(key) && !THOROUGH[key]) problems.push(`Module ${m} Lesson ${l}: not expanded and not listed as thorough`);
  }
}
const sample = '<h2>What it is</h2><p>Old text stays. Another line.</p><h2>References</h2><ul><li>Old source</li></ul>';
for (const e of entries) {
  const where = `Module ${e.module} Lesson ${e.lesson}`;
  if (!e.sources.length) problems.push(`${where}: no sources for References`);
  for (const s of e.sources) if (!doc.includes(s.url)) problems.push(`${where}: ${s.url} not in docs/lesson-content-review.md`);
  for (const s of e.sections) if (/[–—]/.test(s.html)) problems.push(`${where}: long dash in "${s.title}"`);
  const { html } = expandHtml(sample, e.sections, e.sources);
  if (!keepsOldText(sample, html)) problems.push(`${where}: expansion removes old text`);
  if (!e.sources.every((s) => html.includes(s.url))) problems.push(`${where}: References not extended`);
  if (expandHtml(html, e.sections, e.sources).added.length) problems.push(`${where}: a second run would add text again`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Lesson content ok: ${entries.length} lessons expanded, ${Object.keys(THOROUGH).length} already thorough.`);
