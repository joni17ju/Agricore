/** The home page words: the new slogan, simple text, no program name, and the old slogan nowhere. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('frontend/src/pages/LandingPage.jsx');
const html = read('frontend/index.html');
const readme = read('README.md');
/** What people see in the head: the title and every content value of the meta tags. */
const headText = (doc) => [...doc.matchAll(/<title>([^<]*)<\/title>|content="([^"]*)"/g)].map((m) => m[1] ?? m[2]).filter((t) => !/^width=/.test(t)).join('\n');
const DESCRIPTION = 'AgriCore helps you learn Principles of Crop Protection I with lessons and fun missions.';

describe('home page text', () => {
  test('the hero has the label, the headline and the line under it', () => {
    assert.match(page, /<Icon name="sprout" size=\{15\} \/> Principles of Crop Protection I/);
    for (const part of ['Learn it.', 'Play it.', 'Master it.']) assert.ok(page.includes(part), part);
    assert.ok(page.includes('Lessons and fun missions that help you understand pests, diseases and weeds.'));
  });
  test('the old slogan is nowhere on the site pages', () => {
    for (const text of [page, html, readme]) {
      assert.doesNotMatch(text, /learn by doing|you learn by <span>|hands-on practice/i);
    }
  });
  test('the title and the meta tags are updated', () => {
    assert.match(html, /<title>AgriCore: Learn it\. Play it\. Master it\.<\/title>/);
    assert.ok(html.includes(`<meta name="description" content="${DESCRIPTION}" />`));
    assert.ok(html.includes(`<meta property="og:description" content="${DESCRIPTION}" />`));
    assert.ok(html.includes(`<meta name="twitter:description" content="${DESCRIPTION}" />`));
    assert.match(html, /og:title" content="AgriCore: Learn it\. Play it\. Master it\./);
    assert.match(html, /twitter:title" content="AgriCore: Learn it\. Play it\. Master it\./);
    assert.match(page, /useDocumentTitle\('AgriCore: Learn it\. Play it\. Master it\.'\)/);
  });
  test('no program name on the home page or in the meta tags', () => {
    const head = headText(html);
    for (const text of [page, head]) assert.doesNotMatch(text, /BS Agri|B\.?S\.? in Agri|Bachelor of Science/i);
  });
  test('the lessons are never called short, and hard words are gone', () => {
    const head = headText(html);
    for (const text of [page, head]) {
      assert.doesNotMatch(text, /\bshort\b/i);
      assert.doesNotMatch(text, /interactive|hands-on|diagnostic|leverage|comprehensive/i);
    }
    assert.doesNotMatch(readme, /short (lessons?|modules?)/i);
  });
  test('no long dashes and not the banned word', () => {
    for (const text of [page, headText(html)]) {
      assert.ok(!/[\u2013\u2014]/.test(text));
      assert.ok(!text.toLowerCase().includes(['wiz', 'ard'].join('')));
    }
  });
});
