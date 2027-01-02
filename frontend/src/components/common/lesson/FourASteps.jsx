import { BlankSentence, FlipDeck, GameIntro, ThinkPrompt, shuffled } from './GameParts.jsx';
import './game-parts.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Button from '../Button.jsx';
import Icon from '../Icon.jsx';
import QuestionPager from './QuestionPager.jsx';
import { FOUR_A_STAGES } from '../../../constants/fourAs.js';
import { playLessonSound } from './lessonSound.js';
import './four-a-steps.css';
import ReadingLock from '../../student/ReadingLock.jsx';
import QuestionImage from './QuestionImage.jsx';
import { MatchPairs, PictureChoice, PutInOrder, QuestionPicture, SortGroups, SpotIt } from './QuestionKinds.jsx';
import './question-kinds.css';

const GAMES = Object.freeze({ match: MatchPairs, sort: SortGroups, order: PutInOrder, spot: SpotIt, 'picture-choice': PictureChoice });
const KIND_HEADINGS = Object.freeze({ match: 'Match the pairs', sort: 'Sort into groups', order: 'Put in order', spot: 'Spot it on the photo', 'picture-choice': 'Tap the right picture' });

/**
 * A lesson in the 4 A's card format: Activity, Analysis, Abstraction and
 * Application stacked on one page, with a sticky step bar that scrolls to each
 * section and marks the one being read. A section shows one question card at a
 * time (QuestionPager) and keeps every card mounted, so answers are kept. XP is paid by the server
 * (utils/lessonXp.js).
 *
 * @param {object} fourAs        stages with questions (answer keys never reach students)
 * @param {object} progress      { stages, correct, xp, lessonDone } from the server
 * @param {(stage, questionId, response) => Promise} onAnswer  grades one card
 * @param {() => Promise} [onReadEnd]   the student reached the end of Abstraction
 * @param {() => Promise} [onThinkDone] the student finished a "Think about it" Analysis
 * @param {(root) => node} renderHtml   renders a stage's rich text (lesson figures stay)
 * @param {object} [play]         { to, label, locked, hint, status } the matching mission level
 * @param {object} [finalMission] { to, locked, hint } on the module's last lesson
 */
export const STEP_ICONS = Object.freeze({ activity: 'play', analysis: 'search', abstraction: 'book', application: 'target' });
const STEP_HINTS = Object.freeze({
  activity: 'Warm up with a real example from this lesson.',
  analysis: 'Look closely and answer a few guided questions.',
  abstraction: 'Read the main ideas all the way to the end.',
  application: 'Use what you learned on a real farm problem.',
});
const LEVEL_STATUS = Object.freeze({
  cleared: { icon: 'check-circle', text: 'Cleared' },
  'in-progress': { icon: 'clock', text: 'In progress' },
  'not-played': { icon: 'target', text: 'Not played yet' },
});
const STEP_XP = Object.freeze({ activity: 5, analysis: 10, abstraction: 5, application: 10 });

const STAGE_KEYS = FOUR_A_STAGES.map((stage) => stage.key);
const stageLabel = (key) => FOUR_A_STAGES.find((stage) => stage.key === key)?.label ?? 'Step';
const nextStage = (key) => FOUR_A_STAGES[STAGE_KEYS.indexOf(key) + 1] ?? null;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Scrolls to a section (its scroll-margin keeps it below the sticky bars). */
function scrollToSection(key, smooth) {
  const node = document.getElementById(key);
  if (!node) return;
  node.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'auto', block: 'start' });
  node.focus({ preventScroll: true });
}

/** "Finish lesson": on to the topic links under the lesson (or the section's end in a preview). */
function scrollToTopicLinks() {
  const links = document.querySelector('.lesson-foot');
  const node = links ?? document.getElementById(STAGE_KEYS.at(-1));
  node?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: links ? 'center' : 'end' });
  links?.querySelector('a, button')?.focus({ preventScroll: true });
}

/**
 * One question card. `game` (only on sections made in the game editor) adds
 * the teacher's settings: shuffled choices, hints on or off, own feedback
 * words, counted tries, a blank in the sentence and each choice's feedback.
 * Without it the card is exactly as before.
 */
export function QuestionCard({ stageKey, question, alreadyCorrect, onAnswer, onAnswered, assets, onZoom, game = null, nav = null }) {
  const [response, setResponse] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const settings = game?.settings ?? null;
  const isTrueFalse = game?.gameType === 'true-false' || game?.gameType === 'case-true-false';
  const isBlank = game?.gameType === 'blank' || game?.gameType === 'case-blank';
  const [options] = useState(() => (settings?.shuffle && !isTrueFalse ? shuffled(question.options ?? []) : null));
  const shownOptions = options && options.length === (question.options ?? []).length ? options.map((o) => question.options.find((q) => q.id === o.id) ?? o) : question.options;
  const [wrongTries, setWrongTries] = useState(0);
  const selected = response?.optionId ?? null;
  const Game = GAMES[question.kind] ?? null;
  const [result, setResult] = useState(alreadyCorrect ? { isCorrect: true, feedback: 'You already got this one right.' } : null);
  const [busy, setBusy] = useState(false);
  const [matchStatus, setMatchStatus] = useState(null);
  const feedbackRef = useRef(null);
  const checked = useRef(false);
  const solved = result?.isCorrect;

  const check = async () => {
    if (!response || busy) return;
    setBusy(true);
    try {
      const answer = await onAnswer(stageKey, question.id, response);
      checked.current = true;
      setResult(answer);
      onAnswered();
      if (answer.isCorrect) playLessonSound('correct');
      else setWrongTries((n) => n + 1);
    } catch (error) {
      checked.current = true;
      setResult({ isCorrect: false, feedback: error.message || 'We could not check that. Try again.' });
    } finally {
      setBusy(false);
    }
  };
  // Only after a check: a card solved on an earlier visit must not pull the page to itself.
  useEffect(() => { if (result && checked.current) feedbackRef.current?.focus(); }, [result]);

  const retry = () => {
    setResponse(null);
    setResult(null);
    setAttempt((value) => value + 1);
  };
  // Match cards keep their right pairs: they open the wrong ones themselves.
  const reopen = () => setResult(null);
  const isMatch = question.kind === 'match';
  // A match card shows its own one line help, so a prompt that only says how to tap stays for screen readers only.
  const promptIsHelp = isMatch && /^\s*(tap|drag)\b/i.test(question.prompt ?? '');
  const checkLabel = !isMatch || !matchStatus ? 'Check'
    : response ? `Check ${matchStatus.total} of ${matchStatus.total}`
      : matchStatus.wrong ? 'Fix the amber pairs to check' : 'Match all pairs to check';
  const groupId = `${stageKey}-${question.id}`;

  return (
    <article className="four-a-card" aria-labelledby={`${groupId}-heading`}>
      <h3 className="four-a-card__heading" id={`${groupId}-heading`}>{question.heading || KIND_HEADINGS[question.kind] || 'Choose the best answer'}</h3>
      {question.image && question.kind !== 'spot' && <QuestionImage image={question.image} assets={assets} />}
      {!question.image && question.picture && question.kind !== 'spot' && <QuestionPicture picture={question.picture} assets={assets} onZoom={onZoom} />}
      <p className={promptIsHelp ? 'visually-hidden' : 'four-a-card__prompt'} id={`${groupId}-prompt`}>{isBlank ? <BlankSentence text={question.prompt} /> : question.prompt}</p>
      {settings?.attempts > 0 && !solved && (
        <p className="four-a-card__tries">{wrongTries < settings.attempts ? `Try ${wrongTries + 1} of ${settings.attempts}` : 'You used the counted tries. Keep going to finish this section.'}</p>
      )}
      {Game ? (
        <Game key={attempt} question={question} assets={assets} value={response} result={result} disabled={Boolean(result) || busy} onChange={setResponse} onRetry={isMatch ? reopen : undefined} onStatus={isMatch ? setMatchStatus : undefined} />
      ) : (
      <div className="four-a-card__options" role="radiogroup" aria-labelledby={`${groupId}-prompt`}>
        {shownOptions.map((option) => {
          const isPicked = selected === option.id;
          const state = result && isPicked ? (result.isCorrect ? 'is-correct' : 'is-wrong') : '';
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isPicked}
              className={['four-a-option', isPicked ? 'is-selected' : '', state, option.image ? 'has-image' : ''].filter(Boolean).join(' ')}
              disabled={Boolean(result) || busy}
              onClick={() => setResponse({ optionId: option.id })}
            >
              <span className="four-a-option__mark" aria-hidden="true">
                {state === 'is-correct' ? <Icon name="check" size={18} /> : state === 'is-wrong' ? <Icon name="x" size={18} /> : null}
              </span>
              {option.image && <span className="four-a-option__img"><QuestionImage image={option.image} assets={assets} size="small" /></span>}
              {option.text && <span className="four-a-option__text">{option.text}</span>}
              {state && <span className="visually-hidden">{state === 'is-correct' ? ' (correct)' : ' (not correct)'}</span>}
            </button>
          );
        })}
      </div>
      )}

      {result && (
        <div
          className={`four-a-feedback ${solved ? 'is-correct qk-celebrate' : 'is-wrong'}`}
          role="status"
          tabIndex={-1}
          ref={feedbackRef}
        >
          <p className="four-a-feedback__title">
            <Icon name={solved ? 'check-circle' : 'lightbulb'} size={20} />
            <span>{solved ? (settings?.feedbackCorrect || 'Correct! Nice work.') : isMatch && result.pairResults ? 'Some pairs are not right yet.' : (settings?.feedbackRetry || (settings?.hints === false ? 'Not quite. Try again.' : 'Not quite. Here is a hint.'))}</span>
          </p>
          {result.choiceFeedback && <p className="four-a-feedback__choice">{result.choiceFeedback}</p>}
          {result.explanation && (solved || settings?.hints !== false) && <p>{result.explanation}</p>}
          {!result.explanation && result.feedback && !solved && <p>{result.feedback}</p>}
        </div>
      )}

      {/* One row: Back on the left; Check (or Try again, then Next or Continue) on the right. */}
      <div className="four-a-card__actions">
        {nav?.back}
        <span className="four-a-card__go">
          {!result && !(alreadyCorrect && nav?.next) && <Button size="lg" icon="check" className={isMatch && !response ? 'four-a-check is-waiting' : 'four-a-check'} onClick={check} disabled={!response} isLoading={busy}>{checkLabel}</Button>}
          {result && !solved && !(isMatch && result.pairResults) && <Button size="lg" variant="secondary" icon="refresh" onClick={retry}>Try again</Button>}
          {nav?.next}
        </span>
      </div>
    </article>
  );
}

/**
 * The end marker of the Abstraction. It counts only after the student has
 * really been in the section (its text at the middle of the screen for a
 * moment) and the end then stays on screen, below the step bar. A quick jump
 * or fling past the section does not count.
 */
function ReadEndMarker({ onEnd }) {
  const ref = useRef(null);
  const fired = useRef(false);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const node = ref.current;
    const section = node?.closest('.four-a-step');
    if (!section) return undefined;
    const TICK = 200;
    let read = 0;
    let atEnd = 0;
    const timer = window.setInterval(() => {
      if (fired.current || document.visibilityState === 'hidden') return;
      const box = section.getBoundingClientRect();
      const middle = window.innerHeight / 2;
      if (box.top < middle && box.bottom > middle) read += TICK;
      const marker = node.getBoundingClientRect();
      const covered = document.querySelector('.four-a-stepbar')?.getBoundingClientRect().bottom ?? 0;
      atEnd = marker.top >= Math.max(0, covered) && marker.bottom <= window.innerHeight ? atEnd + TICK : 0;
      if (read >= 1200 && atEnd >= 800) {
        fired.current = true;
        window.clearInterval(timer);
        end.current();
      }
    }, TICK);
    return () => window.clearInterval(timer);
  }, []);
  return <div ref={ref} className="four-a-read-end" aria-hidden="true" />;
}

/**
 * Sticky navigation. It alone follows the scroll, so scrolling never
 * re-renders the cards.
 */
function StepBar({ done, xp, onStageChange = null }) {
  const [current, setCurrent] = useState(STAGE_KEYS[0]);
  const ref = useRef(null);

  // Lets the page remember the step the student is on (Continue reading).
  const report = useRef(onStageChange);
  report.current = onStageChange;
  useEffect(() => { report.current?.(current); }, [current]);

  // Tell the page how tall the bar is, so nothing scrolls underneath it.
  useEffect(() => {
    const bar = ref.current;
    if (!bar || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => bar.parentElement?.style.setProperty('--four-a-bar-height', `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  // Phones: the bar hides while scrolling down and comes back on any scroll up.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const phone = window.matchMedia('(max-width: 639px)');
    let last = window.scrollY;
    // Only the student's own scrolling hides it: a tap on a step or Next scrolls by code and keeps it.
    let touchedAt = 0;
    const touched = () => { touchedAt = Date.now(); };
    const onScroll = () => {
      const y = window.scrollY;
      if (!phone.matches || Math.abs(y - last) < 8) return;
      const byStudent = Date.now() - touchedAt < 600;
      if (y < last) setHidden(false);
      else if (byStudent && y > 200) setHidden(true);
      last = y;
    };
    const inputs = ['wheel', 'touchmove', 'keydown'];
    inputs.forEach((name) => window.addEventListener(name, touched, { passive: true }));
    const onChange = () => { if (!phone.matches) setHidden(false); };
    window.addEventListener('scroll', onScroll, { passive: true });
    phone.addEventListener?.('change', onChange);
    return () => {
      inputs.forEach((name) => window.removeEventListener(name, touched));
      window.removeEventListener('scroll', onScroll);
      phone.removeEventListener?.('change', onChange);
    };
  }, []);

  // Scroll spy: the last section whose top has passed just under the bar.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = (ref.current?.getBoundingClientRect().bottom ?? 0) + 32;
      const nodes = STAGE_KEYS.map((key) => document.getElementById(key)).filter(Boolean);
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const passed = nodes.filter((node) => node.getBoundingClientRect().top <= (atBottom ? window.innerHeight / 2 : line));
      setCurrent(passed.at(-1)?.id ?? STAGE_KEYS[0]);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const go = (key) => {
    // Replace, not push: a tap sets the address without filling the history.
    window.history.replaceState(window.history.state, '', `#${key}`);
    scrollToSection(key, true);
  };

  return (
    <nav className={`four-a-stepbar${hidden ? ' is-hidden' : ''}`} aria-label="Lesson steps" ref={ref} onFocus={() => setHidden(false)}>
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
      <div className="four-a-stepbar__foot">
        <div
          className="four-a-stepbar__progress"
          role="progressbar"
          aria-label="Sections finished"
          aria-valuemin={0}
          aria-valuemax={STAGE_KEYS.length}
          aria-valuenow={done.size}
        >
          <span style={{ width: `${(done.size / STAGE_KEYS.length) * 100}%` }} />
        </div>
        {/* The long text is read aloud; on a narrow bar the short one shows instead (the long one stays for screen readers). */}
        <p className="four-a-stepbar__xp">
          <Icon name="star" size={16} />
          <span className="four-a-stepbar__xp-long">Lesson XP: {xp} of 40</span>
          <span className="four-a-stepbar__xp-short" aria-hidden="true">{xp}/40 XP</span>
        </p>
      </div>
    </nav>
  );
}

/** One celebration at a time; later ones wait their turn. */
function Cheers({ queue, onShown }) {
  const cheer = queue[0] ?? null;
  useEffect(() => {
    if (!cheer) return undefined;
    playLessonSound(cheer.sound);
    const timer = window.setTimeout(onShown, cheer.big ? 5000 : 2600);
    return () => window.clearTimeout(timer);
  }, [cheer, onShown]);
  return (
    <div className="four-a-cheers" role="status">
      {cheer && (
        <div className={`four-a-cheer${cheer.big ? ' is-big' : ''}`} key={cheer.title}>
          <Icon name={cheer.big ? 'award' : 'sparkles'} size={22} />
          <div>
            <p className="four-a-cheer__title">{cheer.title}</p>
            <p>{cheer.text}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FourASteps({ fourAs, progress, onAnswer, onReadEnd, onThinkDone = null, renderHtml, play = null, finalMission = null, assets = {}, onZoom = null, onStageChange = null, onDoneChange = null }) {
  const [done, setDone] = useState(() => new Set(progress?.stages ?? []));
  // Tell the page which steps are done (the On this page list shows a green check).
  useEffect(() => { onDoneChange?.(new Set(done)); }, [done, onDoneChange]);
  const [correct, setCorrect] = useState(() => new Set(progress?.correct ?? []));
  const [xp, setXp] = useState(progress?.xp ?? 0);
  const [cheers, setCheers] = useState([]);
  const shown = useCallback(() => setCheers((queue) => queue.slice(1)), []);

  // A link or refresh with #analysis (and so on) lands on that section.
  useEffect(() => {
    const key = window.location.hash.slice(1);
    if (!STAGE_KEYS.includes(key)) return undefined;
    // After the app's own scroll to the top on a new page.
    const timer = window.setTimeout(() => scrollToSection(key, false), 150);
    return () => window.clearTimeout(timer);
  }, []);

  const celebrate = (award, stageKey) => {
    if (!award) return;
    if (award.progress) {
      // Answers can arrive out of order, so progress only ever grows.
      setDone((previous) => new Set([...previous, ...award.progress.stages]));
      setCorrect((previous) => new Set([...previous, ...award.progress.correct]));
      setXp((previous) => Math.max(previous, award.progress.xp));
    }
    if (award.xpAwarded > 0) {
      const cheer = award.lessonDone && award.badge
        ? { title: 'Lesson Complete!', text: `You finished all four steps. +${award.xpAwarded} XP and a Lesson Complete badge.`, big: true, sound: 'badge' }
        : { title: `${stageLabel(stageKey)} done!`, text: `+${award.xpAwarded} XP`, sound: 'chime' };
      setCheers((queue) => [...queue, cheer]);
    }
  };

  const answer = async (stageKey, questionId, response) => {
    const result = await onAnswer(stageKey, questionId, response);
    if (result?.isCorrect) {
      setCorrect((previous) => new Set(previous).add(`${stageKey}:${questionId}`));
      celebrate(result, stageKey);
    }
    return result;
  };
  // "Think about it" (Analysis): the student says they thought about it; the server pays the step once.
  const thinkDone = async () => {
    if (!onThinkDone) return;
    try {
      celebrate(await onThinkDone(), 'analysis');
    } catch {
      // It still counts next time; never block the lesson.
    }
  };
  const readEnd = async () => {
    if (!onReadEnd) return;
    try {
      celebrate(await onReadEnd(), 'abstraction');
    } catch {
      // Reading still counts next time; never block the lesson.
    }
  };

  const intros = useMemo(
    () => Object.fromEntries(STAGE_KEYS.map((key) => [key, renderHtml(fourAs?.[key]?.contentBody ?? '', key)])),
    [renderHtml, fourAs],
  );

  return (
    <div className="four-a-steps">
      <StepBar done={done} xp={xp} onStageChange={onStageChange} />
      <Cheers queue={cheers} onShown={shown} />

      {STAGE_KEYS.map((key) => {
        const questions = fourAs?.[key]?.questions ?? [];
        // Sections made in the game editor (older lessons have none).
        const game = key === 'abstraction' ? null : fourAs?.[key]?.game ?? null;
        return (
          <section key={key} id={key} tabIndex={-1} className={`four-a-step four-a-step--${key}`} aria-labelledby={`four-a-${key}-title`}>
            <header className="four-a-step__head">
              <span className="four-a-step__badge" aria-hidden="true"><Icon name={STEP_ICONS[key]} size={22} /></span>
              <div>
                <h2 id={`four-a-${key}-title`}>{stageLabel(key)}</h2>
                <p className="four-a-step__hint">
                  {STEP_HINTS[key]} <span className="four-a-step__xp">+{STEP_XP[key]} XP</span>
                  {done.has(key) && <span className="four-a-step__done"><Icon name="check-circle" size={16} /> Done</span>}
                </p>
              </div>
            </header>

            {/* The instruction of the practice steps is optional: no empty box when there is none. */}
            {(key === 'abstraction' || (fourAs?.[key]?.contentBody ?? '').trim()) && (
              <div className={key === 'abstraction' ? 'rich-text lesson-prose' : 'rich-text four-a-step__intro'}>{intros[key]}</div>
            )}

            {key === 'abstraction' && !done.has(key) && <ReadEndMarker onEnd={readEnd} />}

            {game && <GameIntro game={game} assets={assets} onZoom={onZoom} />}
            {game?.gameType === 'flip' && <FlipDeck cards={game.flipCards} assets={assets} />}

            {game?.gameType === 'think' && (
              <ThinkPrompt prompt={game.thinkPrompt} done={done.has(key)} onDone={thinkDone} />
            )}
            {questions.length > 0 && (
              <QuestionPager
                questions={questions}
                isCorrect={(question) => correct.has(`${key}:${question.id}`)}
                continueLabel={nextStage(key) ? `Continue to ${nextStage(key).label}` : 'Finish lesson'}
                onContinue={() => (nextStage(key) ? scrollToSection(nextStage(key).key, true) : scrollToTopicLinks())}
                renderCard={(question, onAnswered, nav) => (
                  <QuestionCard
                    nav={nav}
                    stageKey={key}
                    question={question}
                    alreadyCorrect={correct.has(`${key}:${question.id}`)}
                    onAnswer={answer}
                    onAnswered={onAnswered}
                    assets={assets}
                    onZoom={onZoom}
                    game={game}
                  />
                )}
              />
            )}
            {game?.thinkPrompt && game.gameType !== 'think' && <ThinkPrompt prompt={game.thinkPrompt} />}

            {key === 'application' && (play || finalMission) && (
              <div className="four-a-missions">
              {play && (
                <div className={`four-a-mission-card${play.reading ? ' has-lock' : ''}`}>
                  <div className="four-a-mission-card__head">
                    <span className="four-a-mission-card__icon" aria-hidden="true"><Icon name="target" size={24} /></span>
                    <p className="four-a-mission-card__title">{play.label}</p>
                  </div>
                  <div className="four-a-mission-card__body">
                    {LEVEL_STATUS[play.status] && (
                      <p className={`four-a-status is-${play.status}`}>
                        <Icon name={LEVEL_STATUS[play.status].icon} size={16} />
                        <span>{LEVEL_STATUS[play.status].text}</span>
                      </p>
                    )}
                    {play.hint && <p className="four-a-mission-card__hint">{play.hint}</p>}
                  </div>
                  <div className="four-a-mission-card__action">
                    {play.reading ? <ReadingLock reading={play.reading} compact /> : <Button size="lg" icon={play.locked ? 'lock' : 'play'} to={play.locked ? undefined : play.to} disabled={play.locked}>Play the mission</Button>}
                  </div>
                </div>
              )}
              {finalMission && (
                <div className="four-a-mission-card is-final">
                  <div className="four-a-mission-card__head">
                    <span className="four-a-mission-card__icon" aria-hidden="true"><Icon name="trophy" size={24} /></span>
                    <p className="four-a-mission-card__title">Final mission</p>
                  </div>
                  <div className="four-a-mission-card__body">
                    <p className="four-a-mission-card__hint">{finalMission.hint || 'Play every level of this module.'}</p>
                  </div>
                  <div className="four-a-mission-card__action">
                    {/* The lock box shows once per page: here only when the card above does not show it. */}
                    {finalMission.reading && !play?.reading
                      ? <ReadingLock reading={finalMission.reading} compact />
                      : finalMission.reading
                        ? <Button size="lg" variant="secondary" icon="lock" disabled>Read the module to unlock</Button>
                        : <Button size="lg" variant="secondary" icon={finalMission.locked ? 'lock' : 'trophy'} to={finalMission.locked ? undefined : finalMission.to} disabled={finalMission.locked}>Open the final mission</Button>}
                  </div>
                </div>
              )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
