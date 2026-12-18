/**
 * "Add to journal": a small chip with the clue words lifts off the button and
 * flies in a soft curve into the journal (the open book, the closed book, or
 * on phones the Journal button in the dock), shrinking as it lands. Then the
 * target bounces once and onLand runs (the counter pop and the new entry's
 * highlight). About 700 ms. With reduced motion there is no flight: onLand
 * runs at once. It never throws: a missing target just skips the flight.
 */
export const FLY_MS = 700;

const reduced = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** The journal target that is on screen now (the last visible one wins: an open sheet sits on top). */
export function journalTarget(root = document) {
  const all = [...root.querySelectorAll('[data-journal-target]')];
  return all.reverse().find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }) ?? null;
}

/** Short clue words for the chip. */
export const chipText = (text) => {
  const words = String(text ?? '').trim();
  return words.length > 36 ? `${words.slice(0, 34).trimEnd()}…` : words;
};

export function flyToJournal({ from, text, onLand = () => {}, calm = reduced() }) {
  const land = () => {
    try { onLand(); } catch { /* the animation must never break the game */ }
  };
  try {
    const target = journalTarget();
    if (calm || !from || !target || typeof document.body.animate !== 'function') {
      land();
      return null;
    }
    const a = from.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const chip = document.createElement('span');
    chip.className = 'pc-flychip';
    chip.setAttribute('aria-hidden', 'true');
    chip.textContent = chipText(text);
    document.body.appendChild(chip);
    const c = chip.getBoundingClientRect();
    const x0 = a.left + a.width / 2 - c.width / 2;
    const y0 = a.top + a.height / 2 - c.height / 2;
    const dx = b.left + b.width / 2 - (x0 + c.width / 2);
    const dy = b.top + Math.min(b.height / 2, 40) - (y0 + c.height / 2);
    chip.style.left = `${x0}px`;
    chip.style.top = `${y0}px`;
    // A curve: up first, then down into the journal.
    const lift = -Math.min(120, 40 + Math.abs(dx) * 0.2);
    const anim = chip.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.15}px, ${lift * 0.8}px) scale(1.05)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.35 + lift}px) scale(0.85)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.4 },
    ], { duration: FLY_MS, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      chip.remove();
      target.classList.remove('is-bounce');
      // Restart the bounce even when two clues land quickly one after the other.
      void target.offsetWidth;
      target.classList.add('is-bounce');
      window.setTimeout(() => target.classList.remove('is-bounce'), 520);
      land();
    };
    anim.onfinish = finish;
    anim.oncancel = finish;
    window.setTimeout(finish, FLY_MS + 200);
    return chip;
  } catch {
    land();
    return null;
  }
}
