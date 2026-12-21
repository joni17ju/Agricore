/**
 * One picture node for every picture in a lesson: ones inserted with the
 * image button, figures with captions, and pictures from AI made content,
 * the seed data or a paste. It reads both stored forms and writes them back
 * the way they came, so opening and saving an unchanged lesson changes nothing:
 *
 *   <img src alt data-layout>                       a picture with nothing added
 *   <figure data-layout [data-size] [data-align] [data-credit] [data-href]>
 *     <img src alt><figcaption>caption</figcaption>
 *   </figure>
 *
 * A bare picture becomes a <figure> once it gets a caption, size, alignment,
 * credit or link. Clicking a picture selects it (ring and resize handles);
 * the picture bar (PictureToolbar.jsx) holds the rest.
 */
import { useRef, useState } from 'react';
import { Node } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import { ALIGNMENTS, FIGURE_SIZES, IMAGE_LAYOUTS, isSafeLinkUrl } from '../../utils/richText.js';

export const SIZE_LABELS = { small: 'Small', medium: 'Medium', large: 'Large', full: 'Full width' };
const oneOf = (list, value) => (list.includes(value) ? value : null);

/** The stored data-layout for a picture's size, kept for older readers. */
export function layoutFor(attrs) {
  if (!attrs.size) return IMAGE_LAYOUTS.includes(attrs.layout) ? attrs.layout : 'center';
  if (attrs.size === 'full') return 'full';
  return attrs.layout === 'full' ? 'center' : (attrs.layout ?? 'center');
}

/** The editor's callbacks for pictures (set by RichTextEditor in editor.storage.picture). */
const ui = (editor) => editor.storage.picture ?? {};

/** The picture at the selection: a selected picture, or the caret in its caption. */
export function pictureAt(state) {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === 'figure') return { node: selection.node, pos: selection.from };
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name === 'figure') return { node: $from.node(depth), pos: $from.before(depth) };
  }
  return null;
}

export const PictureNode = Node.create({
  name: 'figure',
  group: 'block',
  content: 'inline*',
  marks: 'bold italic link',
  draggable: true,
  isolating: true,
  selectable: true,

  addStorage() {
    return {};
  },

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
      layout: { default: 'center' },
      size: { default: null },
      align: { default: null },
      credit: { default: '' },
      href: { default: '' },
      // Stored as a bare <img>: written back that way while nothing is added.
      bare: { default: false },
      // A bare picture that sat alone in a paragraph (<p><img></p>): written back the same way.
      paragraph: { default: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure',
        contentElement: 'figcaption',
        getAttrs: (element) => {
          const img = element.querySelector('img');
          if (!img?.getAttribute('src')) return false;
          const href = element.getAttribute('data-href') ?? '';
          return {
            src: img.getAttribute('src'),
            alt: img.getAttribute('alt') ?? '',
            layout: oneOf(IMAGE_LAYOUTS, element.getAttribute('data-layout') ?? img.getAttribute('data-layout')) ?? 'center',
            size: oneOf(FIGURE_SIZES, element.getAttribute('data-size')),
            align: oneOf(ALIGNMENTS, element.getAttribute('data-align')),
            credit: element.getAttribute('data-credit') ?? '',
            href: href && isSafeLinkUrl(href) ? href : '',
            bare: false,
          };
        },
      },
      {
        // A paragraph holding only a picture: one picture, no empty paragraph left behind.
        tag: 'p',
        priority: 60,
        contentElement: (element) => element.ownerDocument.createElement('span'),
        getAttrs: (element) => {
          const img = element.children.length === 1 && element.children[0].tagName === 'IMG' ? element.children[0] : null;
          if (!img?.getAttribute('src') || element.textContent.trim()) return false;
          return {
            src: img.getAttribute('src'),
            alt: img.getAttribute('alt') ?? '',
            layout: oneOf(IMAGE_LAYOUTS, img.getAttribute('data-layout')) ?? 'center',
            bare: true,
            paragraph: true,
          };
        },
      },
      {
        tag: 'img[src]',
        getAttrs: (img) => ({
          src: img.getAttribute('src'),
          alt: img.getAttribute('alt') ?? '',
          layout: oneOf(IMAGE_LAYOUTS, img.getAttribute('data-layout')) ?? 'center',
          bare: true,
        }),
      },
    ];
  },

  renderHTML({ node }) {
    const a = node.attrs;
    const image = { src: a.src, alt: a.alt ?? '' };
    const plain = a.bare && node.content.size === 0 && !a.size && !a.align && !a.credit && !a.href;
    if (plain) {
      const img = ['img', { ...image, 'data-layout': layoutFor(a) }];
      return a.paragraph ? ['p', {}, img] : img;
    }
    const figure = { 'data-layout': layoutFor(a) };
    if (a.size) figure['data-size'] = a.size;
    if (a.align) figure['data-align'] = a.align;
    if (a.credit) figure['data-credit'] = a.credit;
    if (a.href) figure['data-href'] = a.href;
    return ['figure', figure, ['img', image], ['figcaption', 0]];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PictureView);
  },

  addCommands() {
    return {
      insertPicture:
        ({ src, alt = '', layout = 'center', caption = '', credit = '' }) =>
        ({ state, tr, dispatch }) => {
          const node = state.schema.nodes.figure.create({ src, alt, layout, credit, bare: !caption && !credit }, caption ? state.schema.text(caption) : null);
          if (!dispatch) return true;
          const { $from } = state.selection;
          // A picture never splits a line: it takes an empty top line, or goes right after
          // the block with the caret (a paragraph, box or list).
          let at = state.selection.from;
          if ($from.depth >= 1) {
            const top = $from.node(1);
            if ($from.depth === 1 && top.isTextblock && top.content.size === 0) {
              at = $from.before(1);
              tr.delete(at, $from.after(1));
            } else at = $from.after(1);
          }
          tr.insert(at, node);
          tr.setSelection(NodeSelection.create(tr.doc, tr.mapping.map(at, -1)));
          tr.scrollIntoView();
          return true;
        },
      setImage: (attrs) => ({ commands }) => commands.insertPicture(attrs),
      // The older Insert → Figure dialog (behind SHOW_FIGURE_TOOLS) calls this name.
      insertFigure: (attrs) => ({ commands }) => commands.insertPicture(attrs),
    };
  },

  addKeyboardShortcuts() {
    const selected = () => {
      const { selection } = this.editor.state;
      return selection instanceof NodeSelection && selection.node.type.name === 'figure' ? selection.from : null;
    };
    return {
      // Tab from a selected picture goes to its bar (focus is moved by hand: the bar hides on blur).
      Tab: () => {
        if (selected() === null) return false;
        const button = this.editor.view.dom.closest('.rte__surface')?.querySelector('.picture-bar button:not([disabled])');
        if (!button) return false;
        button.focus();
        return true;
      },
      // A selected picture: Enter opens its details, Delete and Backspace ask before removing it.
      Enter: () => { const pos = selected(); if (pos === null || !ui(this.editor).openDetails) return false; ui(this.editor).openDetails(pos); return true; },
      Delete: () => { const pos = selected(); if (pos === null || !ui(this.editor).confirmRemove) return false; ui(this.editor).confirmRemove(pos); return true; },
      Backspace: () => { const pos = selected(); if (pos === null || !ui(this.editor).confirmRemove) return false; ui(this.editor).confirmRemove(pos); return true; },
    };
  },
});

/** Width (share of the page) at which each size starts, for the resize handles. */
const SIZE_STEPS = [['small', 0], ['medium', 0.36], ['large', 0.6], ['full', 0.86]];
const sizeForShare = (share) => SIZE_STEPS.filter(([, from]) => share >= from).pop()[0];

function PictureView({ node, selected, editor, getPos, updateAttributes }) {
  const a = node.attrs;
  const frameRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [broken, setBroken] = useState(false);

  // Selected on click, after the browser has placed its caret (mousedown stays free for dragging).
  const select = () => {
    const pos = getPos();
    if (typeof pos === 'number') editor.chain().focus().setNodeSelection(pos).run();
  };

  /** Drag a corner: the picture snaps to Small, Medium, Large or Full width. */
  const startResize = (side) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    const figure = frameRef.current?.closest('figure');
    const page = figure?.parentElement;
    if (!figure || !page) return;
    const pageWidth = page.getBoundingClientRect().width;
    const start = figure.getBoundingClientRect();
    const startX = event.clientX;
    let size = a.size ?? sizeForShare(start.width / pageWidth);
    const move = (e) => {
      const width = Math.max(80, Math.min(pageWidth, start.width + (side === 'right' ? 1 : -1) * (e.clientX - startX)));
      size = sizeForShare(width / pageWidth);
      setPreview({ width, size });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setPreview(null);
      updateAttributes({ size });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <NodeViewWrapper
      as="figure"
      className={`rte-figure lesson-figure${selected ? ' is-selected' : ''}`}
      data-layout={layoutFor(a)}
      data-size={a.size ?? undefined}
      data-align={a.align ?? undefined}
      style={preview ? { width: preview.width } : undefined}
    >
      <div
        ref={frameRef}
        className="rte-figure__frame"
        contentEditable={false}
        data-drag-handle=""
        onClick={(event) => {
          if (event.target.closest('.rte-figure__handle')) return;
          // A double click opens the caption and alt text (the first click re-renders, so count clicks here).
          const pos = getPos();
          if (event.detail === 2 && typeof pos === 'number') ui(editor).openDetails?.(pos);
          else select();
        }}
      >
        {broken
          ? <span className="rte-figure__missing" role="img" aria-label={a.alt || 'Picture that could not load'}>{a.alt || 'This picture could not load.'}</span>
          : <img src={a.src} alt={a.alt ?? ''} draggable="false" onError={() => setBroken(true)} />}
        {!a.alt && <span className="rte-figure__warn">Add alt text</span>}
        {preview && <span className="rte-figure__size">{SIZE_LABELS[preview.size]}</span>}
        {selected && (
          <>
            <span className="rte-figure__handle rte-figure__handle--left" onPointerDown={startResize('left')} aria-hidden="true" />
            <span className="rte-figure__handle rte-figure__handle--right" onPointerDown={startResize('right')} aria-hidden="true" />
          </>
        )}
      </div>
      <NodeViewContent as="figcaption" />
      {(a.credit || a.href) && (
        <p className="lesson-figure__credit" contentEditable={false}>
          {a.credit}
          {a.credit && a.href && ' · '}
          {a.href && <span className="rte-figure__link">Link: {a.href}</span>}
        </p>
      )}
    </NodeViewWrapper>
  );
}
