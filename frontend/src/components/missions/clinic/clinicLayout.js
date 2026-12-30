import { useEditMode } from '../edit/editMode.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * The Plant Clinic's screen layouts, decided in ONE place.
 *
 * The game root gets data-layout="desktop|tablet|phone|landscape" from these
 * queries, and clinic.css arranges the screen from that attribute only (it
 * has no layout media queries of its own):
 *
 *   landscape  a phone held sideways: (max-height: 520px) and landscape.
 *              Tools in a strip at the left, the shelves strip and the stage
 *              in the middle, small Requests and Journal buttons at the right
 *              that open right-hand sheets.
 *   phone      narrower than 768 px. Shelves strip, stage, the tools bar and
 *              a bottom dock (Requests, Journal) that opens bottom sheets.
 *   tablet     768 to 1023 px wide. One column: shelves, stage, the tools as
 *              a row under the stage, and the same bottom dock and sheets.
 *   desktop    1024 px and wider. One grid: tools | shelves over stage |
 *              requests over journal.
 *
 * TOPBAR_MENU: below 1280 px (and on every non-desktop layout) the Hint,
 * tutorial and sound buttons fold into one "More" menu in the top bar.
 */
export const LAYOUTS = [
  ['landscape', '(max-height: 520px) and (orientation: landscape)'],
  ['phone', '(max-width: 767.98px)'],
  ['tablet', '(max-width: 1023.98px)'],
];
export const TOPBAR_MENU = '(max-width: 1279.98px)';

const matches = (q) => typeof window !== 'undefined' && Boolean(window.matchMedia?.(q).matches);
const current = () => LAYOUTS.find(([, q]) => matches(q))?.[0] ?? 'desktop';

/** The current layout name; updates when the window is resized or turned. */
export function useClinicLayout() {
  const [layout, setLayout] = useState(current);
  const [menu, setMenu] = useState(() => matches(TOPBAR_MENU));
  useEffect(() => {
    const queries = [...LAYOUTS.map(([, q]) => q), TOPBAR_MENU].map((q) => window.matchMedia?.(q)).filter(Boolean);
    const change = () => {
      setLayout(current());
      setMenu(matches(TOPBAR_MENU));
    };
    queries.forEach((mq) => mq.addEventListener?.('change', change));
    return () => queries.forEach((mq) => mq.removeEventListener?.('change', change));
  }, []);
  return { layout, compact: layout !== 'desktop', menu: menu || layout !== 'desktop' };
}

const TAG_H = 38; // the name tag under each plant (up to two lines), with the button's padding
const GAP_X = 4;
const GAP_Y = 6;
const MIN_CELL = 104; // wide enough for a name tag such as "Banana A (Cavendish)" on two lines

/**
 * How many plants per row on the desktop and tablet shelves, and how big,
 * so that every plant fits the shelf box (a fixed share of the height) with
 * no scrolling. Returns { cols, size } or null before the first measure.
 */
export function useShelfFit(ref, count, enabled) {
  const [fit, setFit] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (w <= 0 || h <= 0) return;
      // Prefer cells wide enough for a two-line name tag; among those, the biggest plants.
      const options = [];
      for (let cols = 1; cols <= count; cols += 1) {
        const rows = Math.ceil(count / cols);
        const cellW = (w - (cols - 1) * GAP_X) / cols;
        const cellH = (h - (rows - 1) * GAP_Y) / rows;
        // A square photo frame per plant (up to 168 px, so a 4 plant shelf shows the symptoms).
        options.push({ cols, cellW, size: Math.min(cellW - 10, cellH - TAG_H, 168) });
      }
      const roomy = options.filter((o) => o.cellW >= MIN_CELL && o.size >= 34);
      const best = (roomy.length ? roomy : options).reduce((a, b) => (b.size > a.size + 0.5 ? b : a));
      const next = { cols: best.cols, size: Math.max(26, Math.floor(best.size)) };
      setFit((f) => (f && f.cols === next.cols && f.size === next.size ? f : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, count, enabled]);
  return enabled ? fit : null;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal popover or sheet: moves focus into it when it opens, keeps Tab
 * inside it, closes on Escape, and gives focus back to what opened it.
 * Only the topmost open one listens (a confirmation over the journal sheet
 * closes alone).
 */
const openDialogs = [];
export function useDialog(ref, open, onClose) {
  // In the mission editor the screen is a picture: a dialog there never takes the focus.
  const editing = Boolean(useEditMode());
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open || editing) return undefined;
    const back = document.activeElement;
    const el = ref.current;
    const first = el?.querySelector('[data-autofocus]') ?? el?.querySelector(FOCUSABLE);
    first?.focus({ preventScroll: true });
    openDialogs.push(el);
    const onKey = (e) => {
      if (openDialogs[openDialogs.length - 1] !== el) return;
      if (e.key === 'Escape') {
        // The tutorial handles its own Escape (skip); leave it alone while it runs.
        if (document.querySelector('.ipm-coach')) return;
        e.stopPropagation();
        closeRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const items = [...el.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const [a, z] = [items[0], items[items.length - 1]];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const at = openDialogs.lastIndexOf(el);
      if (at > -1) openDialogs.splice(at, 1);
      if (back && document.contains(back) && typeof back.focus === 'function') back.focus({ preventScroll: true });
    };
  }, [ref, open, editing]);
}
