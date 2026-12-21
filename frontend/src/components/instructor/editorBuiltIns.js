/**
 * Built in figures (the "Watch and learn" video cards) inside the editor.
 *
 * They are not part of the lesson text: the lesson keeps each one in its
 * media list with an anchor, the words of the paragraph it follows, and the
 * student page draws it after the first block holding those words (see
 * renderLessonContent). The editor shows each card in the same place as a
 * locked block: "Built in figure. You can move or remove it.", with Move up,
 * Move down, Remove and Edit settings. Moving changes the anchor only.
 */
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const BUILT_IN_KEY = new PluginKey('builtInFigures');
const plain = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The anchor words for a block: the start of its text. */
export const anchorFor = (node) => node.textContent.replace(/\s+/g, ' ').trim().slice(0, 80);

/** Top level block index each card follows (as the student page places it). */
export function builtInPlaces(doc, items) {
  const texts = [];
  doc.forEach((node) => texts.push(plain(node.textContent)));
  return items.map((item) => {
    const words = plain(item.anchor);
    const found = words ? texts.findIndex((text) => text.includes(words)) : -1;
    return found === -1 ? texts.length - 1 : found;
  });
}

/** The nearest block above or below with text, to anchor a moved card to. */
export function neighbourAnchor(doc, index, direction) {
  for (let i = index + direction; i >= 0 && i < doc.childCount; i += direction) {
    const words = anchorFor(doc.child(i));
    if (words) return words;
  }
  return null;
}

const ICONS = {
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

function cardDom(item, index, count, storage, view) {
  const card = document.createElement('div');
  card.className = 'builtin-figure';
  card.contentEditable = 'false';
  card.tabIndex = 0;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', `Built in figure: ${item.title || 'Watch and learn'}`);
  card.dataset.assetId = item.assetId;
  card.innerHTML = `
    <div class="builtin-figure__head"><span class="builtin-figure__kind">Watch and learn</span><strong class="builtin-figure__title"></strong></div>
    <p class="builtin-figure__lock">${svg('lock')}<span>Built in figure. You can move or remove it.</span></p>
    <div class="builtin-figure__tools" role="toolbar" aria-label="Built in figure tools"></div>`;
  card.querySelector('.builtin-figure__title').textContent = item.title || item.caption || 'Video card';
  const tools = card.querySelector('.builtin-figure__tools');
  const add = (icon, label, run, disabled = false) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rte__tool block-bar__tool';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = svg(icon);
    button.disabled = disabled;
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => { event.preventDefault(); run(); });
    tools.append(button);
  };
  const move = (direction) => () => {
    const anchor = neighbourAnchor(view.state.doc, index, direction);
    if (anchor) storage.onMove?.(item.assetId, anchor);
  };
  add('up', 'Move up', move(-1), !neighbourAnchor(view.state.doc, index, -1));
  add('down', 'Move down', move(1), index >= count - 1 || !neighbourAnchor(view.state.doc, index, 1));
  add('trash', 'Remove', () => storage.onRemove?.(item.assetId));
  if (storage.onSettings) add('settings', 'Edit settings', () => storage.onSettings(item.assetId));
  return card;
}

export const BuiltInFigures = Extension.create({
  name: 'builtInFigures',
  addStorage() {
    return { items: [], onMove: null, onRemove: null, onSettings: null };
  },
  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        key: BUILT_IN_KEY,
        props: {
          decorations(state) {
            if (!storage.items.length || state.doc.childCount === 0) return DecorationSet.empty;
            const places = builtInPlaces(state.doc, storage.items);
            const ends = [];
            let pos = 0;
            state.doc.forEach((node) => { pos += node.nodeSize; ends.push(pos); });
            const decorations = storage.items.map((item, i) => Decoration.widget(
              ends[places[i]],
              (view) => cardDom(item, places[i], state.doc.childCount, storage, view),
              { side: 1, key: `${item.assetId}:${item.anchor}:${item.title}:${places[i]}:${state.doc.childCount}`, ignoreSelection: true, stopEvent: () => true },
            ));
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
