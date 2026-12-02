import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';

/** True on narrow portrait screens: numbered markers and a box list instead of arrows. */
export function useCompactLayout() {
  const query = '(max-width: 640px) and (orientation: portrait)';
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setCompact(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return compact;
}

/** The rectangle the photo really fills inside its frame (object-fit: contain). */
function containedRect(img) {
  const box = img.getBoundingClientRect();
  const nw = img.naturalWidth || 4;
  const nh = img.naturalHeight || 3;
  const scale = Math.min(box.width / nw, box.height / nh);
  const w = nw * scale;
  const h = nh * scale;
  return { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
}

/**
 * The game board of one round: the photo, the label boxes around it joined
 * to their points by thin arrows (or, on portrait phones, numbered markers
 * on the photo and a numbered box list below), and the tray of word cards.
 *
 * Placing a card works four ways, all with pointer events so desktop, phone
 * and tablet behave the same:
 *   - drag a card (from the tray or a box) onto a box: the box highlights,
 *     the card snaps in; dropping on a filled box swaps the two cards;
 *     dropping on the tray returns it;
 *   - tap (or click) a card to pick it up, then tap a box (a filled box swaps);
 *   - keyboard: Tab to a card, Enter to pick it up, Tab to a box, Enter to
 *     place; Escape puts it down;
 *   - a picked-up card that is in a box goes back with "Back to the tray".
 * The page never scrolls while a card is dragged (touch-action: none on cards).
 */
export default function LabelBoard({ round, cards, placements, onPlace, marks, locked, reveal, hintBox, selected, setSelected, sound }) {
  const compact = useCompactLayout();
  const boardRef = useRef(null);
  const imgRef = useRef(null);
  const boxRefs = useRef({});
  const [geo, setGeo] = useState(null);
  const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null);
  const dragRef = useRef(null);
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const cardById = Object.fromEntries(cards.map((c) => [c.id, c]));
  const boxOfCard = Object.fromEntries(Object.entries(placements).map(([b, c]) => [c, b]));
  const tray = cards.filter((c) => !boxOfCard[c.id]);
  const boxes = round.boxes;
  const numberOf = Object.fromEntries(boxes.map((b, i) => [b.id, i + 1]));
  const sides = { left: [], right: [], top: [], bottom: [] };
  for (const b of boxes) (sides[b.side] ?? sides.right).push(b);
  sides.left.sort((a, b) => a.y - b.y);
  sides.right.sort((a, b) => a.y - b.y);
  sides.top.sort((a, b) => a.x - b.x);
  sides.bottom.sort((a, b) => a.x - b.x);

  // Arrows and markers: measured from the real photo rectangle, so they stay on their points after any resize or rotation.
  const measure = useCallback(() => {
    const board = boardRef.current;
    const img = imgRef.current;
    if (!board || !img || !img.complete || !img.naturalWidth) return;
    const b = board.getBoundingClientRect();
    const r = containedRect(img);
    const lines = boxes.map((box) => {
      const el = boxRefs.current[box.id];
      const px = r.left - b.left + (box.x / 100) * r.width;
      const py = r.top - b.top + (box.y / 100) * r.height;
      if (!el) return { id: box.id, px, py };
      const e = el.getBoundingClientRect();
      const ex = box.side === 'left' ? e.right - b.left : box.side === 'right' ? e.left - b.left : e.left - b.left + e.width / 2;
      const ey = box.side === 'top' ? e.bottom - b.top : box.side === 'bottom' ? e.top - b.top : e.top - b.top + e.height / 2;
      return { id: box.id, px, py, ex, ey };
    });
    const next = { w: Math.round(b.width), h: Math.round(b.height), lines };
    setGeo((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  }, [boxes]);

  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => measure()) : null;
    if (boardRef.current) ro?.observe(boardRef.current);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [measure]);

  /** Places a card into a box (swapping with whatever is there), or back to the tray (box = null). */
  const place = useCallback((cardId, boxId) => {
    if (locked || !cardId) return;
    const next = { ...placements };
    const from = Object.keys(next).find((b) => next[b] === cardId);
    if (boxId === null) {
      if (from) delete next[from];
    } else {
      if (marks?.[boxId] === true || from === boxId) return;
      const occupant = next[boxId];
      if (from) delete next[from];
      if (occupant && from) next[from] = occupant;
      next[boxId] = cardId;
    }
    onPlace(next);
    sound.drop();
  }, [placements, onPlace, locked, marks, sound]);

  /** A box was activated (tap, click, Enter): place the picked-up card there, or pick up its card. */
  const activateBox = useCallback((boxId) => {
    if (locked || marks?.[boxId] === true) return;
    const sel = selectedRef.current;
    if (sel) {
      place(sel, boxId);
      setSelected(null);
    } else if (placements[boxId]) {
      setSelected(placements[boxId]);
      sound.click();
    }
  }, [locked, marks, place, placements, setSelected, sound]);

  // ── Pointer drag ──
  const onCardPointerDown = (e, cardId) => {
    if (locked || e.button > 0) return;
    const fromBox = Object.keys(placements).find((b) => placements[b] === cardId);
    if (fromBox && marks?.[fromBox] === true) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = { cardId, fromBox, startX: e.clientX, startY: e.clientY, dx: e.clientX - rect.left, dy: e.clientY - rect.top, w: rect.width, moved: false, pointerId: e.pointerId };
  };
  useEffect(() => {
    const move = (e) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
      if (!d.moved) {
        d.moved = true;
        sound.pickup();
      }
      e.preventDefault();
      // Near the top or bottom edge, scroll the page so any box can be reached.
      const edge = 56;
      if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 14);
      else if (e.clientY < edge) window.scrollBy(0, -14);
      setDrag({ cardId: d.cardId, x: e.clientX - d.dx, y: e.clientY - d.dy, w: d.w });
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-drop]');
      setHover(hit ? hit.dataset.drop : null);
    };
    const up = (e) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      dragRef.current = null;
      if (d.moved) {
        const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-drop]');
        const target = hit?.dataset.drop;
        if (target === 'tray') place(d.cardId, null);
        else if (target) place(d.cardId, target);
        setDrag(null);
        setHover(null);
        setSelected(null);
        return;
      }
      // A tap. On a card in a box while another card is picked up: swap into that box.
      const sel = selectedRef.current;
      if (sel && sel !== d.cardId && d.fromBox) {
        place(sel, d.fromBox);
        setSelected(null);
      } else {
        setSelected(sel === d.cardId ? null : d.cardId);
        sound.click();
      }
    };
    const cancel = () => {
      dragRef.current = null;
      setDrag(null);
      setHover(null);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [place, setSelected, sound]);

  const onCardKey = (e, cardId, inBoxId) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    const sel = selectedRef.current;
    if (inBoxId && sel && sel !== cardId) activateBox(inBoxId);
    else setSelected(sel === cardId ? null : cardId);
  };
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [setSelected]);

  const renderCard = (card, inBoxId = null) => (
    <button
      key={card.id}
      type="button"
      className={`lab-card ${selected === card.id ? 'is-selected' : ''} ${drag?.cardId === card.id ? 'is-dragging' : ''} ${inBoxId ? 'is-in-box' : ''}`}
      onPointerDown={(e) => onCardPointerDown(e, card.id)}
      onKeyDown={(e) => onCardKey(e, card.id, inBoxId)}
      aria-pressed={selected === card.id}
      aria-label={`${card.text}${selected === card.id ? ', picked up' : ''}${inBoxId ? `, in box ${numberOf[inBoxId]}` : ''}`}
      disabled={locked || (inBoxId && marks?.[inBoxId] === true)}
      data-card={card.id}
    >
      <Icon name="grip" size={14} aria-hidden="true" />
      <span>{card.text}</span>
    </button>
  );

  const renderBox = (box) => {
    const card = cardById[placements[box.id]];
    const mark = marks?.[box.id];
    const answer = reveal?.[box.id];
    const state = mark === true ? 'is-right' : mark === false ? 'is-wrong' : '';
    return (
      <div
        key={box.id}
        ref={(el) => { boxRefs.current[box.id] = el; }}
        className={`lab-box lab-box--${box.side} ${state} ${hover === box.id ? 'is-hover' : ''} ${hintBox === box.id ? 'is-hint' : ''} ${answer && mark !== true ? 'is-answer' : ''} ${selected && !card && !locked ? 'is-target' : ''}`}
        data-drop={locked || mark === true ? undefined : box.id}
        data-box={box.id}
      >
        <span className="lab-box__num" aria-hidden="true">{numberOf[box.id]}</span>
        {card ? (
          renderCard(card, box.id)
        ) : (
          <button
            type="button"
            className="lab-box__empty"
            onClick={() => activateBox(box.id)}
            disabled={locked}
            aria-label={`Box ${numberOf[box.id]}${selected ? `: place "${cardById[selected]?.text}" here` : ', empty'}`}
          >
            {answer && mark !== true ? <span className="lab-box__answer">{answer.text}</span> : <span className="lab-box__hint-text" aria-hidden="true">{selected ? 'Place here' : ''}</span>}
          </button>
        )}
        {card && answer && mark !== true && <span className="lab-box__correction">Answer: {answer.text}</span>}
        {mark === true && <Icon name="check" size={16} className="lab-box__icon" aria-label="Right" />}
        {mark === false && <Icon name="x" size={16} className="lab-box__icon" aria-label="Wrong" />}
      </div>
    );
  };

  const photo = (
    <div className="lab-photo">
      <img ref={imgRef} src={round.image} alt={round.title} onLoad={measure} draggable={false} />
    </div>
  );

  return (
    <div className={`lab-board ${compact ? 'is-compact' : ''}`} ref={boardRef}>
      {compact ? (
        <>
          {photo}
          <div className="lab-boxlist">{boxes.map(renderBox)}</div>
        </>
      ) : (
        <div className="lab-stage">
          {sides.top.length > 0 && <div className="lab-side lab-side--top">{sides.top.map(renderBox)}</div>}
          <div className="lab-side lab-side--left">{sides.left.map(renderBox)}</div>
          {photo}
          <div className="lab-side lab-side--right">{sides.right.map(renderBox)}</div>
          {sides.bottom.length > 0 && <div className="lab-side lab-side--bottom">{sides.bottom.map(renderBox)}</div>}
        </div>
      )}
      {geo && (
        compact ? (
          <div className="lab-markers" aria-hidden="true">
            {geo.lines.map((l) => (
              <span key={l.id} className={`lab-marker ${marks?.[l.id] === true ? 'is-right' : marks?.[l.id] === false ? 'is-wrong' : ''} ${hintBox === l.id ? 'is-hint' : ''}`} style={{ left: l.px, top: l.py }} data-marker={l.id}>{numberOf[l.id]}</span>
            ))}
          </div>
        ) : (
          <svg className="lab-arrows" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`} aria-hidden="true">
            {geo.lines.filter((l) => l.ex !== undefined).map((l) => (
              <g key={l.id} className={`lab-arrow ${marks?.[l.id] === true ? 'is-right' : marks?.[l.id] === false ? 'is-wrong' : ''} ${hover === l.id ? 'is-hover' : ''}`}>
                <line x1={l.ex} y1={l.ey} x2={l.px} y2={l.py} />
                <circle cx={l.px} cy={l.py} r="4.5" data-arrow={l.id} />
              </g>
            ))}
          </svg>
        )
      )}
      <div className={`lab-tray ${hover === 'tray' ? 'is-hover' : ''}`} data-drop="tray" role="group" aria-label="Word cards">
        {tray.length === 0 && !locked && <p className="lab-tray__empty">Every card is placed. Press Check.</p>}
        {tray.map((c) => renderCard(c))}
        {selected && boxOfCard[selected] && !locked && (
          <button type="button" className="lab-tray__back" onClick={() => { place(selected, null); setSelected(null); }}>
            <Icon name="arrow-down" size={14} /> Back to the tray
          </button>
        )}
      </div>
      {drag && (
        <div className="lab-card lab-card--ghost" style={{ left: drag.x, top: drag.y, width: drag.w }} aria-hidden="true">
          <Icon name="grip" size={14} /> <span>{cardById[drag.cardId]?.text}</span>
        </div>
      )}
    </div>
  );
}
