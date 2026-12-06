/**
 * Whether the lesson editor's Theme panel is open, remembered per instructor
 * in localStorage. Every storage call is wrapped in try and catch (private
 * mode, a full quota or no window at all must never break the editor).
 */

/** Below this width the panel starts collapsed when nothing is saved. */
export const THEME_PANEL_WIDE_MIN = 1024;

export const themePanelKey = (userId) => `agricore.themePanel.${userId || 'anon'}`;

function storageOf(storage) {
  try {
    return storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  } catch {
    return null;
  }
}

/** The saved choice, or the default for the screen width: collapsed below 1024 px, open from 1024 px. */
export function readThemePanelOpen(userId, { storage, width } = {}) {
  try {
    const saved = storageOf(storage)?.getItem(themePanelKey(userId));
    if (saved === 'open') return true;
    if (saved === 'closed') return false;
  } catch {
    // Fall through to the default.
  }
  const w = width ?? (typeof window !== 'undefined' ? window.innerWidth : THEME_PANEL_WIDE_MIN);
  return w >= THEME_PANEL_WIDE_MIN;
}

export function saveThemePanelOpen(userId, isOpen, { storage } = {}) {
  try {
    storageOf(storage)?.setItem(themePanelKey(userId), isOpen ? 'open' : 'closed');
  } catch {
    // Not saved this time; the panel still works.
  }
}
