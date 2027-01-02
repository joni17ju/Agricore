/**
 * The video card block of the Abstraction editor.
 *
 * One block between the paragraphs, drawn with the student's own WatchCard, so
 * what the teacher sees is what students get. Over the card: a drag handle
 * (mouse, touch, or the arrow keys), Edit, Size, Move up, Move down, Remove.
 * Only the Abstraction editor knows this block; the server refuses it elsewhere.
 */
import { useId, useRef, useState } from 'react';
import { Node } from '@tiptap/core';
import { Fragment } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { NodeViewWrapper, ReactNodeViewRenderer, useEditorState } from '@tiptap/react';
import Icon from '../common/Icon.jsx';
import WatchCard from '../common/lesson/WatchCard.jsx';
import { CARD_SIZES, CARD_SIZE_LABELS, DEFAULT_CARD_SIZE, MAX_VIDEO_CARDS, cardAttributes, cardItem, readCard } from '../../utils/videoCards.js';
import VideoCardForm from './VideoCardForm.jsx';
import './videoCard.css';

/** The editor's callbacks for cards (set by RichTextEditor). */
const ui = (editor) => editor.storage.videoCard ?? {};

export function countCards(doc) {
  let count = 0;
  doc.descendants((node) => { if (node.type.name === 'videoCard') count += 1; });
  return count;
}

/** Where every top level block starts, plus the end of the text. */
function blockStarts(doc) {
  const starts = [0];
  doc.forEach((node) => starts.push(starts.at(-1) + node.nodeSize));
  return starts;
}

/** The editor keeps an empty line at the end for typing; a card never goes below it. */
function lastGap(doc) {
  let count = doc.childCount;
  while (count > 1 && doc.child(count - 1).type.name === 'paragraph' && doc.child(count - 1).content.size === 0) count -= 1;
  return count;
}

/** Focus the drag handle of the card at pos (a moved card is drawn again, so it may take a moment). */
function focusHandle(editor, pos, tries = 20) {
  const dom = editor.isDestroyed ? null : editor.view.nodeDOM(pos);
  const handle = dom?.querySelector?.('.vc-bar__handle');
  if (handle) {
    handle.focus({ preventScroll: true });
    dom.scrollIntoView({ block: 'nearest' });
  } else if (tries > 0 && !editor.isDestroyed) requestAnimationFrame(() => focusHandle(editor, pos, tries - 1));
}

/**
 * Move the card at pos to a gap between the top level blocks (0 = before the
 * first block). Returns the new position, or null when nothing moved.
 */
export function moveCard(editor, pos, gap) {
  const { doc, tr } = editor.state;
  const node = doc.nodeAt(pos);
  if (node?.type.name !== 'videoCard') return null;
  const $pos = doc.resolve(pos);
  const index = $pos.index(0);
  const starts = blockStarts(doc);
  let at;
  if ($pos.depth === 0) {
    if (gap < 0 || gap > doc.childCount || gap === index || gap === index + 1) return null;
    const first = Math.min(index, gap);
    const end = Math.max(index + 1, gap);
    const others = [];
    for (let i = first; i < end; i += 1) if (i !== index) others.push(doc.child(i));
    const order = gap < index ? [node, ...others] : [...others, node];
    tr.replaceWith(starts[first], starts[end], Fragment.from(order));
    at = gap < index ? starts[first] : starts[end] - node.nodeSize;
  } else {
    // Pasted inside a list or a quotation: moving takes it out, between the blocks.
    tr.delete(pos, pos + node.nodeSize);
    at = tr.mapping.map(starts[gap]);
    tr.insert(at, node);
  }
  tr.setSelection(NodeSelection.create(tr.doc, at));
  // One Undo takes back one move.
  editor.view.dispatch(closeHistory(tr));
  return at;
}

/** The gap a step up or down leads to, or null at the top or the bottom. */
function nextGap(editor, pos, direction) {
  const $pos = editor.state.doc.resolve(pos);
  const index = $pos.index(0);
  if ($pos.depth > 0) return direction < 0 ? index : index + 1;
  const gap = direction < 0 ? index - 1 : index + 2;
  return gap >= 0 && gap <= lastGap(editor.state.doc) ? gap : null;
}

export const VideoCardNode = Node.create({
  name: 'videoCard',
  group: 'block',
  atom: true,
  selectable: true,
  // Dragging is our own (see startDrag): it works with a finger too.
  draggable: false,

  addStorage() {
    return { checkVideo: null, confirmRemove: null, tooMany: null, say: null };
  },

  addAttributes() {
    return Object.fromEntries(['provider', 'videoId', 'size', 'title', 'notice', 'about', 'credit'].map((name) => [name, { default: name === 'size' ? DEFAULT_CARD_SIZE : '', rendered: false }]));
  },

  parseHTML() {
    return [{ tag: 'div[data-card]', priority: 60, getAttrs: (element) => readCard(element) ?? false }];
  },

  renderHTML({ node }) {
    return ['div', cardAttributes(node.attrs)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(VideoCardView);
  },

  addCommands() {
    return {
      insertVideoCard: (card) => ({ state, tr, dispatch }) => {
        if (countCards(state.doc) >= MAX_VIDEO_CARDS) return false;
        if (!dispatch) return true;
        // Always between the blocks: an empty line is replaced, else it goes after the block with the caret.
        const { $from } = state.selection;
        let at = state.selection.to;
        if ($from.depth >= 1) {
          const top = $from.node(1);
          at = $from.after(1);
          if ($from.depth === 1 && top.isTextblock && top.content.size === 0) {
            tr.delete($from.before(1), at);
            at = $from.before(1);
          }
        }
        tr.insert(at, state.schema.nodes.videoCard.create(card));
        tr.setSelection(NodeSelection.create(tr.doc, at));
        tr.scrollIntoView();
        return true;
      },
    };
  },

  addKeyboardShortcuts() {
    // A selected card: Enter edits it, Delete and Backspace ask first, as with pictures.
    const press = (name) => () => {
      const { selection } = this.editor.state;
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'videoCard') return false;
      const button = this.editor.view.nodeDOM(selection.from)?.querySelector?.(`[data-vc="${name}"]`);
      button?.click();
      return Boolean(button);
    };
    return { Enter: press('edit'), Delete: press('remove'), Backspace: press('remove') };
  },

  addProseMirrorPlugins() {
    const { storage } = this;
    return [
      new Plugin({
        key: new PluginKey('videoCardLimit'),
        // Pasting or copying can not pass the limit either.
        filterTransaction: (tr, state) => {
          if (!tr.docChanged) return true;
          const next = countCards(tr.doc);
          if (next <= MAX_VIDEO_CARDS || next <= countCards(state.doc)) return true;
          storage.tooMany?.();
          return false;
        },
      }),
    ];
  },
});

/** Delete the card at pos (after the question in RichTextEditor). */
export function removeCard(editor, pos) {
  const node = editor.state.doc.nodeAt(pos);
  if (node?.type.name !== 'videoCard') return;
  const { tr } = editor.state;
  tr.delete(pos, pos + node.nodeSize);
  if (tr.doc.childCount === 0) tr.insert(0, editor.state.schema.nodes.paragraph.create());
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))));
  editor.view.dispatch(closeHistory(tr));
  editor.commands.focus();
}

/** Distance from the edge of the window at which the page scrolls during a drag. */
const EDGE = 70;

/** Drag the handle: a line shows where the card will land; letting go puts it there. */
function startDrag(event, editor, getPos) {
  if (event.button > 0) return;
  const handle = event.currentTarget;
  const surface = editor.view.dom.closest('.rte__surface') ?? editor.view.dom.parentElement;
  const startY = event.clientY;
  let y = startY;
  let line = null;
  let gap = null;
  let frame = 0;
  handle.setPointerCapture?.(event.pointerId);

  const blocks = () => {
    const starts = blockStarts(editor.state.doc);
    return starts.slice(0, lastGap(editor.state.doc)).map((pos) => editor.view.nodeDOM(pos)).map((dom) => (dom instanceof Element ? dom.getBoundingClientRect() : null));
  };
  const draw = () => {
    const rects = blocks();
    gap = rects.findIndex((r) => r && y < r.top + r.height / 2);
    if (gap === -1) gap = rects.length;
    const edge = gap < rects.length ? rects[gap]?.top : rects.at(-1)?.bottom;
    if (!line) {
      line = document.createElement('div');
      line.className = 'vc-drop-line';
      line.setAttribute('aria-hidden', 'true');
      surface.append(line);
    }
    line.style.top = `${Math.round((edge ?? y) - surface.getBoundingClientRect().top + surface.scrollTop - 6)}px`;
  };
  const scroll = () => {
    const step = y < EDGE ? -12 : y > window.innerHeight - EDGE ? 12 : 0;
    if (step) { window.scrollBy(0, step); draw(); }
    frame = requestAnimationFrame(scroll);
  };
  const move = (e) => {
    y = e.clientY;
    if (!line && Math.abs(y - startY) < 5) return;
    if (!line) frame = requestAnimationFrame(scroll);
    draw();
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    line?.remove();
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', drop);
    handle.removeEventListener('pointercancel', stop);
    document.removeEventListener('keydown', onKey, true);
  };
  const drop = () => {
    const moved = Boolean(line);
    stop();
    const pos = getPos();
    if (!moved || typeof pos !== 'number') return;
    const at = moveCard(editor, pos, gap);
    if (at !== null) { ui(editor).say?.('The video card moved.'); focusHandle(editor, at); }
  };
  const onKey = (e) => { if (e.key === 'Escape' && line) { e.preventDefault(); e.stopPropagation(); stop(); } };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', drop);
  handle.addEventListener('pointercancel', stop);
  document.addEventListener('keydown', onKey, true);
}

function VideoCardView({ node, selected, editor, getPos, updateAttributes }) {
  const card = node.attrs;
  const [editing, setEditing] = useState(false);
  const editRef = useRef(null);
  const formId = useId();
  // Follows every change of the text, so the arrows know when the card is first or last.
  const [canUp, canDown] = useEditorState({
    editor,
    selector: () => {
      const pos = getPos();
      if (typeof pos !== 'number' || editor.state.doc.nodeAt(pos)?.type.name !== 'videoCard') return [false, false];
      return [nextGap(editor, pos, -1) !== null, nextGap(editor, pos, 1) !== null];
    },
  });
  const name = card.title || 'Lesson video';

  const step = (direction) => {
    const from = getPos();
    const gap = nextGap(editor, from, direction);
    if (gap === null) return;
    const at = moveCard(editor, from, gap);
    if (at === null) return;
    const index = editor.state.doc.resolve(at).index(0) + 1;
    ui(editor).say?.(`The video card moved ${direction < 0 ? 'up' : 'down'}. It is block ${index} of ${lastGap(editor.state.doc)}.`);
    focusHandle(editor, at);
  };
  const remove = () => ui(editor).confirmRemove?.(getPos());
  const closeForm = () => { setEditing(false); requestAnimationFrame(() => editRef.current?.focus()); };

  const onHandleKey = (event) => {
    const run = {
      ArrowUp: () => step(-1),
      ArrowDown: () => step(1),
      Enter: () => setEditing(true),
      ' ': () => setEditing(true),
      Delete: remove,
      Backspace: remove,
    }[event.key];
    if (!run) return;
    event.preventDefault();
    run();
  };

  return (
    <NodeViewWrapper className={`vc${selected ? ' is-selected' : ''}`} contentEditable={false}>
      <div className="vc-bar" role="toolbar" aria-label={`Video card tools: ${name}`}>
        <span
          className="vc-bar__handle"
          role="button"
          tabIndex={0}
          aria-label="Move the video card. Use the up and down arrow keys, or drag it. Press Enter to edit."
          title="Drag to move, or use the arrow keys"
          onPointerDown={(event) => startDrag(event, editor, getPos)}
          onKeyDown={onHandleKey}
        >
          <Icon name="grip" size={18} />
        </span>
        <span className="vc-bar__name">Video card</span>
        <button ref={editRef} type="button" className="vc-bar__tool" data-vc="edit" aria-expanded={editing} aria-controls={editing ? formId : undefined} title="Edit the title, link and what to notice" onClick={() => setEditing((open) => !open)}>
          <Icon name="edit" size={16} /> Edit
        </button>
        <label className="vc-bar__size">
          <span>Size</span>
          <select value={CARD_SIZES.includes(card.size) ? card.size : DEFAULT_CARD_SIZE} onChange={(event) => updateAttributes({ size: event.target.value })}>
            {CARD_SIZES.map((size) => <option key={size} value={size}>{CARD_SIZE_LABELS[size]}</option>)}
          </select>
        </label>
        <span className="vc-bar__group">
          <button type="button" className="vc-bar__tool is-icon" aria-label="Move up" title="Move up" disabled={!canUp} onClick={() => step(-1)}><Icon name="arrow-up" size={16} /></button>
          <button type="button" className="vc-bar__tool is-icon" aria-label="Move down" title="Move down" disabled={!canDown} onClick={() => step(1)}><Icon name="arrow-down" size={16} /></button>
          <button type="button" className="vc-bar__tool is-icon" data-vc="remove" aria-label="Remove the video card" title="Remove" onClick={remove}><Icon name="trash" size={16} /></button>
        </span>
      </div>
      {editing && (
        <div className="vc-popover" id={formId} role="dialog" aria-label="Edit the video card">
          <VideoCardForm
            card={card}
            checkVideo={(url) => ui(editor).checkVideo(url)}
            onCancel={closeForm}
            onSave={(changes) => { updateAttributes(changes); closeForm(); }}
          />
        </div>
      )}
      <div className="vc__card">
        <WatchCard item={cardItem(card, `edit-${card.videoId}`)} size={card.size} mode="edit" />
      </div>
    </NodeViewWrapper>
  );
}
