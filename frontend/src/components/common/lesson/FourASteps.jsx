import { useEffect, useMemo, useRef, useState } from 'react';
import Button from '../Button.jsx';
import Icon from '../Icon.jsx';
import { FOUR_A_STAGES } from '../../../constants/fourAs.js';
import { playLessonSound } from './lessonSound.js';
import './four-a-steps.css';

/**
 * A lesson in the 4 A's card format: a slim step bar (Activity, Analysis,
 * Abstraction, Application), then one step at a time. It opens on Activity.
 * Any step can be opened; XP is paid by the server (utils/lessonXp.js).
 *
 * @param {object} fourAs        stages with questions (answer keys never reach students)
 * @param {object} progress      { stages, correct, xp, lessonDone } from the server
 * @param {(stage, questionId, response) => Promise} onAnswer  grades one card
 * @param {() => Promise} [onReadEnd]   the student reached the end of Abstraction
 * @param {(root) => node} renderHtml   renders a stage's rich text (lesson figures stay)
 * @param {object} [play]         { to, label, locked, hint } the matching mission level
 * @param {object} [finalMission] { to, locked, hint } on the module's last lesson
 */
export const STEP_ICONS = Object.freeze({ activity: 'play', analysis: 'search', abstraction: 'book', application: 'target' });
const STEP_HINTS = Object.freeze({
  activity: 'Warm up with a real example from this lesson.',
  analysis: 'Look closely and answer a few guided questions.',
  abstraction: 'Read the main ideas. Scroll to the end to finish this step.',
  application: 'Use what you learned on a real farm problem.',
});
const STEP_XP = Object.freeze({ activity: 5, analysis: 10, abstraction: 5, application: 10 });

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function QuestionCard({ stageKey, question, number, total, alreadyCorrect, onAnswer, onNext, isLast }) {
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(alreadyCorrect ? { isCorrect: true, feedback: 'You already got this one right.' } : null);
  const [busy, setBusy] = useState(false);
  const feedbackRef = useRef(null);
  const solved = result?.isCorrect;

  const check = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const answer = await onAnswer(stageKey, question.id, { optionId: selected });
      setResult(answer);
      if (answer.isCorrect) playLessonSound('correct');
    } catch (error) {
      setResult({ isCorrect: false, feedback: error.message || 'We could not check that. Try again.' });
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { if (result) feedbackRef.current?.focus(); }, [result]);

  const retry = () => {
    setSelected(null);
    setResult(null);
  };
  const groupId = `${stageKey}-${question.id}`;

  return (
    <article className="four-a-card" aria-labelledby={`${groupId}-heading`}>
      <p className="four-a-card__count">Question {number} of {total}</p>
      <h3 className="four-a-card__heading" id={`${groupId}-heading`}>{question.heading || 'Choose the best answer'}</h3>
      <p className="four-a-card__prompt" id={`${groupId}-prompt`}>{question.prompt}</p>
      <div className="four-a-card__options" role="radiogroup" aria-labelledby={`${groupId}-prompt`}>
        {question.options.map((option) => {
          const isPicked = selected === option.id;
          const state = result && isPicked ? (result.isCorrect ? 'is-correct' : 'is-wrong') : '';
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isPicked}
              className={['four-a-option', isPicked ? 'is-selected' : '', state].filter(Boolean).join(' ')}
              disabled={Boolean(result) || busy}
              onClick={() => setSelected(option.id)}
            >
              <span className="four-a-option__mark" aria-hidden="true">
                {state === 'is-correct' ? <Icon name="check" size={18} /> : state === 'is-wrong' ? <Icon name="x" size={18} /> : null}
              </span>
              <span className="four-a-option__text">{option.text}</span>
              {state && <span className="visually-hidden">{state === 'is-correct' ? ' (correct)' : ' (not correct)'}</span>}
            </button>
          );
        })}
      </div>

      {result && (
        <div
          className={`four-a-feedback ${solved ? 'is-correct' : 'is-wrong'}`}
          role="status"
          tabIndex={-1}
          ref={feedbackRef}
        >
          <p className="four-a-feedback__title">
            <Icon name={solved ? 'check-circle' : 'lightbulb'} size={20} />
            <span>{solved ? 'Correct! Nice work.' : 'Not quite. Here is a hint.'}</span>
          </p>
          {result.explanation && <p>{result.explanation}</p>}
          {!result.explanation && result.feedback && !solved && <p>{result.feedback}</p>}
        </div>
      )}

      <div className="four-a-card__actions">
        {!result && <Button size="lg" icon="check" onClick={check} disabled={!selected} isLoading={busy}>Check</Button>}
        {result && !solved && <Button size="lg" variant="secondary" icon="refresh" onClick={retry}>Try again</Button>}
        {solved && <Button size="lg" iconRight="arrow-right" onClick={onNext}>{isLast ? 'Finish this step' : 'Next question'}</Button>}
      </div>
    </article>
  );
}

function QuestionStep({ stageKey, questions, correct, onAnswer, onDone }) {
  const firstOpen = Math.max(0, questions.findIndex((question) => !correct.has(`${stageKey}:${question.id}`)));
  const [index, setIndex] = useState(firstOpen);
  const question = questions[Math.min(index, questions.length - 1)];
  if (!question) return null;
  const isLast = index >= questions.length - 1;
  return (
    <QuestionCard
      key={question.id}
      stageKey={stageKey}
      question={question}
      number={index + 1}
      total={questions.length}
      alreadyCorrect={correct.has(`${stageKey}:${question.id}`)}
      onAnswer={onAnswer}
      isLast={isLast}
      onNext={() => (isLast ? onDone() : setIndex(index + 1))}
    />
  );
}

/** Calls onEnd once when the end of the Abstraction scrolls into view. */
function ReadEndMarker({ onEnd }) {
  const ref = useRef(null);
  const fired = useRef(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !fired.current) {
        fired.current = true;
        onEnd();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [onEnd]);
  return <div ref={ref} className="four-a-read-end" aria-hidden="true" />;
}

export default function FourASteps({ fourAs, progress, onAnswer, onReadEnd, renderHtml, play = null, finalMission = null }) {
  const [current, setCurrent] = useState('activity');
  const [done, setDone] = useState(() => new Set(progress?.stages ?? []));
  const [correct, setCorrect] = useState(() => new Set(progress?.correct ?? []));
  const [xp, setXp] = useState(progress?.xp ?? 0);
  const [cheer, setCheer] = useState(null);
  const barRef = useRef(null);

  const celebrate = (award, stageKey) => {
    if (!award) return;
    if (award.progress) {
      setDone(new Set(award.progress.stages));
      setCorrect(new Set(award.progress.correct));
      setXp(award.progress.xp);
    }
    if (award.xpAwarded > 0) {
      const label = FOUR_A_STAGES.find((stage) => stage.key === stageKey)?.label ?? 'Step';
      setCheer(award.lessonDone && award.badge
        ? { title: 'Lesson Complete!', text: `You finished all four steps. +${award.xpAwarded} XP and a Lesson Complete badge.`, big: true }
        : { title: `${label} done!`, text: `+${award.xpAwarded} XP` });
      playLessonSound(award.badge ? 'badge' : 'chime');
    }
  };
  useEffect(() => {
    if (!cheer) return undefined;
    const timer = window.setTimeout(() => setCheer(null), cheer.big ? 5000 : 2600);
    return () => window.clearTimeout(timer);
  }, [cheer]);

  const answer = async (stageKey, questionId, response) => {
    const result = await onAnswer(stageKey, questionId, response);
    if (result?.isCorrect) {
      setCorrect((previous) => new Set(previous).add(`${stageKey}:${questionId}`));
      celebrate(result, stageKey);
    }
    return result;
  };
  const readEnd = async () => {
    if (!onReadEnd) return;
    try {
      celebrate(await onReadEnd(), 'abstraction');
    } catch {
      // Reading still counts next time; never block the lesson.
    }
  };

  const go = (key) => {
    setCurrent(key);
    barRef.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
  };
  const order = FOUR_A_STAGES.map((stage) => stage.key);
  const nextKey = order[order.indexOf(current) + 1] ?? null;
  const stage = fourAs?.[current] ?? {};
  const intro = useMemo(() => renderHtml(stage.contentBody ?? '', current), [renderHtml, stage.contentBody, current]);
  const questions = stage.questions ?? [];
  const label = FOUR_A_STAGES.find((item) => item.key === current)?.label;
  const stepFinished = done.has(current);

  return (
    <div className="four-a-steps">
      <nav className="four-a-stepbar" aria-label="Lesson steps" ref={barRef}>
        <ol>
          {FOUR_A_STAGES.map((item, index) => {
            const isDone = done.has(item.key);
            const isCurrent = item.key === current;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  className={['four-a-stepbar__step', isCurrent ? 'is-current' : '', isDone ? 'is-done' : ''].filter(Boolean).join(' ')}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`Step ${index + 1}: ${item.label}${isDone ? ', finished' : ''}`}
                  onClick={() => go(item.key)}
                >
                  <span className="four-a-stepbar__icon" aria-hidden="true">
                    <Icon name={isDone ? 'check' : STEP_ICONS[item.key]} size={18} />
                  </span>
                  <span className="four-a-stepbar__label">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="four-a-stepbar__xp"><Icon name="star" size={16} /> <span>Lesson XP: {xp} of 40</span></p>
      </nav>

      {cheer && (
        <div className={`four-a-cheer${cheer.big ? ' is-big' : ''}`} role="status">
          <Icon name={cheer.big ? 'award' : 'sparkles'} size={22} />
          <div>
            <p className="four-a-cheer__title">{cheer.title}</p>
            <p>{cheer.text}</p>
          </div>
        </div>
      )}

      <section className={`four-a-step four-a-step--${current}`} aria-labelledby={`four-a-${current}-title`}>
        <header className="four-a-step__head">
          <span className="four-a-step__badge" aria-hidden="true"><Icon name={STEP_ICONS[current]} size={22} /></span>
          <div>
            <h2 id={`four-a-${current}-title`} tabIndex={-1}>{label}</h2>
            <p className="four-a-step__hint">{STEP_HINTS[current]} {!stepFinished && <span className="four-a-step__xp">+{STEP_XP[current]} XP</span>}</p>
          </div>
        </header>

        <div className={current === 'abstraction' ? 'rich-text lesson-prose' : 'rich-text four-a-step__intro'}>{intro}</div>

        {current === 'abstraction' && <ReadEndMarker key="read-end" onEnd={readEnd} />}

        {questions.length > 0 && (
          <QuestionStep
            key={current}
            stageKey={current}
            questions={questions}
            correct={correct}
            onAnswer={answer}
            onDone={() => nextKey && go(nextKey)}
          />
        )}

        {current === 'application' && (play || finalMission) && (
          <div className="four-a-missions">
            {play && (
              <div className="four-a-mission-card">
                <span className="four-a-mission-card__icon" aria-hidden="true"><Icon name="target" size={24} /></span>
                <div>
                  <p className="four-a-mission-card__title">{play.label}</p>
                  {play.hint && <p className="four-a-mission-card__hint">{play.hint}</p>}
                </div>
                <Button size="lg" icon={play.locked ? 'lock' : 'play'} to={play.locked ? undefined : play.to} disabled={play.locked}>Play the mission</Button>
              </div>
            )}
            {finalMission && (
              <div className="four-a-mission-card is-final">
                <span className="four-a-mission-card__icon" aria-hidden="true"><Icon name="trophy" size={24} /></span>
                <div>
                  <p className="four-a-mission-card__title">Final mission</p>
                  <p className="four-a-mission-card__hint">{finalMission.hint || 'Play every level of this module.'}</p>
                </div>
                <Button size="lg" variant="secondary" icon={finalMission.locked ? 'lock' : 'trophy'} to={finalMission.locked ? undefined : finalMission.to} disabled={finalMission.locked}>Open the final mission</Button>
              </div>
            )}
          </div>
        )}

        {nextKey && (questions.length === 0 || stepFinished) && (
          <div className="four-a-step__next">
            <Button size="lg" iconRight="arrow-right" onClick={() => go(nextKey)}>
              Next: {FOUR_A_STAGES.find((item) => item.key === nextKey)?.label}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
