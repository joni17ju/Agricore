/**
 * Finds long dashes in text people read: an em dash (U+2014), an en dash
 * (U+2013), a double hyphen used as a dash ("word--word") and a spaced hyphen
 * used as a dash ("word - word"). Used by scripts/check-no-dashes.js and
 * scripts/fix-long-dashes.js, and by the tests.
 *
 * Source files are parsed (the oxc parser that ships with the frontend's
 * build tool), so only string literals, template text and JSX text are
 * looked at: comments, regular expressions, import paths and console output
 * never count.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');

const EM = '—';
const EN = '–';

/** Each kind of long dash, with a pattern that finds it in a piece of text. */
export const DASH_KINDS = Object.freeze([
  { kind: 'em dash', pattern: new RegExp(EM, 'g') },
  { kind: 'en dash', pattern: new RegExp(EN, 'g') },
  { kind: 'double hyphen', pattern: /(?<=[A-Za-z)])--(?=[A-Za-z(])|(?<=\w)\s--\s(?=\w)/g },
  { kind: 'spaced hyphen', pattern: /(?<=[A-Za-z0-9.,)'"’]) - (?=[A-Za-z0-9("'‘])/g },
]);

/** Every long dash in a piece of text, as [{ kind, index }]. */
export function findDashes(text) {
  if (typeof text !== 'string' || !text) return [];
  const found = [];
  for (const { kind, pattern } of DASH_KINDS) {
    pattern.lastIndex = 0;
    for (const m of text.matchAll(pattern)) found.push({ kind, index: m.index });
  }
  return found.sort((a, b) => a.index - b.index);
}

// Strings that only look like a dash: CSS maths, date formats, code.
const NOT_PROSE = [
  /^\s*calc\(|\bcalc\(|\bvar\(--/, // CSS
  /^[\w.-]+\s-\s[\w.-]+$/, // "a - b" arithmetic written as a string, e.g. in a formula
];

let parser;
function parse(file, code) {
  if (!parser) {
    const require = createRequire(path.join(ROOT, 'frontend/package.json'));
    parser = require(require.resolve('rolldown/utils'));
  }
  const lang = /\.jsx$/.test(file) ? 'jsx' : 'js';
  return parser.parseSync(file, code, { lang, sourceType: 'module' });
}

const lineOf = (code, index) => code.slice(0, index).split('\n').length;

/**
 * The text pieces of a JS/JSX file that people may read: string literals,
 * template text and JSX text. Skips console.* arguments, import and export
 * paths, object keys, and strings used as a CSS class or a key.
 */
export function sourceTexts(file, code) {
  const { program, errors } = parse(file, code);
  if (errors?.length) return { texts: [], error: errors[0].message };
  const texts = [];
  const visit = (node, parent, key) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const n of node) visit(n, parent, key);
      return;
    }
    if (node.type === 'CallExpression' && node.callee?.type === 'MemberExpression' && node.callee.object?.name === 'console') return;
    if (['ImportDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(node.type)) return;
    if (node.type === 'ExportNamedDeclaration' && node.source) return;
    if (node.type === 'Literal' && typeof node.value === 'string' && !node.regex) {
      if (key === 'key' && parent?.type === 'Property' && !parent.computed) return;
      if (parent?.type === 'JSXAttribute' && /^(className|class|id|href|src|to|type|name|role|htmlFor|style|d|viewBox|fill|stroke|transform|points|path|lang|rel|target|accept|autoComplete|inputMode|pattern)$/.test(parent.name?.name ?? '')) return;
      texts.push({ text: node.value, line: lineOf(code, node.start), start: node.start, end: node.end, node: 'string' });
    } else if (node.type === 'TemplateElement') {
      texts.push({ text: node.value?.cooked ?? node.value?.raw ?? '', line: lineOf(code, node.start), start: node.start, end: node.end, node: 'template' });
    } else if (node.type === 'JSXText') {
      texts.push({ text: node.value, line: lineOf(code, node.start), start: node.start, end: node.end, node: 'jsx' });
    }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end' || k === 'loc' || k === 'range') continue;
      const v = node[k];
      if (v && typeof v === 'object') visit(v, node, k);
    }
  };
  visit(program, null, null);
  return { texts };
}

/** Every string value in parsed JSON, with its path (keys are never text). */
export function jsonTexts(value, at = '') {
  const texts = [];
  const visit = (v, p) => {
    if (typeof v === 'string') texts.push({ text: v, path: p });
    else if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(x, p ? `${p}.${k}` : k);
  };
  visit(value, at);
  return texts;
}

/** The visible text of an HTML page: text between tags, and title, alt, content and aria-label values. */
export function htmlTexts(html) {
  const texts = [];
  const noComments = html.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
  for (const m of noComments.matchAll(/>([^<]+)</g)) texts.push({ text: m[1], line: lineOf(html, m.index) });
  for (const m of noComments.matchAll(/\s(?:content|alt|title|aria-label)="([^"]*)"/g)) texts.push({ text: m[1], line: lineOf(html, m.index) });
  return texts;
}

// A CSS class list ("btn btn--primary") is code, not prose.
const CLASS_LIST = /^[\s\w-]*$/;
const isClassList = (text) => CLASS_LIST.test(text) && /\w--\w/.test(text) && !/\s-\s/.test(text);
export const isProseLike = (text) => !NOT_PROSE.some((re) => re.test(text)) && !isClassList(text);

/**
 * A reference-list entry in lesson text (a numbered source, a DOI or a web
 * address): titles and page ranges there are quoted from the publication.
 */
export const isCitation = (text) => /^\s*\[\d+\]|https?:\/\/|doi\.org|^\s*[^.]{2,80}\.\s\(n\.d\.\)/.test(text);

/**
 * The readable pieces of a string. HTML is split into its blocks
 * (paragraphs, list items, headings) with the tags removed, so attribute
 * values and class names never count.
 */
export function pieces(text) {
  // Template pieces can start or end inside a tag, so an opening "<tag" is enough.
  if (!/<[a-z!/][a-z0-9-]*[\s>]|<[a-z][a-z0-9-]*$/i.test(text)) return [text];
  return text.split(/<\/(?:li|p|h[1-6]|td|th|figcaption|blockquote|button|span|div|small|strong|label)>|<br\s*\/?>/i).map((b) => b.replace(/<[^>]*>?/g, ' '));
}

// Folders and files whose strings people can read in the app (or that are written into the database).
export const SCAN_ROOTS = ['frontend/src', 'frontend/index.html', 'frontend/public/site.webmanifest', 'frontend/public/images', 'backend'];
const SKIP = /(^|\/)(node_modules|test|tests|backups|reports|dist|coverage|\.vite)(\/|$)|package(-lock)?\.json$|\.(test|spec)\.[cm]?jsx?$/;
// Developer tools whose text only a developer reads in a terminal.
// (longDashPhrases.js holds the old wording on purpose: it is what the fix looks for.)
const DEV_ONLY = /^backend\/scripts\/(?!lib\/)[^/]+\.(c?m?js)$|^backend\/scripts\/lib\/(dashScan|longDashes|longDashPhrases|moduleCovers|lessonFigures)\.js$|^backend\/content\/.*\/build-[^/]+\.cjs$/;

/** Project-relative files to scan. */
export function scanFiles(root = ROOT) {
  const out = [];
  const walk = (rel) => {
    if (SKIP.test(rel)) return;
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) return;
    const st = fs.statSync(abs);
    if (st.isDirectory()) {
      for (const e of fs.readdirSync(abs)) walk(rel ? `${rel}/${e}` : e);
    } else if (/\.(jsx?|mjs|cjs|json|html|webmanifest)$/.test(rel) && !DEV_ONLY.test(rel)) out.push(rel);
  };
  for (const r of SCAN_ROOTS) walk(r);
  return out.sort();
}

/**
 * Allowed on purpose. Each entry: a file (exact, project-relative) and
 * either a test for the text or `any: true`, with the reason.
 */
export const ALLOW = Object.freeze([
  // The dash characters themselves, used to find and replace dashes in typed text.
  { file: 'frontend/src/utils/richText.js', test: (t) => /^[–—\s|-]+$/.test(t), reason: 'character lists, not prose' },
  // Wikimedia Commons file names, kept exactly so the source can be found.
  { file: 'frontend/public/images/entomology/module-3/photos-manifest.json', test: (t) => /^File:/.test(t), reason: 'Commons file names' },
  { file: 'frontend/public/images/labelling/module-4/credits.json', test: (t, at) => /\.title$/.test(at) && /\.(jpe?g|png|webp)$/i.test(t), reason: 'Commons file names' },
]);

const allowed = (file, text, at) => ALLOW.some((a) => a.file === file && (a.any || a.test(text, at)));

/**
 * The long dashes in user-visible text of the given files:
 * [{ file, line, kind, text }].
 */
export function scanProject({ root = ROOT, files = scanFiles(root) } = {}) {
  const hits = [];
  const errors = [];
  for (const rel of files) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    let texts;
    if (/\.(json|webmanifest)$/.test(rel)) {
      try {
        texts = jsonTexts(JSON.parse(code)).map((t) => ({ ...t, line: null }));
      } catch (e) {
        errors.push(`${rel}: ${e.message}`);
        continue;
      }
    } else if (/\.html$/.test(rel)) texts = htmlTexts(code);
    else {
      const r = sourceTexts(rel, code);
      if (r.error) {
        errors.push(`${rel}: ${r.error}`);
        continue;
      }
      texts = r.texts;
    }
    for (const t of texts) {
      if (t.path && /(^|\.)(note|_comment|comment)$/.test(t.path)) continue; // notes for developers in data files
      for (const piece of pieces(t.text)) {
        const found = findDashes(piece);
        if (!found.length || !isProseLike(piece) || isCitation(piece) || allowed(rel, piece, t.path)) continue;
        for (const f of found) hits.push({ file: rel, line: t.line, path: t.path, kind: f.kind, text: piece.trim() });
      }
    }
  }
  return { hits, errors };
}

export const importFresh = (rel) => import(`${pathToFileURL(path.join(ROOT, rel)).href}?t=${Date.now()}`);
