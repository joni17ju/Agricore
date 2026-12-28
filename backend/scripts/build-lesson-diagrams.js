/**
 * Draws the lesson diagrams (scripts/lib/diagrams) and writes, for each one:
 *   - the .svg the student reader shows (sharp at any size, real text), and
 *   - the picture at the URL the lessons already use, 1600 px wide, so the
 *     editor and any old page show the same drawing. No lesson text or stored
 *     URL changes.
 * It stops when a label leaves the drawing, leaves its box or covers another.
 *
 *   npm run build:lesson-diagrams            draw everything
 *   npm run build:lesson-diagrams -- --check only check that the files are current
 *   npm run build:lesson-diagrams -- --only w14-fig2 [--out folder]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Drawing } from './lib/diagrams/kit.js';
import first from './lib/diagrams/modules1to3.js';
import fourth from './lib/diagrams/module4.js';
import fifth from './lib/diagrams/module5.js';
import photos from './lib/diagrams/photos.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../../frontend/src/data/lessonDiagrams.js');
const LESSONS = join(dirname(fileURLToPath(import.meta.url)), '../../frontend/public/images/lessons');
const arg = (name) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : null; };
export const DIAGRAMS = { ...first, ...fourth, ...fifth, ...photos };
export const svgPath = (file) => file.replace(/\.(png|jpe?g)$/, '.svg');

export function drawDiagram(file) {
  const drawing = new Drawing();
  DIAGRAMS[file](drawing);
  return drawing.toSvg(file.split('/').pop().replace(/^w\d+-fig\d+-|\.\w+$/g, '').replace(/-/g, ' '));
}

/** Runs in the page: labels outside the drawing, or on top of each other. */
function labelProblems() {
  const svg = document.querySelector('svg');
  const area = svg.getBoundingClientRect();
  const scale = area.width / svg.viewBox.baseVal.width;
  const boxes = [...svg.querySelectorAll('text')].map((node) => ({ text: node.textContent, r: node.getBoundingClientRect(), size: Number(node.getAttribute('font-size')) }));
  const out = [];
  for (const [index, { text, r, size }] of boxes.entries()) {
    if (size < 13) out.push(`"${text}" is ${size} units`);
    if (r.left < area.left + 2 * scale || r.right > area.right - 2 * scale || r.top < area.top || r.bottom > area.bottom) out.push(`"${text}" leaves the drawing`);
    for (const other of boxes.slice(index + 1)) {
      const w = Math.min(r.right, other.r.right) - Math.max(r.left, other.r.left);
      const h = Math.min(r.bottom, other.r.bottom) - Math.max(r.top, other.r.top);
      if (w > scale && h > 4.5 * scale) out.push(`"${text}" covers "${other.text}"`);
    }
  }
  return out;
}

function creditRows() {
  const credits = JSON.parse(readFileSync(join(LESSONS, 'credits.json'), 'utf8'));
  return Object.keys(photos).map((file) => {
    const people = credits.filter((c) => c.file.startsWith(`${file}#`) && c.licence !== 'Public domain').map((c) => `${c.author} (${c.licence})`);
    return `  '${file}': ${JSON.stringify(`Photos: ${[...new Set(people)].join('; ')}`)},`;
  }).join('\n');
}

/** The list the reader uses: stored picture URL -> size of its drawing. */
export function manifest() {
  const rows = Object.keys(DIAGRAMS).map((file) => `  '${file}': ${drawDiagram(file).match(/height="(\d+)"/)[1]},`);
  return `/**
 * Lesson pictures that are our own diagrams, and the height of each drawing
 * (all are 1600 wide). Written by backend/scripts/build-lesson-diagrams.js:
 * do not edit by hand.
 */
const HEIGHTS = {
${rows.join('\n')}
};
const BASE = '/images/lessons/';

/** Who took the photos in a figure (the full list is on the Photo credits page). */
const CREDITS = {
${creditRows()}
};

/** The drawing that stands in for a stored picture URL, or null. */
export function diagramFor(src) {
  if (!src?.startsWith(BASE)) return null;
  const height = HEIGHTS[src.slice(BASE.length)];
  return height ? { src: src.replace(/\\.(png|jpe?g)$/, '.svg'), width: 1600, height } : null;
}

/** The credit line of a figure made of photos, or null. */
export const diagramCredit = (src) => CREDITS[src?.slice(BASE.length)] ?? null;
`;
}

async function main() {
  const only = arg('--only');
  const out = arg('--out') ?? LESSONS;
  const files = Object.keys(DIAGRAMS).filter((file) => !only || file.includes(only));
  if (process.argv.includes('--check')) {
    const old = files.filter((file) => !existsSync(join(LESSONS, svgPath(file))) || readFileSync(join(LESSONS, svgPath(file)), 'utf8') !== drawDiagram(file));
    if (readFileSync(SRC, 'utf8').replace(/\r\n/g, '\n') !== manifest()) old.push('the list in lessonDiagrams.js');
    console.log(old.length ? `Draw these again: ${old.join(', ')}` : `All ${files.length} lesson diagrams are current.`);
    process.exit(old.length ? 1 : 0);
  }
  if (!arg('--out')) writeFileSync(SRC, manifest());
  const { CHROME, FRONTEND } = await import('./check-responsive.js');
  const puppeteer = createRequire(join(FRONTEND, 'package.json'))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  let bad = 0;
  try {
    const page = await browser.newPage();
    for (const file of files) {
      const svg = drawDiagram(file);
      const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
      await page.setViewport({ width, height, deviceScaleFactor: 5 });
      await page.setContent(`<style>body{margin:0}svg{display:block;width:${width}px;height:${height}px}</style>${svg}`);
      const problems = await page.evaluate(labelProblems);
      if (problems.length) { bad += 1; console.log(`${file}\n  ${problems.join('\n  ')}`); }
      mkdirSync(dirname(join(out, file)), { recursive: true });
      writeFileSync(join(out, svgPath(file)), svg);
      await page.screenshot({ path: join(out, file), ...(file.endsWith('.png') ? {} : { type: 'jpeg', quality: 88 }) });
    }
  } finally { await browser.close(); }
  console.log(`${files.length} diagrams drawn, ${bad} with label problems.`);
  process.exit(bad ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
