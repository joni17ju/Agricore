import { useRef, useState } from 'react';
import Button from '../Button.jsx';
import Icon from '../Icon.jsx';

const SWIPE = 60;
// Gestures that start on these belong to them, not to the pager.
const NO_SWIPE = '[draggable="true"], [data-no-swipe], input, textarea, select';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * One question card at a time, with dots under it. Every card stays mounted and
 * stacked in the same place (the hidden ones keep their answers), so the area is
 * always as tall as the tallest card and nothing below jumps.
 *
 * @param {Array<{id: string}>} questions
 * @param {(question) => boolean} isCorrect     answered correctly
 * @param {(question, onAnswered) => node} renderCard  calls onAnswered after a check
 * @param {string} continueLabel                button after the last question
 * @param {() => void} onContinue
 */
export default function QuestionPager({ questions, isCorrect, renderCard, continueLabel, onContinue }) {
  const [index, setIndex] = useState(() => Math.max(0, questions.findIndex((question) => !isCorrect(question))));
  const [answered, setAnswered] = useState(() => new Set());
  const ref = useRef(null);
  const start = useRef(null);
  const total = questions.length;
  const current = Math.min(index, total - 1);
  const many = total > 1;
  const isLast = current === total - 1;
  const question = questions[current];
  if (!question) return null;
  const canGoOn = answered.has(question.id) || isCorrect(question);

  const go = (target) => {
    const next = Math.max(0, Math.min(total - 1, target));
    if (next === current) return;
    const node = ref.current;
    // Focus inside the card that is about to hide would be lost.
    if (node?.querySelector('.four-a-pager__slide.is-current')?.contains(document.activeElement)) node.focus({ preventScroll: true });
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
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { start.current = null; }}
      >
        {questions.map((item, position) => (
          <div key={item.id} className={`four-a-pager__slide${position === current ? ' is-current' : ''}`}>
            {renderCard(item, () => setAnswered((previous) => new Set(previous).add(item.id)))}
          </div>
        ))}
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
                    <span className="four-a-dot__mark" aria-hidden="true">{right && <Icon name="check" size={12} />}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="four-a-pager__nav">
        {current > 0 && <Button size="lg" variant="secondary" icon="arrow-left" onClick={() => go(current - 1)}>Back</Button>}
        {canGoOn && (
          <Button size="lg" iconRight="arrow-right" className="four-a-pager__next" onClick={() => (isLast ? onContinue() : go(current + 1))}>
            {isLast ? continueLabel : 'Next'}
          </Button>
        )}
      </div>
    </div>
  );
}
