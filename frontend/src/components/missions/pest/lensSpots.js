/**
 * Plain helpers for the Bug Lab specimen view (LensStage.jsx), kept apart so
 * the backend tests can load them without React.
 */

/** Show me rings one part for this long, then the ring is gone. */
export const SHOW_MS = 3000;
/** The "Not here" cue stays this long. */
export const MISS_MS = 2200;
/** A tap this close to a part (px on screen, at any zoom) finds it. */
export const REACH_PX = 44;

/** The next body part to find: the first one not found yet (the list follows the key's order). */
export function nextSpot(hotspots, found) {
  return (hotspots ?? []).find((h) => !found?.[h.id]) ?? null;
}

/**
 * The body part a tap lands on, or null: the nearest part whose tap area (its
 * circle, and never less than 44 px around it on screen) holds the tap. A part
 * still to find wins over a found one. hit is what ImageInspector's onTap
 * gives: x and y in percent, pxW and pxH the photo's size on screen in px.
 */
export function spotAt(hotspots, hit, found = {}) {
  if (!hit) return null;
  const w = hit.pxW || 1;
  const h = hit.pxH || w;
  let best = null;
  for (const s of hotspots ?? []) {
    const d = Math.hypot(((hit.x - s.x) / 100) * w, ((hit.y - s.y) / 100) * h);
    if (d > Math.max(((s.r ?? 4) / 100) * w, REACH_PX)) continue;
    // A tap right on a found part's own circle is about that part.
    const inside = d <= Math.max(((s.r ?? 4) / 100) * w, 22);
    const rank = found?.[s.id] ? (inside ? 1 : 2) : (inside ? 0 : 1);
    if (!best || rank < best.rank || (rank === best.rank && d < best.d)) best = { s, d, rank };
  }
  return best?.s ?? null;
}
