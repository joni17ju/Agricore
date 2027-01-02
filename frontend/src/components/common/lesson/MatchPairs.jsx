import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import QuestionImage from './QuestionImage.jsx';
import Icon from '../Icon.jsx';
import { playLessonSound } from './lessonSound.js';
import { pencilPath, pointOn } from '../../../utils/pencilLine.js';

/**
 * Match pairs, drawn like a line matching worksheet: terms on the left,
 * matches on the right (order shuffled by the server), and a pencil line in
 * the gutter for every pair. Tap a term, then its match (either side
 * first), or drag from one to the other. Tap a pair or its line to undo.
 *
 * Answer: { pairs: [{ left, right }] } once every term has a pair, else null.
 * The answer key never reaches the browser: after Check the server sends
 * right or wrong for each pair (never the right partner of a wrong pair).
 * Right pairs then lock with a green pencil line and a tick; wrong pairs keep
 * a red pencil line and a cross until the student changes them.
 */

/**
 * One fixed hue per term (by its place in the lesson, so a color never moves
 * to another term). All six reach 3:1 on the card and pass the color vision
 * checks side by side. No red or green: those mean right and wrong.
 */
export const PAIR_COLORS = Object.freeze(['#008c80', '#c2410c', '#1d5fd1', '#b8860b', '#7c3aed', '#c0267e']);
export const HELP_TEXT = 'Tap a term on the left, then tap its match on the right. Tap a matched pair again to undo.';
const RETRY_PAUSE_MS = 1400;
const DRAG_START_PX = 8;

const pictureOf = (assets, assetId) => assets?.[assetId] ?? null;
const altOf = (asset, fallback) => asset?.alt || asset?.caption || asset?.title || fallback;
const nameOf = (item) => item?.text || item?.image?.alt || 'picture';
/** Texts longer than this get a slightly smaller size on phones. */
const LONG_TEXT = 40;
/** On phones the terms column grows to keep a whole word on one line, up to this many letters. */
const WHOLE_WORD = 16;

function ItemFace({ item, assets }) {
  const asset = pictureOf(assets, item.assetId);
  return (
    <>
      {item.image && <span className="qk-item__img qk-item__img--q"><QuestionImage image={item.image} assets={assets} size="small" /></span>}
      {!item.image && asset?.url && <span className="qk-item__img"><img src={asset.url} alt={altOf(asset, item.text)} loading="lazy" decoding="async" /></span>}
      {item.text && <span className="qk-item__text">{item.text}</span>}
    </>
  );
}

/** A smooth S curve from the left item's right edge to the right item's left edge. */
export function curveOf({ x1, y1, x2, y2 }) {
  const bend = Math.max(8, (x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function MatchPairs({ question, assets, disabled, result, onChange, onRetry, onStatus }) {
  const left = question.left ?? [];
  const right = question.right ?? [];
  const [pairs, setPairs] = useState([]);
  const [locked, setLocked] = useState([]);
  const [stale, setStale] = useState([]);
  const [active, setActive] = useState(null);
  const [said, setSaid] = useState('');
  const [geo, setGeo] = useState(null);
  const [drag, setDrag] = useState(null);
  const boardRef = useRef(null);
  const press = useRef(null);
  const skipClick = useRef(false);
  const clipId = `qk-mp-clip-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;

  const indexOf = (id) => left.findIndex((item) => item.id === id);
  const itemOf = (side, id) => (side === 'left' ? left : right).find((item) => item.id === id);
  const pairOf = (side, id) => pairs.find((pair) => pair[side] === id) ?? null;
  const colorOf = (leftId) => PAIR_COLORS[Math.max(0, indexOf(leftId)) % PAIR_COLORS.length];
  const verdicts = new Map((result?.pairResults ?? []).map((pair) => [pair.left, pair.correct]));
  const isLocked = (leftId) => locked.includes(leftId);
  // What a pair shows: right (green), wrong (red) or open (its own color on the cards, plain pencil between them).
  const stateOf = (leftId) => {
    if (result?.isCorrect || isLocked(leftId) || verdicts.get(leftId) === true) return 'right';
    if (verdicts.get(leftId) === false || stale.includes(leftId)) return 'wrong';
    return 'open';
  };
  // Short terms beside long cases: the cases get more room (fewer lines on a phone).
  const textSize = (items) => items.reduce((sum, item) => sum + (item.text?.length ?? 0) + (item.assetId || item.image ? 20 : 0), 0);
  const wideRight = textSize(right) >= 1.5 * Math.max(1, textSize(left));
  const wholeWords = left.every((item) => (item.text ?? '').split(/[\s-]+/).every((word) => word.length <= WHOLE_WORD));
  const done = pairs.filter((pair) => !stale.includes(pair.left)).length;

  useEffect(() => {
    onStatus?.({ matched: done, total: left.length, wrong: stale.length });
  }, [done, left.length, stale.length, onStatus]);

  // After a wrong Check: lock the right pairs; the wrong ones stay red until changed.
  useEffect(() => {
    if (!result?.pairResults || result.isCorrect) return undefined;
    const timer = setTimeout(() => {
      const good = result.pairResults.filter((pair) => pair.correct).map((pair) => pair.left);
      const bad = result.pairResults.filter((pair) => !pair.correct).map((pair) => pair.left);
      setLocked(good);
      setStale(bad);
      setSaid(`${good.length} of ${left.length} pairs are right. Change the red pairs, then press Check again.`);
      onChange(null);
      onRetry?.();
    }, RETRY_PAUSE_MS);
    return () => clearTimeout(timer);
    // Runs once per checked result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const report = (next, nextStale) => {
    setPairs(next);
    setStale(nextStale);
    const ready = left.length > 0 && next.filter((pair) => !nextStale.includes(pair.left)).length === left.length;
    onChange(ready ? { pairs: next.map(({ left: l, right: r }) => ({ left: l, right: r })) } : null);
  };
  const join = (leftId, rightId) => {
    const gone = pairs.filter((pair) => pair.left === leftId || pair.right === rightId);
    if (gone.some((pair) => isLocked(pair.left))) return;
    const next = pairs.filter((pair) => !gone.includes(pair));
    next.push({ left: leftId, right: rightId });
    report(next, stale.filter((id) => !gone.some((pair) => pair.left === id) && id !== leftId));
    setActive(null);
    setSaid(`${nameOf(itemOf('left', leftId))} matched with ${nameOf(itemOf('right', rightId))}`);
    playLessonSound('chime');
  };
  const unpair = (pair) => {
    if (disabled || isLocked(pair.left)) return;
    report(pairs.filter((item) => item !== pair), stale.filter((id) => id !== pair.left));
    setActive(null);
    setSaid(`Pair removed: ${nameOf(itemOf('left', pair.left))} and ${nameOf(itemOf('right', pair.right))}`);
  };
  const tap = (side, id) => {
    if (disabled) return;
    const pair = pairOf(side, id);
    if (pair && isLocked(pair.left)) return;
    if (active && active.side !== side) {
      join(side === 'left' ? id : active.id, side === 'right' ? id : active.id);
      return;
    }
    if (pair) {
      unpair(pair);
      return;
    }
    const next = active?.id === id ? null : { side, id };
    setActive(next);
    if (next) setSaid(`${nameOf(itemOf(side, id))} selected. Now choose its match on the ${side === 'left' ? 'right' : 'left'}.`);
  };

  /* ---------- Where the lines go (measured from the cards themselves) ---------- */
  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const box = board.getBoundingClientRect();
    const edge = (side, id) => {
      const node = board.querySelector(`[data-mp-side="${side}"][data-mp-id="${CSS.escape(id)}"]`);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { x: (side === 'left' ? r.right : r.left) - box.left, y: r.top + r.height / 2 - box.top };
    };
    const anchors = {};
    for (const item of left) anchors[`left:${item.id}`] = edge('left', item.id);
    for (const item of right) anchors[`right:${item.id}`] = edge('right', item.id);
    const leftCol = board.querySelector('[data-mp-col="left"]')?.getBoundingClientRect();
    const rightCol = board.querySelector('[data-mp-col="right"]')?.getBoundingClientRect();
    const round = (n) => Math.round(n * 10) / 10;
    for (const key of Object.keys(anchors)) if (anchors[key]) anchors[key] = { x: round(anchors[key].x), y: round(anchors[key].y) };
    const next = {
      w: round(box.width),
      h: round(box.height),
      gutter: leftCol && rightCol ? { x: round(leftCol.right - box.left), w: round(Math.max(0, rightCol.left - leftCol.right)) } : { x: 0, w: 0 },
      anchors,
    };
    setGeo((old) => (same(old, next) ? old : next));
    // left and right are new arrays each render; their ids decide the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left.map((item) => item.id).join('|'), right.map((item) => item.id).join('|')]);

  useLayoutEffect(() => { measure(); });

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return undefined;
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(soon) : null;
    watcher?.observe(board);
    board.querySelectorAll('.qk-mp__card').forEach((node) => watcher?.observe(node));
    window.addEventListener('resize', soon);
    window.addEventListener('orientationchange', soon);
    window.addEventListener('scroll', soon, true);
    board.addEventListener('load', soon, true);
    document.fonts?.ready?.then(soon).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      watcher?.disconnect();
      window.removeEventListener('resize', soon);
      window.removeEventListener('orientationchange', soon);
      window.removeEventListener('scroll', soon, true);
      board.removeEventListener('load', soon, true);
    };
  }, [measure]);

  /* ---------- Drag from one card to a card on the other side ---------- */
  const pointFrom = (event) => {
    const box = boardRef.current.getBoundingClientRect();
    return {
      x: Math.min(box.width, Math.max(0, event.clientX - box.left)),
      y: Math.min(box.height, Math.max(0, event.clientY - box.top)),
    };
  };
  const onPointerDown = (side, id) => (event) => {
    if (disabled || event.button > 0) return;
    const pair = pairOf(side, id);
    if (pair && isLocked(pair.left)) return;
    press.current = { side, id, x: event.clientX, y: event.clientY, pointerId: event.pointerId, moved: false };
  };
  const onPointerMove = (event) => {
    const start = press.current;
    if (!start || start.pointerId !== event.pointerId) return;
    if (!start.moved) {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_START_PX) return;
      start.moved = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not every pointer can be captured */ }
      setActive({ side: start.side, id: start.id });
    }
    setDrag({ side: start.side, id: start.id, ...pointFrom(event) });
  };
  const endPress = (event, cancel) => {
    const start = press.current;
    press.current = null;
    if (!start || !start.moved) return;
    skipClick.current = true;
    setTimeout(() => { skipClick.current = false; }, 0);
    setDrag(null);
    const hit = cancel ? null : document.elementFromPoint(event.clientX, event.clientY)?.closest?.('[data-mp-side]');
    const side = hit?.getAttribute('data-mp-side');
    if (hit && boardRef.current?.contains(hit) && side && side !== start.side) {
      const id = hit.getAttribute('data-mp-id');
      join(start.side === 'left' ? start.id : id, start.side === 'left' ? id : start.id);
    } else {
      setActive(null);
      setSaid('Drag cancelled.');
    }
  };
  const onClick = (side, id) => () => {
    if (skipClick.current) return;
    tap(side, id);
  };

  /* ---------- Keyboard: arrows move, Delete or Backspace removes a pair ---------- */
  const onKeyDown = (side, id) => (event) => {
    const board = boardRef.current;
    const list = [...board.querySelectorAll(`[data-mp-side="${side}"]`)];
    const index = list.findIndex((node) => node.getAttribute('data-mp-id') === id);
    let target = null;
    if (event.key === 'ArrowDown') target = list[Math.min(list.length - 1, index + 1)];
    else if (event.key === 'ArrowUp') target = list[Math.max(0, index - 1)];
    else if (event.key === 'ArrowRight' && side === 'left') target = board.querySelectorAll('[data-mp-side="right"]')[index] ?? board.querySelector('[data-mp-side="right"]:last-child');
    else if (event.key === 'ArrowLeft' && side === 'right') target = board.querySelectorAll('[data-mp-side="left"]')[index] ?? board.querySelector('[data-mp-side="left"]');
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      const pair = pairOf(side, id);
      if (pair) { event.preventDefault(); unpair(pair); }
      return;
    } else if (event.key === 'Escape' && active) {
      setActive(null);
      return;
    }
    if (target) {
      event.preventDefault();
      target.focus();
    }
  };

  /* ---------- Drawing ---------- */
  const lineOf = (pair) => {
    const a = geo?.anchors[`left:${pair.left}`];
    const b = geo?.anchors[`right:${pair.right}`];
    return a && b ? { x1: a.x, y1: a.y, x2: b.x, y2: b.y } : null;
  };
  const dragLine = (() => {
    if (!drag || !geo) return null;
    const anchor = geo.anchors[`${drag.side}:${drag.id}`];
    if (!anchor) return null;
    return drag.side === 'left' ? { x1: anchor.x, y1: anchor.y, x2: drag.x, y2: drag.y } : { x1: drag.x, y1: drag.y, x2: anchor.x, y2: anchor.y };
  })();

  const label = (side, item) => {
    const pair = pairOf(side, item.id);
    const other = pair ? itemOf(side === 'left' ? 'right' : 'left', side === 'left' ? pair.right : pair.left) : null;
    const state = pair ? stateOf(pair.left) : null;
    const tail = state === 'right' ? ', right' : state === 'wrong' ? ', not right yet, try again' : '';
    return `${side === 'left' ? 'Term' : 'Match'}: ${nameOf(item)}, ${pair ? `matched with ${nameOf(other)}${tail}` : 'not matched'}`;
  };

  const card = (side, item, index) => {
    const pair = pairOf(side, item.id);
    const state = pair ? stateOf(pair.left) : null;
    const number = pair ? indexOf(pair.left) + 1 : 0;
    const lock = pair ? isLocked(pair.left) : false;
    const selected = active?.side === side && active.id === item.id;
    const color = pair ? colorOf(pair.left) : side === 'left' ? colorOf(item.id) : undefined;
    const classes = [
      'qk-mp__card',
      `qk-mp__card--${side}`,
      selected && 'is-selected',
      pair && 'is-paired',
      state && `is-${state}`,
      item.text && item.text.length > LONG_TEXT && 'is-long',
    ].filter(Boolean).join(' ');
    return (
      <li key={item.id} style={{ gridRow: index + 1 }}>
        <button
          type="button"
          className={classes}
          style={color ? { '--pair': color } : undefined}
          data-mp-side={side}
          data-mp-id={item.id}
          aria-label={label(side, item)}
          aria-pressed={selected}
          aria-disabled={disabled || lock || undefined}
          onClick={onClick(side, item.id)}
          onKeyDown={onKeyDown(side, item.id)}
          onPointerDown={onPointerDown(side, item.id)}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => endPress(event, false)}
          onPointerCancel={(event) => endPress(event, true)}
          onLostPointerCapture={(event) => endPress(event, true)}
        >
          <span className="qk-mp__body">
            <ItemFace item={item} assets={assets} />
            {side === 'left' && state === 'right' && <span className="qk-mp__mark is-right"><Icon name="check" size={16} />Right</span>}
            {side === 'left' && state === 'wrong' && <span className="qk-mp__mark is-wrong"><Icon name="x" size={16} />Try again</span>}
          </span>
          <span key={pair ? `on-${pair.left}-${pair.right}` : 'off'} className={`qk-mp__dot${pair ? ' is-on' : ''}`} aria-hidden="true">
            {pair ? number : ''}
          </span>
        </button>
      </li>
    );
  };

  const help = stale.length && !result ? 'Change the red pairs, then press Check again. Tap a pair to undo it.' : HELP_TEXT;

  return (
    <div className="qk-mp">
      <p className="qk-help qk-mp__help">{help}</p>
      <div className={`qk-mp__board${wideRight ? ' is-wide-right' : ''}${wholeWords ? ' keeps-words' : ''}`} ref={boardRef} data-no-swipe="">
        <ul className="qk-mp__col qk-mp__col--left" data-mp-col="left" role="list" aria-label="Terms">
          {left.map((item, index) => card('left', item, index))}
        </ul>
        <ul className="qk-mp__col qk-mp__col--right" data-mp-col="right" role="list" aria-label="Matches">
          {right.map((item, index) => card('right', item, index))}
        </ul>
        {geo && (
          <svg className="qk-mp__lines" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`} aria-hidden="true" focusable="false">
            <defs>
              <clipPath id={clipId}><rect x={geo.gutter.x} y="0" width={geo.gutter.w} height={geo.h} /></clipPath>
            </defs>
            {pairs.map((pair) => {
              const line = lineOf(pair);
              if (!line) return null;
              const state = stateOf(pair.left);
              // The hand of this pair: the same on every render.
              const seed = `${pair.left}>${pair.right}`;
              const d = pencilPath(line, seed);
              return (
                <g
                  key={`${pair.left}-${pair.right}`}
                  className={`qk-mp__line is-${state}`}
                  style={{ '--pair': colorOf(pair.left) }}
                  data-left={pair.left}
                  data-right={pair.right}
                >
                  <path className="qk-mp__stroke" d={d} pathLength="1" />
                  <path className="qk-mp__stroke2" d={pencilPath(line, `${seed}:2`, { wobble: 1.6, shift: 1.6 })} pathLength="1" />
                  <path className="qk-mp__grain" d={d} />
                  <circle className="qk-mp__end" cx={line.x1} cy={line.y1} r="3.5" />
                  <circle className="qk-mp__end" cx={line.x2} cy={line.y2} r="3.5" />
                  {state !== 'right' && !disabled && (
                    <path className="qk-mp__hit" d={curveOf(line)} clipPath={`url(#${clipId})`} onClick={() => unpair(pair)} />
                  )}
                </g>
              );
            })}
            {/* A tick or a cross on every checked line, above all lines and near the term, so two crossing lines never share a spot. */}
            {pairs.map((pair) => {
              const line = lineOf(pair);
              const state = stateOf(pair.left);
              if (!line || state === 'open') return null;
              const at = pointOn(line, 0.25);
              return (
                <g key={`sign-${pair.left}`} className={state === 'right' ? 'qk-mp__tick' : 'qk-mp__cross'} data-sign={pair.left} transform={`translate(${at.x} ${at.y})`}>
                  <circle r="9" />
                  <path d={state === 'right' ? 'M -4 0 L -1.2 3 L 4.2 -3' : 'M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2'} />
                </g>
              );
            })}
            {dragLine && (
              <path className="qk-mp__drag" d={pencilPath(dragLine, drag.id)} />
            )}
          </svg>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite">{said}</p>
    </div>
  );
}

export default MatchPairs;
