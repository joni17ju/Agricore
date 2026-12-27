import { useLayoutEffect, useRef, useState } from 'react';
import Button from '../Button.jsx';

const SWIPE = 60;
// Gestures that start on these belong to them, not to the pager.
const NO_SWIPE = '[draggable="true"], [data-no-swipe], input, textarea, select';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * One question card at a time, with dots under it. Every card stays mounted (the
 * hidden ones keep their answers) but only the current one takes room; the area
 * grows or shrinks to it over about 200 ms (at once with reduced motion).
 *
 * @param {Array<{id: string}>} questions
 * @param {(question) => boolean} isCorrect     answered correctly
 * @param {(question, onAnswered, nav) => node} renderCard  calls onAnswered after a check; nav holds
 *   the card's Back button (not on question 1) and its Next or Continue button (once answered),
 *   which the card shows in its own action row beside Check
 * @param {string} continueLabel                button after the last question
 * @param {() => void} onContinue
 */
export default function QuestionPager({ questions, isCorrect, renderCard, continueLabel, onContinue }) {
  const [index, setIndex] = useState(() => Math.max(0, questions.findIndex((question) => !isCorrect(question))));
  const [answered, setAnswered] = useState(() => new Set());
  const ref = useRef(null);
  const start = useRef(null);
  const stack = useRef(null);
  const lastHeight = useRef(null);
  const total = questions.length;
  const current = Math.min(index, total - 1);
  const many = total > 1;
  const isLast = current === total - 1;
  const question = questions[current];
  if (!question) return null;
  const canGoOn = answered.has(question.id) || isCorrect(question);

  // Animate the area from the old card's height to the new one's.
  useLayoutEffect(() => {
    const node = stack.current;
    const from = lastHeight.current;
    lastHeight.current = null;
    if (!node || from === null || reducedMotion()) return undefined;
    node.style.height = 'auto';
    const to = node.offsetHeight;
    if (Math.abs(to - from) < 2) { node.style.height = ''; return undefined; }
    node.style.height = `${from}px`;
    node.getBoundingClientRect();
    node.style.transition = 'height 200ms ease';
    node.style.height = `${to}px`;
    const done = () => { node.style.transition = ''; node.style.height = ''; };
    const timer = window.setTimeout(done, 260);
    return () => { window.clearTimeout(timer); done(); };
  }, [current]);

  const go = (target) => {
    const next = Math.max(0, Math.min(total - 1, target));
    if (next === current) return;
    const node = ref.current;
    // Focus inside the card that is about to hide would be lost.
    if (node?.querySelector('.four-a-pager__slide.is-current')?.contains(document.activeElement)) node.focus({ preventScroll: true });
    lastHeight.current = stack.current ? stack.current.offsetHeight : null;
    setIndex(next);
    const bar = document.querySelector('.four-a-stepbar')?.getBoundingClientRect().bottom ?? 0;
    if (node && node.getBoundingClientRect().top < bar) node.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  const onKeyDown = (event) => {
    if (!many || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    go(current + (event.key === 'ArrowRight' ? 1 : -1));
  };
  // Swipe by touch or pen. A vertical scroll cancels the pointer (touch-action: pan-y).
  const onPointerDown = (event) => {
    start.current = many && event.pointerType !== 'mouse' && !event.target.closest(NO_SWIPE)
      ? { x: event.clientX, y: event.clientY }
      : null;
  };
  const onPointerUp = (event) => {
    if (!start.current) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    start.current = null;
    if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) go(current + (dx < 0 ? 1 : -1));
  };

  return (
    <div
      className="four-a-pager"
      ref={ref}
      {...(many ? { role: 'group', 'aria-label': `Question ${current + 1} of ${total}`, tabIndex: 0, onKeyDown } : {})}
    >
      <div
        className="four-a-pager__stack"
        ref={stack}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { start.current = null; }}
      >
        {questions.map((item, position) => {
          const here = position === current;
          // Back and Next live in the card's action row, beside Check (only the current card shows them).
          const nav = here ? {
            back: position > 0 ? <Button size="lg" variant="secondary" icon="arrow-left" className="four-a-card__back" onClick={() => go(position - 1)}>Back</Button> : null,
            next: canGoOn ? (
              <Button size="lg" iconRight="arrow-right" className="four-a-pager__next" onClick={() => (isLast ? onContinue() : go(position + 1))}>
                {isLast ? continueLabel : 'Next'}
              </Button>
            ) : null,
          } : { back: null, next: null };
          return (
            <div key={item.id} className={`four-a-pager__slide${here ? ' is-current' : ''}`}>
              {renderCard(item, () => setAnswered((previous) => new Set(previous).add(item.id)), nav)}
            </div>
          );
        })}
      </div>

      {many && (
        <div className="four-a-pager__dots-area">
          <p className="four-a-pager__count" aria-live="polite">Question {current + 1} of {total}</p>
          <ol className="four-a-pager__dots">
            {questions.map((item, position) => {
              const right = isCorrect(item);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={['four-a-dot', position === current ? 'is-current' : '', right ? 'is-done' : ''].filter(Boolean).join(' ')}
                    aria-current={position === current ? 'step' : undefined}
                    aria-label={`Question ${position + 1}, ${right ? 'answered correctly' : 'not answered yet'}`}
                    onClick={() => go(position)}
                  >
                    <span className="four-a-dot__mark" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

    </div>
  );
}
