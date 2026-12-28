/** Small plant and insect drawings shared by the lesson diagrams. */
const GREEN = '#2f7d32';
const LEAF = '#7cc47f';
const SOIL = { fill: '#dcc7a4', stroke: '#8a6a45' };
const ROOT = '#7b5142';

export const soil = (d, x, y, w, h) => d.rect(x, y, w, h, SOIL, { r: 3, sw: 1.2 });

/** A leafy plant that stands on the ground line. */
export function leafy(d, x, ground, { h = 60, color = GREEN, leaf = LEAF } = {}) {
  d.line([[x, ground], [x, ground - h]], { stroke: color, sw: 2.6 });
  for (const [at, side] of [[0.3, 1], [0.38, -1], [0.62, 1], [0.7, -1]]) d.oval(x + side * 8, ground - h * at - 3, 8, 4.4, leaf, color, { rotate: side * -25, sw: 1.2 });
  d.oval(x, ground - h - 5, 4.4, 8, leaf, color, { sw: 1.2 });
}

/** A tuft of narrow leaves (rice or a grass). */
export function tuft(d, x, ground, { h = 60, color = GREEN, blades = 7, spread = 26 } = {}) {
  for (let index = 0; index < blades; index += 1) {
    const t = blades === 1 ? 0 : (index / (blades - 1)) * 2 - 1;
    d.line([[x + t * 2, ground], [x + t * spread, ground - h * (1 - 0.16 * t * t)]], { stroke: color, sw: 2.4 });
  }
}

const roots = (d, x, y, h = 20) => { for (const dx of [-5, 0, 5]) d.line([[x, y], [x + dx, y + h - Math.abs(dx)]], { stroke: ROOT, sw: 1.3 }); };

export function rhizome(d, x, ground, w) {
  soil(d, x, ground, w, 56);
  const y = ground + 26;
  d.line([[x + 12, y], [x + w - 12, y]], { stroke: ROOT, sw: 5 });
  for (const at of [0.2, 0.5, 0.8]) {
    d.line([[x + w * at, y], [x + w * at, ground]], { stroke: ROOT, sw: 2.2 });
    roots(d, x + w * at, y + 2);
    tuft(d, x + w * at, ground, { h: 44, blades: 3, spread: 10 });
  }
}

export function stolon(d, x, ground, w) {
  soil(d, x, ground, w, 56);
  const a = x + w * 0.2;
  const b = x + w * 0.8;
  const mid = (a + b) / 2;
  d.line([], { stroke: ROOT, sw: 4, curve: `M${a} ${ground - 1}Q${(a + mid) / 2} ${ground - 20} ${mid} ${ground - 1}Q${(b + mid) / 2} ${ground - 20} ${b} ${ground - 1}` });
  for (const at of [a, mid, b]) { roots(d, at, ground, 26); tuft(d, at, ground - 1, { h: 44, blades: 3, spread: 10 }); }
}

export function tubers(d, x, ground, w) {
  soil(d, x, ground, w, 56);
  const y = ground + 32;
  d.line([[x + w * 0.2, y], [x + w * 0.8, y]], { stroke: ROOT, sw: 2.6 });
  for (const at of [0.2, 0.5, 0.8]) {
    d.line([[x + w * at, y], [x + w * at, ground]], { stroke: ROOT, sw: 2 });
    d.oval(x + w * at, y, 10, 8, '#8d6458', '#4d3027');
    tuft(d, x + w * at, ground, { h: 44, blades: 3, spread: 9 });
  }
}

export function bulb(d, x, ground, w) {
  soil(d, x, ground, w, 56);
  const cx = x + w / 2;
  tuft(d, cx, ground + 4, { h: 50, blades: 3, spread: 16 });
  roots(d, cx, ground + 36, 16);
  d.oval(cx, ground + 22, 12, 17, '#f5f1ea', ROOT);
  d.line([], { stroke: ROOT, sw: 1, curve: `M${cx} ${ground + 6}Q${cx - 10} ${ground + 22} ${cx} ${ground + 38}M${cx} ${ground + 6}Q${cx + 10} ${ground + 22} ${cx} ${ground + 38}` });
}

export function egg(d, x, y) { d.oval(x, y, 10, 14, '#fbf3dc', '#44392a'); }

export function insect(d, x, y, { wings = false, color = '#cfe8d0', edge = '#2f7d32' } = {}) {
  for (const dx of [-10, 0, 10]) d.line([[x + dx, y + 6], [x + dx - 5, y + 14], [x + dx - 7, y + 21]], { stroke: '#44392a', sw: 1.5 });
  d.oval(x + 2, y, 22, 9, color, edge);
  d.circle(x - 23, y - 1, 7, color, edge, 1.5);
  d.circle(x - 25, y - 3, 1.8, '#22312a');
  d.line([[x - 27, y - 6], [x - 36, y - 15]], { stroke: '#44392a', sw: 1.3 });
  d.line([[x - 24, y - 7], [x - 30, y - 18]], { stroke: '#44392a', sw: 1.3 });
  if (wings) { d.oval(x + 12, y - 9, 24, 7, '#e6f1fb', '#1c65b8', { rotate: -10 }); }
}

export function larva(d, x, y) {
  for (const dx of [18, 9, 0, -9]) d.circle(x + dx, y, 8, '#cfe8d0', '#2f7d32', 1.5);
  d.circle(x - 18, y - 1, 8, '#b1d9b4', '#2f7d32', 1.5);
  d.circle(x - 21, y - 3, 1.6, '#22312a');
}

export function pupa(d, x, y) {
  d.oval(x, y, 21, 11, '#dcc3a6', '#7b5142', { rotate: 12 });
  for (const dx of [-6, 2, 10]) d.line([[x + dx - 2, y - 8], [x + dx + 2, y + 9]], { stroke: '#7b5142', sw: 1 });
}
