import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import PhotoInfo from '../../common/PhotoInfo.jsx';
import { useEditMarks, useEditMode } from '../edit/editMode.js';
import PlaceLayer from '../edit/PlaceLayer.jsx';
import { scrollParent, spreadAlong, useCompactLayout, useShortLandscape } from './labelHooks.js';
import PhotoZoom from './PhotoZoom.jsx';

const EDGE_GAP = 22;
/** The longest gap between a side box and the picture: the lines stay short on wide screens. */
const SIDE_GAP = 72;
/** Boxes that fit one above the other on a phone held sideways. */
const SHORT_SIDE_MAX = 3;
const prefersCalm = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The rectangle the picture really fills inside its frame (object-fit: contain, or an SVG's "meet"). */
function containedRect(frame, aspect) {
  const box = frame.getBoundingClientRect();
  const scale = Math.min(box.width / aspect, box.height);
  const w = aspect * scale;
  const h = scale;
  return { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
}

/** Cards that move in the tray slide to their new place (and new cards slide in). */
function useSlide(containerRef, ids) {
  const prev = useRef({});
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const now = {};
    for (const c of el.querySelectorAll('[data-card]')) now[c.dataset.card] = c.offsetLeft;
    if (!prefersCalm() && typeof Element.prototype.animate === 'function') {
      for (const c of el.querySelectorAll('[data-card]')) {
        const before = prev.current[c.dataset.card];
        if (before === undefined) {
          if (Object.keys(prev.current).length) c.animate([{ transform: 'translateX(28px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'ease-out' });
        } else if (Math.abs(before - now[c.dataset.card]) > 1) {
          c.animate([{ transform: `translateX(${before - now[c.dataset.card]}px)` }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
        }
      }
    }
    prev.current = now;
  }, [containerRef, ids]);
}

/**
 * The game stage of one round: the picture in the middle, plain white label
 * boxes in columns on its left and right (and rows above or below), each
 * lined up with the part it labels and joined to it by a thin arrow; below,
 * the green tray of word cards, the Check controls (bottom left) and the icon
 * strip (bottom right). On portrait phones: numbered dots on the picture, the
 * numbered boxes in a grid under it, and the tray at the bottom: the picture
 * takes the height that is left, so everything fits one screen.
 *
 * Placing a card works with mouse, touch, pen and keyboard (pointer events):
 *   - drag a card from the tray (or a box) onto a box: the box lights up, the
 *     card snaps in; dropping on a filled box swaps; dropping on the tray
 *     returns it;
 *   - tap a card to pick it up, then tap a box (or the tray to return it);
 *   - keyboard: Tab to a card, Enter picks it up, Tab to a box, Enter places
 *     it; Escape puts it down.
 */
export default function LabelBoard({
  round, cards, placements, onPlace, marks, locked, reveal, hintBox, selected, setSelected, sound,
  picture = null, controls = null, tools = null, trayContent = null, overlay = null, credit = null, final = false,
}) {
  const editing = Boolean(useEditMode());
  const ed = useEditMarks();
  const compact = useCompactLayout();
  const short = useShortLandscape();
  const boardRef = useRef(null);
  const frameRef = useRef(null);
  const imgRef = useRef(null);
  const footRef = useRef(null);
  const trayCardsRef = useRef(null);
  const colRefs = useRef({});
  const boxRefs = useRef({});
  const [aspect, setAspect] = useState(picture?.aspect ?? null);
  const [loaded, setLoaded] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [geo, setGeo] = useState(null);
  const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null);
  const [trayScroll, setTrayScroll] = useState({ left: false, right: false });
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
  for (const b of boxes) {
    const side = short && (b.side === 'top' || b.side === 'bottom') ? (b.x < 50 ? 'left' : 'right') : b.side;
    (sides[side] ?? sides.right).push(b);
  }
  // A short screen holds three boxes a side: the extra ones move across, nearest to the other side first.
  if (short) {
    for (const [from, to, dir] of [['left', 'right', -1], ['right', 'left', 1]]) {
      while (sides[from].length > SHORT_SIDE_MAX && sides[to].length < SHORT_SIDE_MAX) {
        const nearest = [...sides[from]].sort((m, n) => dir * (m.x - n.x))[0];
        sides[from] = sides[from].filter((x) => x !== nearest);
        sides[to].push(nearest);
      }
    }
  }
  const src = picture?.node ? null : (picture?.src ?? round.image);
  const alt = picture?.alt ?? round.title;

  // Box positions and arrows: measured from the real picture rectangle, so they stay on their points after any resize or rotation.
  const measure = useCallback(() => {
    const board = boardRef.current;
    const frame = frameRef.current;
    const img = imgRef.current;
    const asp = aspect ?? (img?.complete && img.naturalWidth ? img.naturalWidth / img.naturalHeight : null);
    if (!board || !frame || !asp) return;
    if (!aspect) setAspect(asp);
    const b = board.getBoundingClientRect();
    const fr = frame.getBoundingClientRect();
    const r = containedRect(frame, asp);
    const pts = Object.fromEntries(boxes.map((box) => [box.id, { px: r.left - b.left + (box.x / 100) * r.width, py: r.top - b.top + (box.y / 100) * r.height }]));
    const pos = {};
    let need = 0;
    const imgTop = r.top - b.top;
    const imgBottom = r.top - b.top + r.height;
    const lines = [];
    if (!compact) {
      for (const side of ['left', 'right', 'top', 'bottom']) {
        const col = colRefs.current[side];
        if (!col || !sides[side].length) continue;
        const c = col.getBoundingClientRect();
        const vertical = side === 'left' || side === 'right';
        const items = sides[side].map((box) => {
          const el = boxRefs.current[box.id];
          return { id: box.id, want: vertical ? pts[box.id].py - (c.top - b.top) : pts[box.id].px - (c.left - b.left), len: el ? (vertical ? el.offsetHeight : el.offsetWidth) : 48, thick: el ? (vertical ? el.offsetWidth : el.offsetHeight) : 48 };
        });
        const spread = spreadAlong(items, vertical ? c.height : c.width);
        if (vertical) need = Math.max(need, spread.need);
        for (const it of items) {
          const start = spread.pos[it.id];
          const { px, py } = pts[it.id];
          // Boxes above or below sit just off the picture's own edge (not the frame's), so their arrows stay short.
          const yTop = side === 'top' ? Math.max(c.top - b.top, imgTop - EDGE_GAP - it.thick) : imgBottom + EDGE_GAP;
          // On wide screens the side boxes move in towards the picture.
          const shift = side === 'left' ? Math.max(0, r.left - c.right - SIDE_GAP) : side === 'right' ? Math.min(0, r.left + r.width + SIDE_GAP - c.left) : 0;
          pos[it.id] = vertical ? { y: start, shift: Math.round(shift) } : { x: start, y: Math.round(yTop - (c.top - b.top)) };
          const ex = side === 'left' ? c.left - b.left + shift + it.thick : side === 'right' ? c.left - b.left + shift + (c.width - it.thick) : c.left - b.left + start + it.len / 2;
          const ey = vertical ? c.top - b.top + start + it.len / 2 : side === 'top' ? yTop + it.thick : yTop;
          lines.push({ id: it.id, ex: Math.round(ex), ey: Math.round(ey), px: Math.round(px), py: Math.round(py) });
        }
      }
    }
    const next = {
      w: Math.round(b.width),
      h: Math.round(b.height),
      pts: Object.fromEntries(Object.entries(pts).map(([id, p]) => [id, { px: Math.round(p.px), py: Math.round(p.py) }])),
      // Numbered dots (portrait phones), relative to the picture frame.
      // The picture's own rectangle inside the frame (for the photo credit).
      img: { top: Math.round(r.top - fr.top), width: Math.round(r.width), right: Math.round(r.left - fr.left + r.width), bottom: Math.round(r.top - fr.top + r.height) },
      // The same rectangle inside the board (the editor's pins lie over the arrows).
      place: { left: Math.round(r.left - b.left), top: Math.round(r.top - b.top), width: Math.round(r.width), height: Math.round(r.height) },
      mk: Object.fromEntries(boxes.map((box) => [box.id, { x: Math.round(r.left - fr.left + (box.x / 100) * r.width), y: Math.round(r.top - fr.top + (box.y / 100) * r.height) }])),
      pos,
      need: Math.round(need),
      lines,
    };
    setGeo((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxes, aspect, compact, short]);

  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => measure()) : null;
    if (boardRef.current) ro?.observe(boardRef.current);
    if (frameRef.current) ro?.observe(frameRef.current);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [measure]);

  // The tray: arrows when the cards do not fit, and cards that slide along as others are used.
  const trayIds = tray.map((c) => c.id).join(',');
  useSlide(trayCardsRef, trayIds);
  const updateTrayScroll = useCallback(() => {
    const el = trayCardsRef.current;
    if (!el) return;
    const next = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 };
    setTrayScroll((old) => (old.left === next.left && old.right === next.right ? old : next));
  }, []);
  useLayoutEffect(() => {
    updateTrayScroll();
  });
  const scrollTray = (dir) => {
    const el = trayCardsRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.7), behavior: prefersCalm() ? 'auto' : 'smooth' });
    sound.click?.();
  };

  /** Places a card into a box (swapping with whatever is there), or back to the tray (box = null). */
  const place = useCallback((cardId, boxId) => {
    if (locked || !cardId) return;
    const next = { ...placements };
    const from = Object.keys(next).find((b) => next[b] === cardId);
    if (boxId === null) {
      if (!from) return;
      delete next[from];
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
    let scroller = null;
    const move = (e) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
      if (!d.moved) {
        d.moved = true;
        scroller = scrollParent(boardRef.current);
        sound.pickup();
      }
      e.preventDefault();
      // Near the top of the view, or just above the tray, scroll so every box can be reached.
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      const foot = footRef.current?.getBoundingClientRect();
      const bottom = foot && foot.top < window.innerHeight ? foot.top : window.innerHeight;
      // Only in the direction the card is moving: lifting a card up out of the tray never scrolls the page down.
      const dir = Math.sign(e.clientY - (d.lastY ?? e.clientY));
      d.lastY = e.clientY;
      const by = dir < 0 && e.clientY < top + 48 ? -14 : dir > 0 && e.clientY > bottom - 48 && e.clientY < bottom ? 14 : 0;
      if (by) (scroller ?? window).scrollBy(0, by);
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
    else {
      setSelected(sel === cardId ? null : cardId);
      sound.click();
    }
  };
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [setSelected]);

  const onTrayClick = (e) => {
    if (e.target.closest('[data-card], button')) return;
    const sel = selectedRef.current;
    if (sel && boxOfCard[sel] && !locked) {
      place(sel, null);
      setSelected(null);
    }
  };

  const renderCard = (card, inBoxId = null) => (
    <button
      key={card.id}
      type="button"
      className={`lab-card ${selected === card.id ? 'is-selected' : ''} ${drag?.cardId === card.id ? 'is-dragging' : ''} ${inBoxId ? 'is-in-box' : ''}`}
      onPointerDown={(e) => onCardPointerDown(e, card.id)}
      onKeyDown={(e) => onCardKey(e, card.id, inBoxId)}
      onContextMenu={(e) => e.preventDefault()}
      aria-pressed={selected === card.id}
      aria-label={`${card.text}${selected === card.id ? ', picked up' : ''}${inBoxId ? `, in box ${numberOf[inBoxId]}` : ''}`}
      title={card.hint || undefined}
      disabled={!editing && (locked || (inBoxId && marks?.[inBoxId] === true))}
      data-card={card.id}
      {...ed(card.edit)}
    >
      {card.text}
    </button>
  );

  const renderBox = (box) => {
    const card = cardById[placements[box.id]];
    const mark = marks?.[box.id];
    const answer = reveal?.[box.id];
    const state = mark === true ? 'is-right' : mark === false ? 'is-wrong' : '';
    const top = geo?.pos?.[box.id];
    const style = compact || top === undefined ? undefined : top.shift === undefined ? { left: top.x, top: top.y } : { top: top.y, left: top.shift, right: -top.shift };
    return (
      <div
        key={box.id}
        ref={(el) => { boxRefs.current[box.id] = el; }}
        className={`lab-box ${state} ${style ? 'is-placed' : ''} ${hover === box.id ? 'is-hover' : ''} ${hintBox === box.id ? 'is-hint' : ''} ${answer && mark !== true ? 'is-answer' : ''} ${selected && !locked && placements[box.id] !== selected && mark !== true ? 'is-target' : ''}`}
        style={style}
        data-drop={locked || mark === true ? undefined : box.id}
        data-box={box.id}
      >
        <span className="lab-box__num" aria-hidden="true">{numberOf[box.id]}</span>
        <div className="lab-box__slot">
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
              {answer && mark !== true ? <span className="lab-box__answer">Correct answer: {answer.text}</span> : null}
            </button>
          )}
          {/* Shown only once the round's tries are used up (the server sends the answers then). */}
          {card && answer && mark !== true && <span className="lab-box__correct"><span className="lab-box__lead">Correct answer: </span>{answer.text}</span>}
        </div>
        {/* Status marks, not buttons: a green circle with a tick, a red diamond with a cross. */}
        {mark === true && <span className="lab-box__mark is-right" role="img" aria-label="Right"><Icon name="check" size={13} strokeWidth={3.2} /></span>}
        {mark === false && <span className="lab-box__mark is-wrong" role="img" aria-label="Wrong"><span className="lab-box__mark-in"><Icon name="x" size={12} strokeWidth={3.4} /></span></span>}
      </div>
    );
  };

  const onImgLoad = (e) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) setAspect(img.naturalWidth / img.naturalHeight);
    setLoaded(true);
  };
  // A photo already in the cache can finish loading before React listens for it.
  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth) setLoaded(true);
  }, [src]);
  const lineClass = (id) => `lab-arrow ${marks?.[id] === true ? 'is-right' : marks?.[id] === false ? 'is-wrong' : ''} ${hover === id ? 'is-hover' : ''}`;

  const photo = (
    <div className={`lab-photo ${src && !loaded ? 'is-loading' : ''}`} ref={frameRef}>
      {src ? (
        <img ref={imgRef} src={src} alt={alt} width={picture?.width} height={picture?.height} srcSet={picture?.small ? `${picture.small} 1000w, ${src} ${picture.width}w` : undefined} sizes={picture?.small ? '(max-width: 640px) 100vw, 60vw' : undefined} {...ed(`rounds.${round.id}.photo`)} onLoad={onImgLoad} onError={() => setLoaded(true)} draggable={false} />
      ) : (
        <div className="lab-photo__art" role="img" aria-label={alt}>{picture?.node}</div>
      )}
      {src && !loaded && <span className="lab-photo__wait" role="status">Loading photo...</span>}
      {credit && (
        <span className="lab-photo__info" style={geo?.img ? { right: 'auto', bottom: 'auto', left: geo.img.right - 2, top: geo.img.bottom - 2 } : undefined}>
          <PhotoInfo author={credit.author} licence={credit.licence} licenceUrl={credit.licenceUrl} source={credit.source} />
        </span>
      )}
      {compact && geo && !editing && (
        <div className="lab-markers" aria-hidden="true">
          {boxes.map((box) => (
            <span key={box.id} className={`lab-marker ${marks?.[box.id] === true ? 'is-right' : marks?.[box.id] === false ? 'is-wrong' : ''} ${hintBox === box.id ? 'is-hint' : ''} ${hover === box.id ? 'is-hover' : ''}`} style={{ left: geo.mk[box.id].x, top: geo.mk[box.id].y }} data-marker={box.id}>{numberOf[box.id]}</span>
          ))}
        </div>
      )}
    </div>
  );

  const hasTop = sides.top.length > 0;
  const hasBottom = sides.bottom.length > 0;

  return (
    <div
      data-boxes={boxes.length}
      className={`lab-board ${final ? 'is-final' : ''} ${compact ? 'is-compact' : ''} ${hasTop ? 'has-top' : ''} ${hasBottom ? 'has-bottom' : ''}`}
      ref={boardRef}
      style={geo?.need ? { '--lab-need': `${geo.need}px` } : undefined}
    >
      {compact ? (
        <div className="lab-stage">
          {photo}
          <div className="lab-boxlist">{boxes.map((b) => renderBox(b))}</div>
        </div>
      ) : (
        <div className="lab-stage">
          {['top', 'left', 'right', 'bottom'].map((side) => (sides[side].length > 0 || side === 'left' || side === 'right') && (
            <div key={side} className={`lab-col lab-col--${side}`} ref={(el) => { colRefs.current[side] = el; }}>
              {sides[side].map((b) => renderBox(b))}
            </div>
          ))}
          {photo}
        </div>
      )}

      {!compact && geo && (
        <svg className="lab-arrows" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`} aria-hidden="true">
          {geo.lines.map((l) => (
            <g key={l.id} className={lineClass(l.id)} data-arrow={l.id}>
              <line className="lab-arrow__halo" x1={l.ex} y1={l.ey} x2={l.px} y2={l.py} />
              <line className="lab-arrow__line" x1={l.ex} y1={l.ey} x2={l.px} y2={l.py} />
              <circle className="lab-arrow__dot" cx={l.px} cy={l.py} r="5.5" />
            </g>
          ))}
        </svg>
      )}

      {editing && geo && (
        <div className="edit-places" style={geo.place}><PlaceLayer kind="pin" photo={`rounds.${round.id}.photo`} /></div>
      )}

      {overlay}

      <div className="lab-foot" ref={footRef}>
        <div className="lab-foot__left">
          {controls}
          {/* Beside Check, not on the photo: it never covers a part. */}
          {src && loaded && !final && (
            <button type="button" className="lab-photo__zoom" onClick={() => { setZoomed(true); sound.click?.(); }} aria-label="Zoom in on the photo">
              <Icon name="zoom-in" size={18} /><span className="lab-photo__zoom-text">Zoom</span>
            </button>
          )}
        </div>
        <div className={`lab-tray ${hover === 'tray' ? 'is-hover' : ''} ${trayContent ? 'is-custom' : ''}`} data-drop={trayContent ? undefined : 'tray'} onClick={onTrayClick} role="group" aria-label="Word cards">
          {trayContent ?? (
            <>
              {trayScroll.left && (
                <button type="button" className="lab-tray__arrow is-left" onClick={() => scrollTray(-1)} aria-label="Previous cards"><Icon name="chevron-left" size={20} /></button>
              )}
              <div className="lab-tray__cards" ref={trayCardsRef} onScroll={updateTrayScroll}>
                {tray.map((c) => renderCard(c))}
                {tray.length === 0 && (
                  <p className="lab-tray__done"><Icon name="check-circle" size={18} /> All labels placed. Press Check</p>
                )}
              </div>
              {trayScroll.right && (
                <button type="button" className="lab-tray__arrow is-right" onClick={() => scrollTray(1)} aria-label="More cards"><Icon name="chevron-right" size={20} /></button>
              )}
              {selected && boxOfCard[selected] && !locked && (
                <button type="button" className="lab-tray__back" onClick={() => { place(selected, null); setSelected(null); }}>
                  <Icon name="arrow-down" size={14} /> Back to the tray
                </button>
              )}
            </>
          )}
        </div>
        <div className="lab-foot__right">{tools}</div>
      </div>

      {zoomed && (
        <PhotoZoom src={src} alt={alt} width={picture?.width} height={picture?.height} pins={boxes.map((b) => ({ id: b.id, x: b.x, y: b.y, n: numberOf[b.id] }))} onClose={() => setZoomed(false)} />
      )}

      {drag && (
        <div className="lab-card lab-card--ghost" style={{ left: drag.x, top: drag.y, minWidth: Math.min(drag.w, 220) }} aria-hidden="true">
          {cardById[drag.cardId]?.text}
        </div>
      )}
    </div>
  );
}
