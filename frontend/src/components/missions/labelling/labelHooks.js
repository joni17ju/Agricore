import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext.jsx';

/** Hooks and helpers shared by the labelling activities (see LabelBoard and LabelScreens). */

const BOX_GAP = 8;
const COMPACT_QUERY = '(max-width: 640px) and (orientation: portrait)';

/** True on narrow portrait screens: numbered dots on the photo and a stacked box list instead of arrows. */
export function useCompactLayout() {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(COMPACT_QUERY);
    const on = () => setCompact(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return compact;
}

/** True on short landscape screens (phones turned sideways): every box goes in the side columns. */
export function useShortLandscape() {
  const query = '(max-height: 520px) and (orientation: landscape)';
  const [short, setShort] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setShort(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return short;
}

/** The nearest scrolling ancestor (the mission page scrolls its main area on phones), or null for the window. */
export function scrollParent(el) {
  for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = window.getComputedStyle(p).overflowY;
    if ((s === 'auto' || s === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Height from the top of the element to the bottom of the screen, so the stage fills one screen. */
export function useFitHeight(ref) {
  const [height, setHeight] = useState(null);
  const run = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const sp = scrollParent(el);
    const top = el.getBoundingClientRect().top + (sp ? sp.scrollTop : window.scrollY);
    const viewport = window.visualViewport?.height ?? window.innerHeight;
    const next = Math.max(240, Math.round(viewport - top - 10));
    setHeight((old) => (old === next ? old : next));
  }, [ref]);
  useLayoutEffect(() => {
    run();
  }, [run]);
  useEffect(() => {
    window.addEventListener('resize', run);
    window.addEventListener('orientationchange', run);
    return () => {
      window.removeEventListener('resize', run);
      window.removeEventListener('orientationchange', run);
    };
  }, [run]);
  return height;
}

/** Native full screen where the browser has it, otherwise a fixed full-window stage (iPhone Safari). */
export function useFullscreen(ref) {
  const [isFull, setIsFull] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  useEffect(() => {
    const on = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggle = useCallback(async () => {
    const el = ref.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (pseudoFull) setPseudoFull(false);
      else if (document.fullscreenEnabled && el?.requestFullscreen) await el.requestFullscreen();
      else setPseudoFull(true);
    } catch {
      setPseudoFull((v) => !v);
    }
  }, [ref, pseudoFull]);
  return { isFull, pseudoFull, active: isFull || pseudoFull, toggle };
}

/** "Don't show again" for the how-to-play card, remembered per student on this device. */
export function useHowtoSkip() {
  const userId = useAuth()?.user?._id ?? 'guest';
  const key = `agricore.labelling.skipHowto.${userId}`;
  const read = () => {
    try {
      return window.localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  };
  const [skip, setSkipState] = useState(read);
  const setSkip = (value) => {
    setSkipState(value);
    try {
      if (value) window.localStorage.setItem(key, '1');
      else window.localStorage.removeItem(key);
    } catch {
      // Storage blocked: the card simply shows again next time.
    }
  };
  return [skip, setSkip];
}

/**
 * Spreads boxes along one side so each sits as close as it can to the part it
 * labels without overlapping the others (and without leaving the side). Keeps
 * their order, so the arrows of one side never cross.
 */
export function spreadAlong(items, size, gap = BOX_GAP) {
  const out = [...items].sort((a, b) => a.want - b.want).map((it) => ({ ...it, start: it.want - it.len / 2 }));
  for (let i = 0; i < out.length; i += 1) out[i].start = Math.max(out[i].start, i ? out[i - 1].start + out[i - 1].len + gap : 0);
  for (let i = out.length - 1; i >= 0; i -= 1) {
    const end = i < out.length - 1 ? out[i + 1].start - gap : size;
    if (out[i].start + out[i].len > end) out[i].start = end - out[i].len;
  }
  for (let i = 0; i < out.length; i += 1) out[i].start = Math.max(out[i].start, i ? out[i - 1].start + out[i - 1].len + gap : 0);
  const need = out.reduce((s, o) => s + o.len, 0) + gap * Math.max(0, out.length - 1);
  return { pos: Object.fromEntries(out.map((o) => [o.id, Math.round(o.start)])), need };
}

