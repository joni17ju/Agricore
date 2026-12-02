import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createBackGuard, linkTarget, shouldConfirmExit } from './exitGuard.js';

/** Keys that do not count as starting to play. */
const IDLE_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'CapsLock']);

/**
 * Asks "Leave this mission?" before any way out of a run in progress: the back
 * arrow and every other link on the page, the browser's or phone's back
 * button, and (only when the run cannot be saved) a reload or closing the tab.
 *
 *   runKey   changes with each new or resumed run (nothing started yet);
 *   resumed  a resumed run already has progress;
 *   saved    the game autosaves this run (it can be continued later);
 *   stageRef the game's stage: a tap or key there means the run has started,
 *            and a [data-mission-complete] element there is the game's own
 *            completion screen (no dialog).
 *
 * Returns the open request (or null), Stay and Leave, and the time the dialog
 * has been open in this run (it is not counted as playing time).
 */
export function useExitGuard({ phase, result, saved, stageRef, backTo, runKey, resumed, onOpen }) {
  const navigate = useNavigate();
  const [started, setStarted] = useState(Boolean(resumed));
  const [complete, setComplete] = useState(false);
  const [ask, setAsk] = useState(null);
  const pausedMs = useRef(0);
  const openedAt = useRef(0);
  const latest = useRef({ backTo, onOpen });
  latest.current = { backTo, onOpen };

  const open = useCallback((request) => {
    setAsk((current) => {
      if (current) return current; // never two at once
      openedAt.current = performance.now();
      return request;
    });
  }, []);
  const [guard] = useState(() => {
    const backGuard = createBackGuard(window, () => {
      // An in-game dialog is open: the back button closes it first (no stacked dialogs).
      const other = document.querySelector('[aria-modal="true"]:not(.exit-dialog__box)');
      if (other) {
        other.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        backGuard.stay();
        return;
      }
      latest.current.onOpen?.('back');
      open({ via: 'back', to: latest.current.backTo });
    });
    return backGuard;
  });

  // A new run: nothing has happened yet (a resumed run has).
  useEffect(() => {
    setStarted(Boolean(resumed));
    setComplete(false);
    setAsk(null);
    pausedMs.current = 0;
  }, [runKey, resumed]);

  // The first tap or key on the stage starts the run.
  useEffect(() => {
    const stage = stageRef.current;
    if (phase !== 'playing' || started || !stage) return undefined;
    const onPointer = (e) => e.isTrusted && setStarted(true);
    const onKey = (e) => {
      if (!e.isTrusted || IDLE_KEYS.has(e.key) || e.target?.closest?.('.mission-topbar, .exit-dialog')) return;
      setStarted(true);
    };
    stage.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      stage.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [phase, started, stageRef, runKey]);

  // The game's own completion screen (its answers are about to be sent): no dialog there.
  useEffect(() => {
    const stage = stageRef.current;
    if (phase !== 'playing' || !stage) return undefined;
    const look = () => setComplete(Boolean(stage.querySelector('[data-mission-complete]')));
    look();
    const observer = new MutationObserver(look);
    observer.observe(stage, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [phase, stageRef, runKey]);

  const active = shouldConfirmExit({ phase, result, started, complete });

  // The back button: armed only while the dialog would be needed.
  useEffect(() => {
    if (active) guard.arm();
    else guard.disarm();
  }, [active, guard]);
  useEffect(() => {
    const onPop = (e) => guard.onPop(e.state);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      guard.disarm();
    };
  }, [guard]);

  // Every link on the page (the back arrow, the logo, any other) asks first.
  useEffect(() => {
    if (!active) return undefined;
    const onClick = (e) => {
      const anchor = e.target?.closest?.('a[href]');
      if (!anchor || anchor.closest('.exit-dialog')) return;
      const to = linkTarget(anchor, e, window.location);
      if (!to) return;
      e.preventDefault();
      e.stopPropagation();
      open({ via: 'link', to });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [active, open]);

  // Reloading or closing the tab: the browser's own question, only when the run cannot be saved.
  useEffect(() => {
    if (!active || saved) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active, saved]);

  // Nothing to ask any more (submitted, finished): close it.
  useEffect(() => {
    if (!active && ask) setAsk(null);
  }, [active, ask]);

  const close = () => {
    pausedMs.current += performance.now() - openedAt.current;
    setAsk(null);
  };
  const stay = () => {
    const via = ask?.via;
    close();
    if (via === 'back') guard.stay();
  };
  const leave = () => {
    const to = ask?.to ?? latest.current.backTo;
    close();
    guard.disarm({ unwind: false });
    // The extra history entry (or this page, after a back press) is replaced: no loop back here.
    navigate(to, { replace: true });
  };

  return { ask, stay, leave, active, pausedMs };
}
