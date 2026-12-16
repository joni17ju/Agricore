/**
 * Where a figure sits in the Abstraction. Pure (no DOM), so the lesson editor
 * and the server migration share it. A figure's anchor is a few words from
 * the top level block it follows; the lesson page puts the figure after the
 * first top level block whose text holds those words (lessonContent.jsx).
 */

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', deg: '°', times: '×', hellip: '…', middot: '·', minus: '−' };

/** The text of an HTML fragment, as the browser would show it (spaces folded). */
export function textOf(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr', 'col']);

/** The top level blocks of an HTML fragment: [{ tag, html, text }]. */
export function topBlocks(html) {
  const source = String(html ?? '');
  const blocks = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g;
  let depth = 0;
  let start = -1;
  let tag = null;
  let textStart = 0;
  let match;
  while ((match = tagRe.exec(source))) {
    const name = match[1].toLowerCase();
    const closing = match[0][1] === '/';
    const selfClosing = match[2] === '/' || VOID.has(name);
    if (depth === 0 && !closing) {
      const loose = textOf(source.slice(textStart, match.index));
      if (loose) blocks.push({ tag: '#text', html: loose, text: loose });
      if (selfClosing) {
        blocks.push({ tag: name, html: match[0], text: '' });
        textStart = tagRe.lastIndex;
        continue;
      }
      start = match.index;
      tag = name;
      depth = 1;
      continue;
    }
    if (selfClosing) continue;
    if (closing) {
      depth -= 1;
      if (depth === 0) {
        const piece = source.slice(start, tagRe.lastIndex);
        blocks.push({ tag, html: piece, text: textOf(piece) });
        textStart = tagRe.lastIndex;
      }
    } else depth += 1;
  }
  const rest = textOf(source.slice(textStart));
  if (rest) blocks.push({ tag: '#text', html: rest, text: rest });
  return blocks;
}

/** A short anchor for a block: its first words, enough to find it again. */
export function anchorFor(block) {
  const words = String(block?.text ?? '').split(' ');
  let anchor = '';
  for (const word of words) {
    const next = anchor ? `${anchor} ${word}` : word;
    if (next.length > 80) break;
    anchor = next;
  }
  return anchor;
}

const plain = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Index of the block the page would put a figure after (as lessonContent.jsx does), or -1. */
export function blockIndexFor(blocks, anchor) {
  const words = plain(anchor);
  if (!words) return -1;
  return blocks.findIndex((block) => plain(block.text).includes(words));
}

/**
 * The Abstraction's subsections, for "show this figure after": each heading
 * with the anchor of the last block before the next heading. The first entry
 * covers text before any heading.
 */
export function abstractionPlaces(html) {
  const blocks = topBlocks(html).filter((block) => block.text);
  const places = [];
  let current = null;
  blocks.forEach((block, index) => {
    if (/^h[1-6]$/.test(block.tag)) {
      current = { title: block.text, first: index, last: index };
      places.push(current);
    } else {
      if (!current) {
        current = { title: 'Start of the Abstraction', first: index, last: index };
        places.push(current);
      }
      current.last = index;
    }
  });
  return places.map((place) => ({ ...place, anchor: anchorFor(blocks[place.last]) }));
}

/** Which subsection (index in abstractionPlaces) a figure with this anchor shows in, or -1 (end). */
export function placeIndexFor(html, anchor) {
  const blocks = topBlocks(html).filter((block) => block.text);
  const at = blockIndexFor(blocks, anchor);
  if (at === -1) return -1;
  return abstractionPlaces(html).findIndex((place) => at >= place.first && at <= place.last);
}
