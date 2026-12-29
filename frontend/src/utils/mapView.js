/**
 * The zoom and pan of a game map, kept in one small store outside React.
 *
 * The game creates one store when the level starts and hands it to the map.
 * Picking a tool, opening a panel or any re-render leaves it alone: only the
 * zoom buttons, a pinch, Ctrl+wheel, dragging, "Fit" and the tutorial change it.
 * zoom 1 is "fit": the whole map shows, centred, with no edge cut off.
 */
export const MAP_ZOOMS = Object.freeze([1, 1.5, 2, 3]);

export function createMapView() {
  let state = { zoom: 1, left: 0, top: 0 };
  const listeners = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = { ...state, ...patch };
      next.zoom = Math.max(MAP_ZOOMS[0], Math.min(MAP_ZOOMS[MAP_ZOOMS.length - 1], next.zoom));
      if (next.zoom === state.zoom && next.left === state.left && next.top === state.top) return;
      state = next;
      for (const fn of listeners) fn();
    },
    fit() { this.set({ zoom: 1, left: 0, top: 0 }); },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** The "contain" size of a map with the given aspect (width / height) inside a box: whole map, no cut edges. */
export function fitSize(boxWidth, boxHeight, aspect) {
  if (!(boxWidth > 0) || !(boxHeight > 0) || !(aspect > 0)) return { width: 0, height: 0 };
  const width = Math.min(boxWidth, boxHeight * aspect);
  return { width: Math.floor(width), height: Math.floor(width / aspect) };
}
