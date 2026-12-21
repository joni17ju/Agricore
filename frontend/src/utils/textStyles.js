/**
 * The highlight styles lesson text uses, by name. Each one makes exactly the
 * markup the published (and AI made) lessons store, so a style applied in the
 * editor looks and saves the same as the original:
 *
 *   Key term          <strong> in running text: lesson.css draws the tan label
 *                     (World population, Current world population:).
 *   Yellow highlight  <mark style="background-color: #fde9b0">.
 *   Green, Blue, Pink the older highlight colours, at the exact hex their CSS paints.
 *
 * The styles replace each other: picking one on styled text changes it.
 */
import { LEGACY_HIGHLIGHTS } from './cssColor.js';

export const TEXT_STYLES = Object.freeze([
  { key: 'yellow', name: 'Yellow highlight', color: LEGACY_HIGHLIGHTS.amber, shortcut: 'Ctrl+Shift+H', hint: 'Numbers and facts to notice' },
  { key: 'key-term', name: 'Key term', color: null, shortcut: 'Ctrl+Shift+K', hint: 'Tan label, like "World population"' },
  { key: 'green', name: 'Green highlight', color: LEGACY_HIGHLIGHTS.green, shortcut: '', hint: '' },
  { key: 'blue', name: 'Blue highlight', color: LEGACY_HIGHLIGHTS.blue, shortcut: '', hint: '' },
  { key: 'pink', name: 'Pink highlight', color: LEGACY_HIGHLIGHTS.pink, shortcut: '', hint: '' },
]);

export const textStyleByKey = (key) => TEXT_STYLES.find((style) => style.key === key) ?? null;

/** The style at the caret or on the selection: a named highlight, a key term, or null. */
export function activeTextStyle(editor) {
  if (!editor) return null;
  if (editor.isActive('highlight')) {
    const color = String(editor.getAttributes('highlight').color ?? '').toLowerCase();
    return TEXT_STYLES.find((style) => style.color === color)?.key ?? 'custom';
  }
  return editor.isActive('bold') ? 'key-term' : null;
}

const LAST_KEY = 'agricore.textStyle';
export function readLastTextStyle() {
  try { return textStyleByKey(localStorage.getItem(LAST_KEY))?.key ?? 'yellow'; } catch { return 'yellow'; }
}
export function rememberTextStyle(key) {
  try { localStorage.setItem(LAST_KEY, key); } catch { /* storage off */ }
}
