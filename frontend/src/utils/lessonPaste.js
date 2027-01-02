/**
 * Clean HTML pasted into the lesson editor, so a paste keeps the lesson's own
 * look and drops everything else.
 *
 * - Copied inside the editor: the editor's own HTML (data-pm-slice) is kept
 *   exactly, so every block, picture setting and highlight survives.
 * - Copied from a lesson page or the Preview: the student page draws boxes,
 *   callouts, figures, tables and videos with its own markup. That markup is
 *   turned back into what the editor stores (see lessonContent.jsx).
 * - Word and Google Docs, and any other page: bold, italic, underline, links,
 *   headings, lists, tables and pictures are kept; fonts, colours, classes
 *   and inline styles are dropped. Only the lesson's named highlights stay.
 *
 * Pictures that live on another website are listed in `outside` so the
 * editor can copy them into the lesson; pictures the browser cannot load
 * (a file on someone's computer) are removed and counted.
 */
import { cleanWordHtml, isWordHtml } from './wordPaste.js';
import { LEGACY_HIGHLIGHTS } from './cssColor.js';
import { LESSON_LIST_STYLES, parseVideoUrl } from './richText.js';

const HIGHLIGHTS = new Set(Object.values(LEGACY_HIGHLIGHTS));
const LIST_CLASSES = new Set(Object.values(LESSON_LIST_STYLES));
const BOX_LABELS = { objectives: 'Learning objectives', terms: 'Key terms' };
const DROP = new Set(['STYLE', 'SCRIPT', 'META', 'LINK', 'TITLE', 'COLGROUP', 'COL', 'BUTTON', 'svg', 'SVG', 'IFRAME', 'NOSCRIPT', 'TEMPLATE', 'INPUT', 'SELECT', 'TEXTAREA']);
const KEEP_ATTRS = {
  A: ['href'],
  IMG: ['src', 'alt', 'data-layout'],
  UL: ['class'],
  FIGURE: ['data-layout', 'data-size', 'data-align', 'data-credit', 'data-href'],
  DIV: ['data-callout', 'data-video', 'data-id', 'data-card', 'data-size', 'data-title', 'data-notice', 'data-about', 'data-credit'],
  MARK: ['style'],
  P: ['data-align'],
  H2: ['data-align'],
  H3: ['data-align'],
  H4: ['data-align'],
};

export const isEditorHtml = (html) => /data-pm-slice/.test(html ?? '');
export const isGoogleDocsHtml = (html) => /id="docs-internal-guid-/.test(html ?? '');

/** "#fde9b0", "rgb(253, 233, 176)" → "#fde9b0"; anything else → null. */
export function hexColor(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  const hex = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) return hex[1].length === 3 ? `#${[...hex[1]].map((c) => c + c).join('')}` : raw;
  const rgb = raw.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (!rgb || (rgb[4] !== undefined && Number.parseFloat(rgb[4]) === 0)) return null;
  return `#${rgb.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}`;
}

const styleOf = (node, name) => {
  const match = (node.getAttribute?.('style') ?? '').match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'i'));
  return match ? match[1].trim() : '';
};
const unwrap = (node) => node.replaceWith(...node.childNodes);
const hasClass = (node, name) => node.classList?.contains(name);
const make = (doc, tag, children = []) => {
  const element = doc.createElement(tag);
  element.append(...children);
  return element;
};

/* ---------- The student page's markup → the editor's markup ---------- */

function fromLessonPage(doc) {
  const root = doc.body;
  // Things the page adds around the lesson text: Watch and learn cards, figure cards.
  root.querySelectorAll('.watch-card, .lesson-figure-inline, .rte-figure__handle, .builtin-figure').forEach((node) => node.remove());

  // Key terms drawn as a definition list → the key-terms list.
  for (const list of [...root.querySelectorAll('dl.lesson-terms')]) {
    const ul = make(doc, 'ul');
    ul.className = LESSON_LIST_STYLES.KEY_TERMS;
    for (const row of [...list.querySelectorAll('.lesson-terms__row')]) {
      const term = row.querySelector('dt');
      const meaning = row.querySelector('dd');
      const li = make(doc, 'li');
      if (term) li.append(make(doc, 'strong', [...term.childNodes]), doc.createTextNode(': '));
      if (meaning) li.append(...meaning.childNodes);
      ul.append(li);
    }
    (list.parentElement?.tagName === 'DIV' && list.parentElement.childElementCount === 1 ? list.parentElement : list).replaceWith(ul);
  }

  // Labelled boxes: the list inside keeps its class; a box made from an old
  // "Learning outcomes" section gets its heading back.
  for (const box of [...root.querySelectorAll('aside.lesson-box, aside[data-lesson-box]')]) {
    const label = box.querySelector(':scope > .lesson-box__label');
    const marked = box.querySelector(':scope > ul.lesson-objectives, :scope > ul.lesson-key-terms');
    if (label) {
      if (marked) label.remove();
      else label.replaceWith(make(doc, 'h2', [...label.childNodes]));
    }
    unwrap(box);
  }

  // Callouts: <div class="callout callout--tip"><span label/><div body/></div>.
  for (const callout of [...root.querySelectorAll('div.callout')]) {
    const variant = [...callout.classList].map((name) => name.match(/^callout--(info|warning|tip)$/)?.[1]).find(Boolean) ?? 'info';
    const body = callout.querySelector(':scope > .callout__body');
    const box = make(doc, 'div', body ? [...body.childNodes] : [...callout.childNodes].filter((n) => !hasClass(n, 'callout__label')));
    box.setAttribute('data-callout', variant);
    callout.replaceWith(box);
  }

  // Videos: the player → the stored video node.
  for (const player of [...root.querySelectorAll('figure.video-embed, .video-embed__frame')]) {
    if (!player.isConnected) continue;
    const video = parseVideoUrl(player.querySelector('iframe')?.getAttribute('src') ?? '');
    if (!video) { player.remove(); continue; }
    const node = make(doc, 'div');
    node.setAttribute('data-video', video.provider);
    node.setAttribute('data-id', video.id);
    (player.closest('figure.video-embed') ?? player).replaceWith(node);
  }
  for (const frame of [...root.querySelectorAll('iframe')]) {
    const video = parseVideoUrl(frame.getAttribute('src') ?? '');
    if (!video) continue;
    const node = make(doc, 'div');
    node.setAttribute('data-video', video.provider);
    node.setAttribute('data-id', video.id);
    frame.replaceWith(node);
  }

  // Figures: unwrap the enlarge button, drop "Figure 1.", read the credit line back.
  for (const figure of [...root.querySelectorAll('figure')]) {
    figure.querySelectorAll('.lesson-figure__zoom').forEach(unwrap);
    figure.querySelectorAll('.lesson-figure__num').forEach((node) => node.remove());
    const credit = figure.querySelector('.lesson-figure__credit');
    if (credit) {
      const link = credit.querySelector('a[href]');
      if (link) {
        figure.setAttribute('data-href', link.getAttribute('href'));
        link.remove();
      }
      const words = credit.textContent.replace(/\s*·\s*$/, '').replace(/\s+/g, ' ').trim();
      if (words) figure.setAttribute('data-credit', words);
      credit.remove();
    }
  }

  // Tables sit in a scroll box on the page.
  root.querySelectorAll('.lesson-table-scroll').forEach(unwrap);
}

/* ---------- Word, Google Docs and other pages ---------- */

/** Google Docs writes bold, italic and underline as styled spans. */
function styledSpans(doc) {
  for (const span of [...doc.body.querySelectorAll('span, font')]) {
    let inner = [...span.childNodes];
    const weight = styleOf(span, 'font-weight');
    const wrap = (tag) => { inner = [make(doc, tag, inner)]; };
    if (/^(bold|bolder|[6-9]00)$/i.test(weight)) wrap('strong');
    if (/italic/i.test(styleOf(span, 'font-style'))) wrap('em');
    if (/underline/i.test(styleOf(span, 'text-decoration') || styleOf(span, 'text-decoration-line'))) wrap('u');
    span.replaceWith(...inner);
  }
  // Google Docs wraps the whole paste in <b style="font-weight:normal">.
  for (const bold of [...doc.body.querySelectorAll('b')]) {
    if (/^(normal|[1-5]00)$/i.test(styleOf(bold, 'font-weight'))) unwrap(bold);
  }
}

/** A table cell keeps its text; paragraphs inside a cell become lines. */
function flattenCells(doc) {
  for (const cell of [...doc.body.querySelectorAll('td, th')]) {
    const blocks = [...cell.querySelectorAll(':scope > p, :scope > div, :scope > h1, :scope > h2, :scope > h3, :scope > h4')];
    blocks.forEach((block, index) => {
      if (index > 0) block.before(doc.createElement('br'));
      unwrap(block);
    });
    cell.querySelectorAll('ul, ol').forEach((list) => {
      [...list.children].forEach((item, index) => {
        if (index > 0) item.before(doc.createElement('br'));
        unwrap(item);
      });
      unwrap(list);
    });
  }
  // A table without a head row keeps its rows in a body.
  for (const table of [...doc.body.querySelectorAll('table')]) {
    for (const row of [...table.querySelectorAll(':scope > tr')]) {
      let body = table.querySelector(':scope > tbody');
      if (!body) { body = doc.createElement('tbody'); table.append(body); }
      body.append(row);
    }
  }
}

/** Drop attributes, fonts and colours; keep only what the lesson stores. */
function stripAttributes(node) {
  for (const element of [...node.querySelectorAll('*')]) {
    if (!element.isConnected) continue;
    if (DROP.has(element.tagName)) { element.remove(); continue; }
    const keep = KEEP_ATTRS[element.tagName] ?? [];
    for (const { name } of [...element.attributes]) {
      if (!keep.includes(name)) element.removeAttribute(name);
    }
    if (element.tagName === 'UL' && !LIST_CLASSES.has(element.getAttribute('class'))) element.removeAttribute('class');
    if (element.tagName === 'MARK') {
      // Only the lesson's named highlights keep their colour; any other colour becomes yellow.
      const color = hexColor(styleOf(element, 'background-color'));
      element.setAttribute('style', `background-color: ${color && HIGHLIGHTS.has(color) ? color : LEGACY_HIGHLIGHTS.amber}`);
    }
  }
}

function removeComments(root) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const comments = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((comment) => comment.remove());
}

/** Is this picture already part of AgriCore (its own uploads, its own pages)? */
export function isOwnPicture(src, apiBase = '') {
  const raw = String(src ?? '');
  if (/^data:image\//i.test(raw)) return true;
  if (raw.includes('/lesson-pictures/') || raw.includes('/question-pictures/')) return true;
  if (/^\/(?!\/)/.test(raw)) return true;
  try {
    const url = new URL(raw);
    if (apiBase && raw.startsWith(apiBase)) return true;
    return typeof window !== 'undefined' && url.origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * @param {string} html  the clipboard's text/html
 * @param {{ apiBase?: string }} options
 * @returns {{ html: string, droppedImages: number, outside: string[] }}
 */
export function prepareLessonPaste(html, { apiBase = '' } = {}) {
  if (!html || isEditorHtml(html)) return { html, droppedImages: 0, outside: [] };

  let source = html;
  let droppedImages = 0;
  if (isWordHtml(source)) {
    const word = cleanWordHtml(source);
    source = word.html;
    droppedImages += word.droppedImages;
  }
  const doc = new DOMParser().parseFromString(source, 'text/html');
  removeComments(doc.body);
  if (isGoogleDocsHtml(html)) {
    // Google Docs headings: Heading 1 is a lesson section, as from Word.
    for (const [from, to] of [['h3', 'h4'], ['h2', 'h3'], ['h1', 'h2'], ['h5', 'h4'], ['h6', 'h4']]) {
      doc.body.querySelectorAll(from).forEach((heading) => heading.replaceWith(make(doc, to, [...heading.childNodes])));
    }
  }
  fromLessonPage(doc);
  styledSpans(doc);
  flattenCells(doc);
  stripAttributes(doc.body);

  const outside = [];
  for (const img of [...doc.body.querySelectorAll('img')]) {
    const src = img.getAttribute('src') ?? '';
    if (/^https?:/i.test(src)) {
      if (!isOwnPicture(src, apiBase) && !outside.includes(src)) outside.push(src);
    } else if (!/^data:image\//i.test(src) && !/^\/(?!\/)/.test(src)) {
      droppedImages += 1;
      (img.parentElement?.tagName === 'FIGURE' ? img.parentElement : img).remove();
    }
  }
  return { html: doc.body.innerHTML, droppedImages, outside };
}

