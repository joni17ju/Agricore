import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';

const PAD = 8;
const GAP = 14;
const SHOW_ME_AFTER_MS = 4000;

/** Where a step's target is on screen (viewport coordinates), or null. */
function locate(step, ctl) {
  if (!step.target) return null;
  if (step.target === 'plot') {
    ctl.revealPlot?.();
    return ctl.plotRect();
  }
  const el = typeof step.target === 'function' ? step.target(ctl) : document.querySelector(`[data-tour="${step.target}"]`);
  if (!el) return undefined;
  if (el instanceof DOMRect) return el;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return undefined;
  // Bring it into view first (it may be inside a scrolled panel or below the fold).
  if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return el.getBoundingClientRect();
  }
  return r;
}

/** The highlight: a circle for small, squarish targets, a rounded box otherwise. */
function holeFor(r) {
  if (!r) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const ratio = r.width / Math.max(1, r.height);
  const round = ratio > 0.55 && ratio < 1.8 && Math.max(r.width, r.height) < 150;
  if (round) {
    const d = Math.max(r.width, r.height) + PAD * 2;
    return { x: r.left + r.width / 2 - d / 2, y: r.top + r.height / 2 - d / 2, w: d, h: d, radius: d / 2 };
  }
  const x = Math.max(4, r.left - PAD);
  const y = Math.max(4, r.top - PAD);
  return { x, y, w: Math.min(vw - 8, r.right + PAD) - x, h: Math.min(vh - 8, r.bottom + PAD) - y, radius: 14 };
}

/** Puts the card beside the hole without covering it, inside the screen. */
function placeCard(hole, card) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const m = 10;
  const w = Math.min(card.w, vw - m * 2);
  const h = card.h;
  if (!hole) return { left: (vw - w) / 2, top: Math.max(m, (vh - h) / 2), w };
  const phone = vw < 640;
  const below = vh - (hole.y + hole.h) - GAP - m;
  const above = hole.y - GAP - m;
  const clampX = (x) => Math.max(m, Math.min(vw - w - m, x));
  if (phone) {
    // A card pinned to the bottom (or top) edge, on the side away from the target.
    if (below >= h) return { left: m, top: vh - h - m - (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ipm-safe-bottom')) || 0), w: vw - m * 2 };
    if (above >= h) return { left: m, top: m, w: vw - m * 2 };
  }
  if (below >= h) return { left: clampX(hole.x + hole.w / 2 - w / 2), top: hole.y + hole.h + GAP, w };
  if (above >= h) return { left: clampX(hole.x + hole.w / 2 - w / 2), top: hole.y - GAP - h, w };
  const right = vw - (hole.x + hole.w) - GAP - m;
  const left = hole.x - GAP - m;
  const clampY = (y) => Math.max(m, Math.min(vh - h - m, y));
  if (right >= w) return { left: hole.x + hole.w + GAP, top: clampY(hole.y + hole.h / 2 - h / 2), w };
  if (left >= w) return { left: hole.x - GAP - w, top: clampY(hole.y + hole.h / 2 - h / 2), w };
  // A very large target: use the larger free band, even if narrow, and let the card scroll.
  return below >= above
    ? { left: m, top: hole.y + hole.h + GAP, w: vw - m * 2, maxH: Math.max(120, below) }
    : { left: m, top: m, w: vw - m * 2, maxH: Math.max(120, above) };
}

/**
 * A coach-mark tour: the screen dims, a bright circle or rounded box moves
 * from feature to feature with a soft pulse, and a card next to it explains
 * the feature. Hands-on steps wait for the student (the target stays
 * clickable), tick when done, and offer "Show me" after a few seconds.
 * Keyboard: Enter or → next, ← back, Escape skips. Focus moves to each card.
 */
export default function CoachTour({ steps, ctl, onClose, onFullTour }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [cardSize, setCardSize] = useState({ w: 360, h: 200 });
  const [showMe, setShowMe] = useState(false);
  const [, setTick] = useState(0);
  const cardRef = useRef(null);
  const titleRef = useRef(null);
  const dir = useRef(1);
  const step = steps[index];
  const ctlRef = useRef(ctl);
  useEffect(() => {
    ctlRef.current = ctl;
  });
  const done = step?.wait ? step.wait.done(ctl) : true;

  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const go = useCallback((delta) => {
    dir.current = delta;
    const next = indexRef.current + delta;
    if (next >= steps.length) {
      onClose(true);
      return;
    }
    indexRef.current = Math.max(0, next);
    setIndex(Math.max(0, next));
  }, [steps.length, onClose]);

  // Enter a step: prepare the screen, then find the target (retrying while the UI settles).
  useEffect(() => {
    if (!step) return undefined;
    setShowMe(false);
    step.before?.(ctlRef.current);
    let tries = 0;
    let raf = 0;
    let timer = 0;
    const find = () => {
      const r = locate(step, ctlRef.current);
      if (r === undefined && tries < 30) {
        tries += 1;
        timer = window.setTimeout(find, 60);
        return;
      }
      if (r === undefined) {
        // This feature is not on screen in this level or state: move on.
        go(dir.current || 1);
        return;
      }
      setRect(r);
      raf = window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
    };
    timer = window.setTimeout(find, 80);
    const showTimer = step.wait ? window.setTimeout(() => setShowMe(true), SHOW_ME_AFTER_MS) : 0;
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(showTimer);
      window.cancelAnimationFrame(raf);
    };
  }, [step, go]);

  // Follow the target while the page scrolls, resizes or rotates; re-check hands-on steps.
  useEffect(() => {
    if (!step) return undefined;
    let raf = 0;
    let last = '';
    let frame = 0;
    const loop = () => {
      raf = window.requestAnimationFrame(loop);
      frame += 1;
      if (frame % 6) return;
      const r = step.target ? locateQuiet(step, ctlRef.current) : null;
      const key = r ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : 'none';
      if (key !== last) {
        last = key;
        if (r !== undefined) setRect(r);
      }
      setTick((t) => (t + 1) % 1000000);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [step]);

  /*
   * The card's size, measured after each render. Within one step it only
   * grows: a card that is shorter when placed wide (beside a very large
   * target) would otherwise flip between two placements forever.
   */
  const tallest = useRef({ index: -1, h: 0 });
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    if (tallest.current.index !== index) tallest.current = { index, h: 0 };
    const w = Math.min(380, window.innerWidth - 20);
    const h = Math.max(el.scrollHeight, tallest.current.h);
    tallest.current.h = h;
    if (Math.abs(h - cardSize.h) > 2 || w !== cardSize.w) setCardSize({ w, h });
  });

  // Keyboard: the tour owns the keys while it is open (the game's shortcuts are off).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(false);
      } else if ((e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) || e.key === 'ArrowRight') {
        e.preventDefault();
        if (done) go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (index > 0) go(-1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [done, go, index, onClose]);

  if (!step) return null;
  const hole = step.target ? holeFor(rect) : null;
  const card = placeCard(hole, cardSize);
  const vw = typeof window === 'undefined' ? 0 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 0 : window.innerHeight;
  const open = Boolean(step.wait) && !done;
  // Four blockers around the hole; a fifth over it unless the student must use the target.
  const blockers = hole
    ? [
      { left: 0, top: 0, width: vw, height: Math.max(0, hole.y) },
      { left: 0, top: hole.y + hole.h, width: vw, height: Math.max(0, vh - hole.y - hole.h) },
      { left: 0, top: hole.y, width: Math.max(0, hole.x), height: hole.h },
      { left: hole.x + hole.w, top: hole.y, width: Math.max(0, vw - hole.x - hole.w), height: hole.h },
      ...(open ? [] : [{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }]),
    ]
    : [{ left: 0, top: 0, width: vw, height: vh }];

  return (
    <div className="ipm-coach" data-testid="coach-tour">
      {blockers.map((b, i) => <div key={i} className="ipm-coach__block" style={b} aria-hidden="true" />)}
      <div
        className={`ipm-coach__hole ${hole ? '' : 'is-none'} ${done && step.wait ? 'is-done' : ''}`}
        style={hole ? { left: hole.x, top: hole.y, width: hole.w, height: hole.h, borderRadius: hole.radius } : undefined}
        aria-hidden="true"
      />
      <section
        ref={cardRef}
        className="ipm-coach__card"
        data-step={step.id}
        data-target={typeof step.target === 'string' ? step.target : ''}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ipm-coach-title"
        aria-describedby="ipm-coach-text"
        style={{ left: card.left, top: card.top, width: card.w, ...(card.maxH ? { maxHeight: card.maxH, overflow: 'auto' } : {}) }}
      >
        <p className="ipm-coach__count">Step {index + 1} of {steps.length}</p>
        <h3 id="ipm-coach-title" ref={titleRef} tabIndex={-1}>
          {step.wait && done && <Icon name="check-circle" size={18} className="ipm-coach__check" />} {step.title}
        </h3>
        <p id="ipm-coach-text">{step.text}</p>
        {step.wait && (
          <p className={`ipm-coach__task ${done ? 'is-done' : ''}`} aria-live="polite">
            <Icon name={done ? 'check' : 'hand'} size={15} />
            {done ? 'Done! Press Next.' : step.wait.prompt}
            {!done && showMe && (
              <button type="button" className="ipm-linkbtn" onClick={() => step.wait.showMe(ctl)}>Show me</button>
            )}
          </p>
        )}
        {step.fullLink && onFullTour && (
          <p><button type="button" className="ipm-linkbtn" onClick={onFullTour}>Replay the full tutorial instead</button></p>
        )}
        <div className="ipm-coach__actions">
          <button type="button" className="ipm-linkbtn" onClick={() => onClose(false)}>Skip tutorial</button>
          <span>
            <button type="button" className="ipm-coach__btn is-secondary" onClick={() => go(-1)} disabled={index === 0}>Back</button>
            <button type="button" className="ipm-coach__btn" onClick={() => go(1)} disabled={!done}>
              {index === steps.length - 1 ? 'Start' : 'Next'}
            </button>
          </span>
        </div>
      </section>
    </div>
  );
}

/** Like locate(), without scrolling (used every frame). */
function locateQuiet(step, ctl) {
  if (step.target === 'plot') return ctl.plotRect();
  const el = typeof step.target === 'function' ? step.target(ctl) : document.querySelector(`[data-tour="${step.target}"]`);
  if (!el) return undefined;
  if (el instanceof DOMRect) return el;
  const r = el.getBoundingClientRect();
  return r.width === 0 && r.height === 0 ? undefined : r;
}
