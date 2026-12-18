/**
 * Plain helpers for the Bug Lab specimen view (LensStage.jsx), kept apart so
 * the backend tests can load them without React.
 */

/** After this long with no new part found, the next ring pulses by itself. */
export const NUDGE_MS = 15000;

/** The next body part to find: the first one not found yet (the list follows the key's order). */
export function nextSpot(hotspots, found) {
  return (hotspots ?? []).find((h) => !found?.[h.id]) ?? null;
}

/**
 * The body part a tap lands on: the nearest ring whose tap area (its circle,
 * and never less than 44 px across on screen) holds the tap. hit is what
 * ImageInspector's onTap gives: x and y in percent, pxW the photo width on
 * screen in px.
 */
export function spotAt(hotspots, hit) {
  if (!hit) return null;
  const w = hit.pxW || 1;
  const h = hit.pxH || w;
  let best = null;
  for (const s of hotspots ?? []) {
    const dx = ((hit.x - s.x) / 100) * w;
    const dy = ((hit.y - s.y) / 100) * h;
    const d = Math.hypot(dx, dy);
    const reach = Math.max(((s.r ?? 4) / 100) * w, 22);
    if (d <= reach && (!best || d < best.d)) best = { s, d };
  }
  return best?.s ?? null;
}
