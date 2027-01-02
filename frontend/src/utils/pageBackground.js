/**
 * Student pages share one light leaf background over the whole page area
 * (.app-backdrop in layout.css). A lesson keeps its own paper look, and a
 * mission plays outside this layout.
 */
export function hasLeafBackground(pathname) {
  return !/^\/student\/lessons(\/|$)/.test(pathname);
}
