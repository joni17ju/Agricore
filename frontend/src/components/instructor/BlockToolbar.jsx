import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../common/Icon.jsx';
import { BLOCK_NAMES, blockKind, tableAt, topBlock } from './editorBlocks.jsx';

const GAP = 6;

function Tool({ icon, label, onClick, disabled = false, text }) {
  return (
    <button
      type="button"
      className={`rte__tool block-bar__tool${text ? ' rte__tool--wide' : ''}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
      {text && <span>{text}</span>}
    </button>
  );
}

const ITEM_WORD = { objectives: 'objective', terms: 'term', notes: 'note', list: 'item' };

/**
 * The small bar over the block with the caret: move it up or down, copy it,
 * remove it, or add an empty line above or below (so the caret is never
 * trapped). Lists get item buttons (the Learning objectives box: add,
 * remove and reorder objectives), tables get row and column buttons.
 * `extra` adds controls for one kind (pictures, in PictureTools).
 */

/**
 * A bar placed below the last lines must not hang past the editor's bottom
 * edge: the text area grows by what the bar needs while it shows.
 */
export function roomForBar(surface, bottom) {
  const content = surface?.querySelector('.rte__content');
  if (!content) return;
  const current = parseFloat(content.style.marginBottom) || 0;
  const contentBottom = content.offsetTop + content.offsetHeight + 8 - current;
  const room = Math.max(0, Math.ceil(bottom - contentBottom));
  if (room !== current) content.style.marginBottom = room ? `${room}px` : '';
}

export default function BlockToolbar({ editor, surfaceRef, extra = null, hidden = false }) {
  const barRef = useRef(null);
  const [focusInside, setFocusInside] = useState(false);
  const [focused, setFocused] = useState(editor.isFocused);
  const [place, setPlace] = useState(null);

  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    editor.on('focus', onFocus);
    editor.on('blur', onBlur);
    return () => { editor.off('focus', onFocus); editor.off('blur', onBlur); };
  }, [editor]);

  const block = topBlock(editor.state);
  const kind = blockKind(block?.node);
  const show = !hidden && Boolean(kind) && (focused || focusInside);

  const roomRef = useRef(false);
  useLayoutEffect(() => {
    if (!show) {
      // Give back the room this bar asked for (only once, so the other bar keeps its own).
      if (roomRef.current) roomForBar(surfaceRef.current, 0);
      roomRef.current = false;
      return;
    }
    roomRef.current = true;
    const surface = surfaceRef.current;
    const dom = editor.view.nodeDOM(block.pos);
    const bar = barRef.current;
    if (!surface || !(dom instanceof Element) || !bar) return;
    const s = surface.getBoundingClientRect();
    const r = dom.getBoundingClientRect();
    const height = bar.offsetHeight;
    // Inside the surface's own coordinates (it may scroll on its own).
    let top = r.top - s.top + surface.scrollTop - height - GAP;
    if (top < surface.scrollTop) top = r.bottom - s.top + surface.scrollTop + GAP;
    const next = { top: Math.round(top), left: Math.max(0, Math.round(Math.min(r.left - s.left, s.width - bar.offsetWidth))) };
    roomForBar(surface, next.top + height);
    setPlace((prev) => (prev && prev.top === next.top && prev.left === next.left ? prev : next));
  });

  if (!show) return null;
  const run = (name, ...args) => () => editor.chain().focus()[name](...args).run();
  const can = (name, ...args) => editor.can()[name](...args);
  const word = ITEM_WORD[kind];
  const cell = kind === 'table' ? tableAt(editor.state)?.cell : null;

  return (
    <div
      ref={barRef}
      className="block-bar"
      role="toolbar"
      aria-label={`${BLOCK_NAMES[kind]} tools`}
      style={place ? { top: place.top, left: place.left } : { visibility: 'hidden' }}
      onFocus={() => setFocusInside(true)}
      onBlur={(event) => { if (!barRef.current?.contains(event.relatedTarget)) setFocusInside(false); }}
    >
      <span className="block-bar__name">{BLOCK_NAMES[kind]}</span>
      {extra}
      {word && (
        <span className="block-bar__group" role="group" aria-label={`${word[0].toUpperCase()}${word.slice(1)}s`}>
          <Tool icon="plus" label={`Add ${word}`} text={`Add ${word}`} onClick={run('addListItemAfter')} disabled={!can('addListItemAfter')} />
          <Tool icon="minus" label={`Remove this ${word}`} onClick={run('removeListItem')} disabled={!can('removeListItem')} />
          <Tool icon="chevron-up" label={`Move ${word} up`} onClick={run('moveListItem', -1)} disabled={!can('moveListItem', -1)} />
          <Tool icon="chevron-down" label={`Move ${word} down`} onClick={run('moveListItem', 1)} disabled={!can('moveListItem', 1)} />
        </span>
      )}
      {cell && (
        <span className="block-bar__group" role="group" aria-label="Rows and columns">
          <Tool icon="plus" label="Add row below" text="Row" onClick={run('addTableRow')} />
          <Tool icon="minus" label="Remove this row" onClick={run('removeTableRow')} disabled={!can('removeTableRow')} />
          <Tool icon="plus" label="Add column to the right" text="Column" onClick={run('addTableColumn')} />
          <Tool icon="minus" label="Remove this column" onClick={run('removeTableColumn')} disabled={!can('removeTableColumn')} />
        </span>
      )}
      <span className="block-bar__group" role="group" aria-label="Block">
        <Tool icon="arrow-up" label="Move up (Alt+Up)" onClick={run('moveBlock', -1)} disabled={!can('moveBlock', -1)} />
        <Tool icon="arrow-down" label="Move down (Alt+Down)" onClick={run('moveBlock', 1)} disabled={!can('moveBlock', 1)} />
        <Tool icon="copy" label="Duplicate" onClick={run('duplicateBlock')} />
        <Tool icon="trash" label={`Remove ${BLOCK_NAMES[kind].toLowerCase()}`} onClick={run('removeBlock')} />
      </span>
      <span className="block-bar__group" role="group" aria-label="Add a line">
        <Tool icon="plus" label="Add a line above" text="Line above" onClick={run('addLineAround', 'above')} />
        <Tool icon="plus" label="Add a line below" text="Line below" onClick={run('addLineAround', 'below')} />
      </span>
    </div>
  );
}
