/*
 * The "Leave this mission?" rules, shared by every game type (kept free of
 * React so they can be tested on their own).
 *
 * The dialog appears only while a run is being played and could be lost or
 * interrupted: not on the intro, the result or a game's own completion
 * screen, not after the answers were submitted, and not before the student
 * has done anything (then leaving loses nothing and happens at once).
 */
export const EXIT_TEXT = Object.freeze({
  title: 'Leave this mission?',
  saved: 'Your progress is saved, so you can come back and continue later.',
  lost: 'If you leave now, your current progress in this level will be lost.',
  stay: 'Stay',
  leave: 'Leave',
});

/** The truthful message: games that autosave the run can be resumed; the others start over. */
export const exitMessage = (saved) => (saved ? EXIT_TEXT.saved : EXIT_TEXT.lost);

/** Whether leaving now must be confirmed. */
export function shouldConfirmExit({ phase, result = null, started = false, complete = false }) {
  return phase === 'playing' && !result && Boolean(started) && !complete;
}

/**
 * Where a click on a link would take the student inside AgriCore, or null when
 * the click does not leave this page in this tab (new tab or window, a
 * download, another site, the same page, a modified click).
 */
export function linkTarget(anchor, event, here) {
  if (!anchor || !anchor.getAttribute) return null;
  if (event && (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return null;
  const href = anchor.getAttribute('href');
  if (!href || href.startsWith('#')) return null;
  const target = anchor.getAttribute('target');
  if ((target && target !== '_self') || anchor.hasAttribute('download')) return null;
  let url;
  try {
    url = new URL(href, here.href);
  } catch {
    return null;
  }
  if (url.origin !== here.origin) return null;
  const to = `${url.pathname}${url.search}${url.hash}`;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  return to;
}

/*
 * The browser's (or the phone's) back button: while the guard is armed, an
 * extra history entry for this same page sits on top, so the first back press
 * only removes it (the page stays) and asks instead. Stay puts it back; Leave
 * goes on; disarming removes it again, so it never needs an extra press later
 * and nothing loops.
 */
export const GUARD_KEY = 'agricoreMissionGuard';

export function createBackGuard(win, onBack) {
  let armed = false;
  let ignoreNext = false;
  const isSentinel = (state) => Boolean(state && state[GUARD_KEY]);
  const push = () => win.history.pushState({ ...(win.history.state ?? {}), [GUARD_KEY]: true }, '');
  return {
    get armed() {
      return armed;
    },
    arm() {
      if (armed) return;
      armed = true;
      if (!isSentinel(win.history.state)) push();
    },
    /** `unwind`: also take the extra entry off the history (the student stays on this page). */
    disarm({ unwind = true } = {}) {
      if (!armed) return;
      armed = false;
      if (unwind && isSentinel(win.history.state)) {
        ignoreNext = true;
        win.history.back();
      }
    },
    /** For each popstate; true when it was the guarded back press (the dialog opens). */
    onPop(state) {
      if (ignoreNext) {
        ignoreNext = false;
        // Armed again meanwhile (React's development double effects): put the entry back.
        if (armed && !isSentinel(state)) push();
        return false;
      }
      if (!armed || isSentinel(state)) return false;
      onBack();
      return true;
    },
    /** Stay after a back press: the extra entry goes back on top. */
    stay() {
      if (armed && !isSentinel(win.history.state)) push();
    },
  };
}
