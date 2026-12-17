/**
 * Writes the "Visual and game cards" table of docs/lesson-4as-review.md from
 * content/four-as/visuals.js (between the VISUALS markers):
 *   node scripts/write-lesson-visuals-review.js   (from backend/)
 */
import fs from 'node:fs';
import path from 'node:path';
import visuals from '../content/four-as/visuals.js';

const FILE = path.resolve(import.meta.dirname, '..', '..', 'docs', 'lesson-4as-review.md');
const START = '<!-- VISUALS START -->';
const END = '<!-- VISUALS END -->';
const cell = (value) => String(value ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const answerOf = (card) => {
  if (card.kind === 'match') return card.matchKey.map((pair) => `${card.left.find((l) => l.id === pair.left).text} = ${card.right.find((r) => r.id === pair.right).text}`).join('; ');
  if (card.kind === 'order') return card.orderKey.map((id) => card.steps.find((s) => s.id === id).text).join(', ');
  if (card.kind === 'spot') return `a tap on a leaf spot (${card.spotRegions.length} regions)`;
  return card.options?.find((o) => o.id === card.correctOptionId)?.text ?? '';
};
const rows = visuals.map((e) => `| ${e.module} | ${e.lesson} | ${e.stage} ${e.card.id} (replaces ${e.replaces}${e.removes ? `, covers ${e.removes}` : ''}) | ${e.card.kind} | ${e.card.picture?.assetId ?? 'none'} | ${cell(e.card.sourceAnchor)} | ${cell(answerOf(e.card))} | ${cell(e.confirm) || 'no'} |`);
const section = `${START}
## Visual and game cards (Activity and Analysis)

Each card replaces one card of the lesson and may cover a second one whose case it now holds, so no step has more cards than before. Match cards reuse the cases and answers of the two cards they replace, word for word. Only the lesson's own pictures are used (with their credits). Lessons that keep text cards: Module 2 Lesson 6 and Module 3 Lesson 6 (only two Activity cards), Module 3 Lesson 5 (three different kinds of questions) and Module 4 Lesson 5 (the answers are phrases, not lesson terms).

| Module | Lesson | Card | Kind | Picture | Source anchor | Correct answer | Needs instructor confirmation |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}
${END}`;
let doc = fs.readFileSync(FILE, 'utf8');
doc = doc.includes(START) ? doc.replace(new RegExp(`${START}[\\s\\S]*?${END}`), section) : `${doc.trimEnd()}\n\n${section}\n`;
fs.writeFileSync(FILE, doc);
console.log(`Wrote ${rows.length} visual cards to docs/lesson-4as-review.md`);
