/**
 * Pencil lines for the match pairs card: a curve between two points with a
 * slight hand wobble. The wobble comes from the seed (the pair), so a line
 * never changes on a new render, and on a resize it only stretches. Both ends
 * stay exactly on the points.
 */
const POINTS = 9;

/** A small repeatable random source, from 0 to 1. */
function randomFrom(seed) {
  let h = 2166136261;
  for (const letter of String(seed)) h = Math.imul(h ^ letter.codePointAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const round = (n) => Math.round(n * 10) / 10;

/** A point on the smooth S curve from the left item to the right item. */
export function pointOn({ x1, y1, x2, y2 }, t) {
  const bend = Math.max(8, (x2 - x1) * 0.5);
  const u = 1 - t;
  return {
    x: u ** 3 * x1 + 3 * u * u * t * (x1 + bend) + 3 * u * t * t * (x2 - bend) + t ** 3 * x2,
    y: u * u * (1 + 2 * t) * y1 + t * t * (3 - 2 * t) * y2,
  };
}

/**
 * @param line { x1, y1, x2, y2 }
 * @param seed any text; the same seed gives the same hand
 * @param wobble how far the hand strays, in px
 * @param shift moves the middle of the line aside, for the second thin stroke
 */
export function pencilPath(line, seed, { wobble = 1.3, shift = 0 } = {}) {
  const random = randomFrom(seed);
  const long = Math.hypot(line.x2 - line.x1, line.y2 - line.y1) || 1;
  const reach = Math.min(wobble, long * 0.05);
  const points = Array.from({ length: POINTS }, (_, i) => {
    const t = i / (POINTS - 1);
    const at = pointOn(line, t);
    const before = pointOn(line, Math.max(0, t - 0.02));
    const after = pointOn(line, Math.min(1, t + 0.02));
    const size = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    const aside = (random() * 2 - 1) * reach * Math.min(1, Math.sin(Math.PI * t) * 2) + shift * Math.sin(Math.PI * t);
    return { x: at.x - ((after.y - before.y) / size) * aside, y: at.y + ((after.x - before.x) / size) * aside };
  });
  // The ends never move.
  points[0] = { x: line.x1, y: line.y1 };
  points[POINTS - 1] = { x: line.x2, y: line.y2 };
  let d = `M ${round(points[0].x)} ${round(points[0].y)}`;
  for (let i = 0; i < POINTS - 1; i += 1) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(POINTS - 1, i + 2)]];
    d += ` C ${round(p1.x + (p2.x - p0.x) / 6)} ${round(p1.y + (p2.y - p0.y) / 6)}, ${round(p2.x - (p3.x - p1.x) / 6)} ${round(p2.y - (p3.y - p1.y) / 6)}, ${round(p2.x)} ${round(p2.y)}`;
  }
  return d;
}
