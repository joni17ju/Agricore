import { useEffect, useState } from 'react';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Pixels hidden under the sticky top bar, read from the CSS token. */
function topbarOffset() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--topbar-height');
  return (Number.parseFloat(value) || 64) + 32;
}

/**
 * The section currently being read: the last heading whose top has passed the
 * top bar. Scroll handling is throttled to one check per frame.
 */
export function useActiveSection(ids) {
  const key = ids.join('|');
  const [active, setActive] = useState(ids[0] ?? null);

  useEffect(() => {
    const list = key ? key.split('|') : [];
    if (list.length === 0) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = topbarOffset();
      let current = list[0];
      for (const id of list) {
        const element = document.getElementById(id);
        if (!element) continue;
        // A section that stops lower (under a second sticky bar) says so with its scroll margin.
        const reach = Math.max(offset, (Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0) + 8);
        if (element.getBoundingClientRect().top - reach <= 0) current = id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [key]);

  return active;
}

/** Scroll to a section and move focus to its heading (smooth unless reduced motion is preferred). */
function jumpTo(event, id, after) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
  after?.();
}

/** A small open book (References). */
const BookIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/**
 * Numbers only for the 4 A's (a small circle, a green check once that A is done). The
 * headings under them have a dot and no number; References has a small book. A long title
 * shows two lines, with the full title on hover or focus.
 */
function TocList({ outline, active, onNavigate, done }) {
  return (
    <ol className="lesson-toc__list">
      {outline.map((item) => {
        const isDone = item.step && done?.has(item.step);
        const marker = item.step
          ? <span className={`lesson-toc__step ${isDone ? 'is-done' : ''}`} aria-hidden="true">{isDone ? <CheckIcon /> : item.number}</span>
          : item.refs ? <span className="lesson-toc__icon" aria-hidden="true"><BookIcon /></span>
            : <span className="lesson-toc__dot" aria-hidden="true" />;
        return (
          <li key={item.id} className={[item.sub ? 'is-sub' : '', item.step ? 'is-step' : ''].filter(Boolean).join(' ') || undefined}>
            <a
              href={`#${item.id}`}
              className={`lesson-toc__link ${active === item.id ? 'is-current' : ''}`}
              aria-current={active === item.id ? 'location' : undefined}
              title={item.title}
              onClick={(event) => jumpTo(event, item.id, onNavigate)}
            >
              {marker}
              <span className="lesson-toc__text">{item.title}{isDone && <span className="visually-hidden"> (done)</span>}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

/** "On this page" as a sticky side list (wide screens). */
export function LessonTocRail({ outline, active, done = null }) {
  return (
    <nav className="lesson-toc lesson-toc--rail" aria-label="On this page">
      <p className="lesson-toc__label">On this page</p>
      <TocList outline={outline} active={active} done={done} />
    </nav>
  );
}

/** "On this page" as a collapsible list above the article (laptop and phone widths). */
export function LessonTocDropdown({ outline, active, done = null }) {
  const [open, setOpen] = useState(false);
  const current = outline.find((item) => item.id === active);
  return (
    <nav className="lesson-toc lesson-toc--drop" aria-label="On this page">
      <button
        type="button"
        className="lesson-toc__summary"
        aria-expanded={open}
        aria-controls="lesson-toc-drop-list"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="lesson-toc__label">On this page</span>
        <span className="lesson-toc__current">
          {current ? `${current.step ? `${current.number}  ` : ''}${current.title}` : `${outline.length} sections`}
        </span>
        <svg className="lesson-toc__chevron" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div id="lesson-toc-drop-list" className="lesson-toc__panel" hidden={!open}>
        <TocList outline={outline} active={active} done={done} onNavigate={() => setOpen(false)} />
      </div>
    </nav>
  );
}
