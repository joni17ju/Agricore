/**
 * A small drawing kit for the lesson diagrams (scripts/build-lesson-diagrams.js).
 * Every diagram is 320 units wide and no text is smaller than 13 units, so the
 * labels stay at least 12 px on a 360 px phone, where a figure is about 298 px
 * wide. Text is real SVG text, never a picture of text.
 */
export const W = 320;
export const MIN_TEXT = 13;
const FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const TONES = {
  green: { fill: '#e1f1e1', stroke: '#2f7d32', ink: '#1d5a21' },
  leaf: { fill: '#c7e6c9', stroke: '#2f7d32', ink: '#1d5a21' },
  forest: { fill: '#2f7d32', stroke: '#1d5a21', ink: '#ffffff', text: '#ffffff' },
  amber: { fill: '#fff5d3', stroke: '#c98500', ink: '#754a00' },
  orange: { fill: '#ffe8cc', stroke: '#d96500', ink: '#943d00' },
  red: { fill: '#ffe1e2', stroke: '#c62828', ink: '#a11d1d' },
  blue: { fill: '#deedfb', stroke: '#1c65b8', ink: '#154e8f' },
  grey: { fill: '#eef1f3', stroke: '#4b5f69', ink: '#33444d' },
  brown: { fill: '#efe0d6', stroke: '#7b5142', ink: '#5c3a2e' },
  white: { fill: '#ffffff', stroke: '#4b5f69', ink: '#22312a' },
};
export const INK = '#22312a';
export const LINE = '#44565f';

// Arial advance widths (per 1000 units), enough to wrap text without a browser.
const WIDTHS = {};
const put = (chars, width) => { for (const char of chars) WIDTHS[char] = width; };
put('ijl', 222); put("'|", 200); put('fIt ./,:;!\\', 278); put('r()-"', 333); put('ckszvxyJ', 500);
put('abdeghnopqu0123456789L?_$', 556); put('+=<>~', 584); put('FTZ', 611); put('ABEKPSVXY&', 667);
put('CDHNRUw', 722); put('GOQ', 778); put('mM', 833); put('W', 944); put('%', 889);
export const textWidth = (value, size = MIN_TEXT, bold = false) => [...String(value)].reduce((sum, char) => sum + (WIDTHS[char] ?? 600), 0) * (size / 1000) * (bold ? 1.09 : 1.03);

export function wrap(value, width, size = MIN_TEXT, bold = false) {
  const lines = [];
  for (const part of String(value).split('\n')) {
    let line = '';
    for (const word of part.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, bold) > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n = (value) => Number(value.toFixed(2));
const attrs = (map) => Object.entries(map).filter(([, value]) => value !== undefined && value !== null).map(([key, value]) => ` ${key}="${typeof value === 'number' ? n(value) : value}"`).join('');
const LEAD = 1.27;

export class Drawing {
  constructor() { this.parts = []; this.y = 10; }

  add(...parts) { this.parts.push(...parts); return this; }

  el(tag, map) { return this.add(`<${tag}${attrs(map)}/>`); }

  text(x, y, value, { size = MIN_TEXT, bold = false, italic = false, fill = INK, anchor = 'middle', halo = false, rotate } = {}) {
    if (size < MIN_TEXT) throw new Error(`Text "${value}" is ${size}, smaller than ${MIN_TEXT}`);
    const map = {
      x, y, 'font-size': size, 'font-weight': bold ? 700 : undefined, 'font-style': italic ? 'italic' : undefined, fill, 'text-anchor': anchor === 'start' ? undefined : anchor,
      ...(halo ? { stroke: halo === true ? '#ffffff' : halo, 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke' } : {}),
      transform: rotate ? `rotate(${rotate} ${n(x)} ${n(y)})` : undefined,
    };
    return this.add(`<text${attrs(map)}>${esc(value)}</text>`);
  }

  /** Wrapped text whose top edge is y. Returns the bottom edge. */
  block(x, y, width, value, options = {}) {
    const size = options.size ?? MIN_TEXT;
    const lines = wrap(value, width, size, options.bold);
    lines.forEach((line, index) => this.text(x, y + size * (0.95 + index * LEAD), line, options));
    return y + lines.length * size * LEAD;
  }

  rect(x, y, width, height, tone = 'white', { r = 8, sw = 1.8, dash } = {}) {
    const { fill, stroke } = TONES[tone] ?? tone;
    return this.el('rect', { x, y, width, height, rx: r, fill, stroke, 'stroke-width': stroke ? sw : undefined, 'stroke-dasharray': dash });
  }

  line(points, { stroke = LINE, sw = 1.8, dash, arrow = false, curve } = {}) {
    const d = curve ?? points.map(([x, y], index) => `${index ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
    this.el('path', { d, fill: 'none', stroke, 'stroke-width': sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': dash });
    if (arrow) {
      const [x2, y2] = points.at(-1);
      const [x1, y1] = points.at(-2);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const tip = (side) => `${n(x2 - 8 * Math.cos(angle - side * 0.45))} ${n(y2 - 8 * Math.sin(angle - side * 0.45))}`;
      this.el('path', { d: `M${n(x2)} ${n(y2)}L${tip(1)}L${tip(-1)}Z`, fill: stroke, stroke, 'stroke-width': 1, 'stroke-linejoin': 'round' });
    }
    return this;
  }

  circle(cx, cy, r, fill, stroke, sw = 1.8) { return this.el('circle', { cx, cy, r, fill, stroke, 'stroke-width': stroke ? sw : undefined }); }

  oval(cx, cy, rx, ry, fill, stroke, { sw = 1.5, rotate } = {}) {
    return this.el('ellipse', { cx, cy, rx, ry, fill, stroke, 'stroke-width': stroke ? sw : undefined, transform: rotate ? `rotate(${rotate} ${n(cx)} ${n(cy)})` : undefined });
  }

  title(value, { fill = TONES.green.ink, size = 16 } = {}) {
    this.y = this.block(W / 2, this.y, W - 16, value, { size, bold: true, fill }) + 8;
    return this;
  }

  note(value, { italic = true, fill = '#44565f', size = MIN_TEXT } = {}) {
    this.y = this.block(W / 2, this.y, W - 20, value, { italic, fill, size }) + 6;
    return this;
  }

  cardParts(width, { title, body, extra, size = 14 }) {
    const inner = width - 14;
    return [
      ...(title ? [{ lines: wrap(title, inner, size, true), size, bold: true, ink: true }] : []),
      ...(body ? [{ lines: wrap(body, inner), size: MIN_TEXT }] : []),
      ...(extra ? [{ lines: wrap(extra, inner), size: MIN_TEXT, italic: true }] : []),
    ];
  }

  cardHeight(width, card) {
    return this.cardParts(width, card).reduce((sum, part) => sum + part.lines.length * part.size * LEAD + 3, 0) + 13;
  }

  /** A rounded box with a bold title, a body line and an optional italic line. Returns its height. */
  card(x, y, width, card, height = this.cardHeight(width, card)) {
    const tone = TONES[card.tone ?? 'white'];
    this.rect(x, y, width, height, card.tone ?? 'white');
    const natural = this.cardHeight(width, card);
    let top = y + 8 + (height - natural) / 2;
    for (const part of this.cardParts(width, card)) {
      for (const line of part.lines) {
        this.text(x + width / 2, top + part.size * 0.95, line, { size: part.size, bold: part.bold, italic: part.italic, fill: part.ink ? tone.ink : tone.text ?? INK });
        top += part.size * LEAD;
      }
      top += 3;
    }
    return height;
  }

  /** Cards side by side, all as tall as the tallest. Moves the pen down. Returns their boxes. */
  row(cards, { gap = 12, x = 8, width = W - 16, after = 12 } = {}) {
    const each = (width - gap * (cards.length - 1)) / cards.length;
    const height = Math.max(...cards.map((card) => this.cardHeight(each, card)));
    const boxes = cards.map((card, index) => {
      const left = x + index * (each + gap);
      this.card(left, this.y, each, card, height);
      return { x: left, y: this.y, w: each, h: height, cx: left + each / 2, cy: this.y + height / 2, right: left + each, bottom: this.y + height };
    });
    this.y += height + after;
    return boxes;
  }

  /** Full-width steps joined by arrows. */
  steps(cards, { x = 8, width = W - 16, gap = 18, arrow = true } = {}) {
    cards.forEach((card, index) => {
      const height = this.card(x, this.y, width, card);
      this.y += height;
      if (index < cards.length - 1) {
        if (arrow) this.line([[x + width / 2, this.y + 2], [x + width / 2, this.y + gap - 2]], { arrow: true });
        this.y += gap;
      }
    });
    this.y += 10;
    return this;
  }

  /**
   * A cycle in two columns, clockwise. Five steps: the first one on top, over
   * both columns. Six steps: three rows. Returns the boxes by step.
   */
  cycle(cards, { left = 8, right = W - 8, gapX = 26, gapY = 26 } = {}) {
    const boxes = [];
    const odd = cards.length % 2 === 1;
    const place = (indexes) => {
      const wide = indexes.length === 1;
      const row = this.row(indexes.map((index) => cards[index]), { x: wide ? 94 : left, width: wide ? W - 188 : right - left, gap: gapX, after: gapY });
      indexes.forEach((index, at) => { boxes[index] = row[at]; });
    };
    if (odd) { place([0]); place([4, 1]); place([3, 2]); } else { place([0, 1]); place([5, 2]); place([4, 3]); }
    const down = (a, b) => this.line([[a.cx, a.bottom + 3], [a.cx, b.y - 3]], { arrow: true, sw: 2.2 });
    const up = (a, b) => this.line([[a.cx, a.y - 3], [a.cx, b.bottom + 3]], { arrow: true, sw: 2.2 });
    const across = (a, b) => {
      const y = Math.min(a.cy, b.cy);
      return this.line(a.x < b.x ? [[a.right + 3, y], [b.x - 3, y]] : [[a.x - 3, y], [b.right + 3, y]], { arrow: true, sw: 2.2 });
    };
    if (odd) {
      this.line([[boxes[0].right + 3, boxes[0].cy], [boxes[1].cx + 6, boxes[0].cy], [boxes[1].cx + 6, boxes[1].y - 3]], { arrow: true, sw: 2.2 });
      down(boxes[1], boxes[2]); across(boxes[2], boxes[3]); up(boxes[3], boxes[4]);
      this.line([[boxes[4].cx - 6, boxes[4].y - 3], [boxes[4].cx - 6, boxes[0].cy], [boxes[0].x - 3, boxes[0].cy]], { arrow: true, sw: 2.2 });
    } else {
      across(boxes[0], boxes[1]); down(boxes[1], boxes[2]); down(boxes[2], boxes[3]); across(boxes[3], boxes[4]); up(boxes[4], boxes[5]); up(boxes[5], boxes[0]);
    }
    this.y += 10 - gapY;
    return boxes;
  }

  /** Chart axes. Returns functions that turn a value into a position. */
  axes({ x = 44, y, w = W - 56, h, xr, yr, xt = [], yt = [], xl, yl, xf = String, yf = String, grid = true }) {
    const px = (value) => x + ((value - xr[0]) / (xr[1] - xr[0])) * w;
    const py = (value) => y + h - ((value - yr[0]) / (yr[1] - yr[0])) * h;
    for (const tick of yt) {
      if (grid) this.line([[x, py(tick)], [x + w, py(tick)]], { stroke: '#dfe5e2', sw: 1 });
      this.text(x - 6, py(tick) + 4.5, yf(tick), { anchor: 'end' });
    }
    this.line([[x, y], [x, y + h], [x + w, y + h]], { sw: 1.5 });
    for (const tick of xt) {
      this.line([[px(tick), y + h], [px(tick), y + h + 4]], { sw: 1.5 });
      this.text(px(tick), y + h + 18, xf(tick));
    }
    if (yl) this.text(16, y + h / 2, yl, { rotate: -90 });
    this.y = y + h + (xt.length ? 22 : 8);
    if (xl) this.y = this.block(x + w / 2, this.y + 2, w + 30, xl) + 8;
    return { px, py };
  }

  plot(points, { stroke, sw = 3, dash } = {}) { return this.line(points, { stroke, sw, dash }); }

  legend(items) {
    for (const { color, text, line, dash } of items) {
      if (line) this.line([[12, this.y + 8], [34, this.y + 8]], { stroke: color, sw: 3.2, dash });
      else this.rect(14, this.y + 1, 16, 14, { fill: color, stroke: '#44565f' }, { r: 3, sw: 1 });
      this.y = this.block(42, this.y, W - 54, text, { anchor: 'start' }) + 5;
    }
    this.y += 4;
    return this;
  }

  toSvg(label) {
    const height = Math.ceil(this.y + 2);
    const scale = 5;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${height * scale}" viewBox="0 0 ${W} ${height}" font-family="${FONT}" role="img" aria-label="${esc(label).replace(/"/g, '&quot;')}">`
      + `<rect width="${W}" height="${height}" fill="#ffffff"/>${this.parts.join('')}</svg>\n`;
  }
}

export const range = (from, to, count) => Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);
