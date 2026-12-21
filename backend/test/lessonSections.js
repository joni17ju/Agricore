/**
 * Every lesson section the app ships with, for the editor round-trip tests:
 * the seed lessons, their 4 A's sections, the expanded lesson text, the test
 * fixture lesson, and a sample of AI made lesson blocks.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildFourAs, STEP_INTROS } from '../content/four-as/helpers.js';
import expansions from '../content/lesson-expansions.js';
import { expandHtml } from '../scripts/migrate-lesson-content.js';

const DATA = path.resolve(import.meta.dirname, '..', '..', 'frontend', 'src', 'data');
const load = async (file) => (await import(pathToFileURL(path.join(DATA, file)).href)).default;

/** AI made lessons: objectives, callouts, figures, a highlight and a table, as the generator writes them. */
export const AI_SAMPLE = [
  '<ul class="lesson-objectives"><li>Define world population.</li><li>Explain how it affects food supply.</li></ul>',
  '<h2>World population</h2><p><strong>World population</strong> is the total number of people living on Earth at a given time.</p>',
  '<div data-callout="info"><p>The world has about 8.3 billion people.</p></div>',
  '<div data-callout="warning"><p>More people need more food from the same land.</p></div>',
  '<figure data-layout="center"><img src="https://example.org/pop.png" alt="Population chart"><figcaption>World population, 1950 to 2025.</figcaption></figure>',
  '<p><img src="https://example.org/field.png" alt="A rice field" data-layout="center"></p>',
  '<p>Current world population: <mark style="background-color: #fde9b0">8.3 billion</mark></p>',
  '<ul class="lesson-key-terms"><li><strong>Food security</strong>: enough safe food for everyone.</li></ul>',
  '<table><thead><tr><th>Order</th><th>Example</th></tr></thead><tbody><tr><td>Hemiptera</td><td>Aphids</td></tr></tbody></table>',
].join('');

export async function lessonSections() {
  const modules = await load('modules.js');
  const lessons = await load('lessons.js');
  const sections = [];
  const moduleOf = (lesson) => modules.find((item) => item._id === lesson.moduleId);
  for (const lesson of lessons) {
    const where = `M${moduleOf(lesson)?.moduleNumber} L${lesson.lessonNumber}`;
    sections.push({ name: `${where} seed lesson`, html: lesson.contentBody });
    const expansion = expansions.find((e) => e.module === moduleOf(lesson)?.moduleNumber && e.lesson === lesson.lessonNumber);
    if (expansion) sections.push({ name: `${where} expanded (Abstraction)`, html: expandHtml(lesson.contentBody, expansion.sections, expansion.sources).html });
    const { fourAs } = buildFourAs(lesson.contentBody, {}, lesson.mediaAssets ?? []);
    for (const [stage, value] of Object.entries(fourAs)) {
      if (stage !== 'abstraction') sections.push({ name: `${where} ${stage}`, html: value.contentBody });
    }
  }
  for (const [stage, html] of Object.entries(STEP_INTROS)) sections.push({ name: `step intro ${stage}`, html });
  sections.push({ name: 'AI made lesson blocks', html: AI_SAMPLE });
  return sections.filter((section) => section.html);
}
