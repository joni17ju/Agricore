import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkRound, dealCards, factsFor, hintFor, labellingRules, publicScenario, revealRound, scoreRound, starsFor } from '../../../utils/photoLabelling.js';
import { ATTEMPT_ENDED_CODES, checkLabellingRound, hintLabellingRound } from '../../../services/missionService.js';
import Icon from '../../common/Icon.jsx';
import WeedSpecimen from '../../illustrations/WeedSpecimen.jsx';
import { useEditMarks } from '../edit/editMode.js';
import { useMissionSound } from '../sound/MissionSound.jsx';
import LabelBoard from './LabelBoard.jsx';
import { CartoonBackdrop, Celebration, IconStrip, RoundIntro, StageDialog, StarRow } from './LabelScreens.jsx';
import LevelActions from './LevelActions.jsx';
import { useFitHeight, useFullscreen } from './labelHooks.js';
import './labelling.css';

const AUTOSAVE_VERSION = 1;
const TOAST_MS = 4200;

/**
 * The checks of a round go to the server (a student's attempt: the answer key
 * never reaches the browser), or are worked out locally in the instructor's
 * preview, which already holds the key. Both give the same answers.
 */
function useChecker({ data, attempt, seed }) {
  const remote = Boolean(attempt?.id && attempt?.labelling?.cards);
  const local = useMemo(() => {
    if (remote || data?.public) return null;
    let n = 0;
    const dealt = dealCards(data, seed ?? 1, () => {
      n += 1;
      return `c${n}${Math.random().toString(36).slice(2, 8)}`;
    });
    return dealt;
  }, [remote, data, seed]);
  const rules = labellingRules(data);
  // The preview's own record of the checks (what the server keeps for a student).
  const recordRef = useRef({});

  const check = useCallback(async (roundId, placements) => {
    if (remote) return checkLabellingRound(attempt.id, roundId, placements);
    const rec = recordRef.current[roundId] ?? {};
    const r = checkRound(data, roundId, placements, local.key);
    if (!r.ok) throw new Error(r.error);
    if (!r.complete) throw new Error('Put a card in every box before checking.');
    const tries = (rec.tries ?? 0) + 1;
    const solved = r.correct === r.total;
    const revealed = !solved && tries >= rules.triesPerRound;
    recordRef.current[roundId] = { tries, hints: rec.hints ?? 0, solved, revealed, correct: r.correct, total: r.total, last: { ...placements }, results: r.results };
    return {
      roundId,
      results: r.results,
      correct: r.correct,
      total: r.total,
      facts: factsFor(data, roundId, Object.keys(r.results).filter((b) => r.results[b])),
      triesLeft: Math.max(0, rules.triesPerRound - tries),
      hintsLeft: Math.max(0, rules.hintsPerRound - (rec.hints ?? 0)),
      solved,
      revealed,
      ...(solved || revealed ? { answers: revealRound(data, roundId, local.key) } : {}),
    };
  }, [remote, attempt, local, data, rules]);

  const hint = useCallback(async (roundId) => {
    if (remote) return hintLabellingRound(attempt.id, roundId);
    const rec = recordRef.current[roundId] ?? {};
    if ((rec.hints ?? 0) >= rules.hintsPerRound) throw new Error('No hints left for this round.');
    const h = hintFor(data, roundId, local.key, rec.results);
    if (!h) throw new Error('Every box is already right.');
    recordRef.current[roundId] = { ...rec, tries: rec.tries ?? 0, hints: (rec.hints ?? 0) + 1 };
    return { roundId, ...h, hintsLeft: rules.hintsPerRound - (rec.hints ?? 0) - 1 };
  }, [remote, attempt, local, data, rules]);

  const cards = remote ? attempt.labelling.cards : local?.cards ?? {};
  const scenario = data?.public ? data : publicScenario(data);
  return { remote, check, hint, cards, scenario, rules, getLocalRecord: () => (local ? { key: local.key, rounds: recordRef.current } : null) };
}

const freshRound = (rules) => ({ placements: {}, last: null, marks: {}, facts: {}, triesLeft: rules.triesPerRound, hintsLeft: rules.hintsPerRound, tries: 0, hints: 0, solved: false, revealed: false, needsFix: false, answers: null, correct: 0, total: 0, hintBox: null });

/**
 * The Module 4 labelling activities, played like a classic labelling
 * activity: photo labelling (real photos, several rounds) and the
 * drag-and-drop levels (one round on a specimen drawing). After the
 * mission's intro screen (its title, how to play, "Don't show again"), one
 * round per picture on a single stage. Drag each word card from the green tray to its
 * box and press Check (the server checks it):
 *   - some wrong: "2 of 4 right - fix the red ones" with Try again; the red
 *     cards go back to the tray, the green ones stay locked; no answers yet;
 *   - all right, or the last try used: the round ends (answers shown only
 *     then, as "Correct answer: …").
 * When every round has ended, the attempt is submitted on its own and the
 * level-complete panel shows the server's score with Next level / Finish
 * module, Retry level, See results and Back to module missions.
 *
 * mode="edit" is the mission content editor: the same screen, held at `at`
 * ({ index, rounds, cards, facts }), with nothing running.
 */
export default function PhotoLabellingGame({ mode = 'play', at = null, mission, onComplete, seed, attempt = null, resume = null, autosave = null, onRetry = null, onShowResult = null, isRetrying = false }) {
  const data = mission.scenarioData;
  const editing = mode === 'edit';
  const ed = useEditMarks();
  const sound = useMissionSound();
  const checker = useChecker({ data, attempt, seed });
  const { scenario, rules } = checker;
  const rounds = scenario.rounds;
  // A run saved before this level was updated (other rounds) is not resumed: the level starts fresh.
  const saved = resume?.labelling && rounds.every((r) => resume.labelling.rounds?.[r.id]) ? resume.labelling : null;
  // The title and how-to-play are on the mission's intro screen (shared by every game): the game opens on the stage.
  const screen = 'play';
  const [index, setIndex] = useState(at?.index ?? Math.min(saved?.index ?? 0, Math.max(0, rounds.length - 1)));
  const [state, setState] = useState(() => at?.rounds ?? saved?.rounds ?? Object.fromEntries(rounds.map((r) => [r.id, freshRound(rules)])));
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [celebrate, setCelebrate] = useState(0);
  const [showFacts, setShowFacts] = useState(Boolean(at?.facts));
  // The level's end: { status: 'saving' | 'done' | 'error', result, error }.
  const [final, setFinal] = useState(null);
  // The attempt can no longer be used (for example the level was updated while it was open).
  const [ended, setEnded] = useState(null);
  const rootRef = useRef(null);
  const submitted = useRef(false);
  const full = useFullscreen(rootRef);
  const fit = useFitHeight(rootRef);

  const round = rounds[index];
  const rs = state[round?.id] ?? freshRound(rules);
  const cards = (editing ? at.cards : checker.cards)[round?.id] ?? [];
  const finished = rs.solved || rs.revealed;
  const allFinished = rounds.every((r) => state[r.id]?.solved || state[r.id]?.revealed);
  const isLast = index >= rounds.length - 1;
  const update = useCallback((id, patch) => setState((s) => ({ ...s, [id]: { ...s[id], ...(typeof patch === 'function' ? patch(s[id]) : patch) } })), []);

  // Autosave the run (a student's attempt only), so a refresh resumes it; never once it is submitted.
  useEffect(() => {
    if (!autosave?.key || !checker.remote || screen !== 'play' || final) return;
    try {
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION,
        attemptId: autosave.attemptId,
        seed,
        log: [],
        week: index + 1,
        savedAt: Date.now(),
        labelling: { index, rounds: state, cards: checker.cards },
      }));
    } catch {
      // Storage blocked: the run continues, it just cannot be resumed.
    }
  }, [autosave, checker.remote, checker.cards, screen, index, state, seed, final]);

  // Messages show briefly over the stage, then fade.
  useEffect(() => {
    if (!message) return undefined;
    const t = window.setTimeout(() => setMessage(null), TOAST_MS);
    return () => window.clearTimeout(t);
  }, [message]);

  const say = (text, tone = 'info') => setMessage({ text, tone, at: Date.now() });

  /** Sends the level (only the placements last checked; the server scores its own record). */
  const submitLevel = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setFinal({ status: 'saving' });
    const answers = { rounds: Object.fromEntries(rounds.map((r) => [r.id, state[r.id]?.last ?? null])) };
    const localRecord = checker.getLocalRecord();
    try {
      const result = await onComplete(answers, localRecord ? { labelling: localRecord } : undefined, { stay: true });
      // The instructor's preview shows its own result and returns nothing.
      if (!result) return;
      setFinal({ status: 'done', result });
      try {
        if (autosave?.key) window.localStorage.removeItem(autosave.key);
      } catch {
        // Nothing to clear.
      }
    } catch (err) {
      submitted.current = false;
      if (err?.code === 'attempt_too_fast') {
        // Finished within the minimum play time: send again in a moment (the effect below resubmits).
        window.setTimeout(() => setFinal(null), 3500);
        return;
      }
      setFinal({ status: 'error', error: err?.message ?? 'Your score could not be saved.' });
    }
  }, [rounds, state, checker, onComplete, autosave]);

  // Every round has ended: the level is submitted by itself.
  useEffect(() => {
    if (!editing && screen === 'play' && allFinished && !final && !submitted.current) submitLevel();
  }, [editing, screen, allFinished, final, submitLevel]);

  const check = async () => {
    if (busy || finished || rs.needsFix) return;
    const missing = round.boxes.filter((b) => !rs.placements[b.id]).length;
    if (missing) {
      say(`Put a card in every box first (${missing} empty).`, 'warn');
      sound.wrong();
      return;
    }
    setBusy(true);
    try {
      const res = await checker.check(round.id, rs.placements);
      update(round.id, (prev) => ({
        marks: res.results,
        last: { ...prev.placements },
        facts: { ...prev.facts, ...res.facts },
        triesLeft: res.triesLeft,
        hintsLeft: res.hintsLeft ?? prev.hintsLeft,
        tries: prev.tries + 1,
        solved: res.solved,
        revealed: res.revealed,
        // Some wrong with tries left: the student fixes the red ones (Try again).
        needsFix: !res.solved && !res.revealed,
        answers: res.answers ?? null,
        correct: res.correct,
        total: res.total,
        hintBox: null,
      }));
      setSelected(null);
      setMessage(null);
      if (res.solved) {
        sound.victory();
        setCelebrate((c) => c + 1);
      } else if (res.revealed) {
        sound.fail();
      } else {
        if (res.correct) sound.correct();
        window.setTimeout(() => sound.wrong(), res.correct ? 250 : 0);
      }
    } catch (err) {
      if (ATTEMPT_ENDED_CODES.includes(err?.code)) setEnded(err.message);
      else say(err.message, 'error');
      sound.wrong();
    } finally {
      setBusy(false);
    }
  };

  /** "Try again": the red cards go back to the tray; the green ones stay, locked. */
  const tryAgain = () => {
    update(round.id, (prev) => ({
      placements: Object.fromEntries(Object.entries(prev.placements).filter(([b]) => prev.marks[b])),
      marks: Object.fromEntries(Object.entries(prev.marks).filter(([, v]) => v)),
      needsFix: false,
    }));
    sound.click();
  };

  const hint = async () => {
    if (busy || finished || rs.needsFix || rs.hintsLeft <= 0) return;
    setBusy(true);
    try {
      const h = await checker.hint(round.id);
      update(round.id, (prev) => {
        const placements = { ...prev.placements };
        const from = Object.keys(placements).find((b) => placements[b] === h.cardId);
        if (from) delete placements[from];
        const occupant = placements[h.boxId];
        if (occupant && from) placements[from] = occupant;
        placements[h.boxId] = h.cardId;
        return { placements, hintBox: h.boxId, hints: prev.hints + 1, hintsLeft: h.hintsLeft };
      });
      sound.drop();
      say(`Hint: "${h.text}" goes in box ${round.boxes.findIndex((b) => b.id === h.boxId) + 1}. Hints lower the score a little.`, 'info');
    } catch (err) {
      if (ATTEMPT_ENDED_CODES.includes(err?.code)) setEnded(err.message);
      else say(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const nextRound = () => {
    setMessage(null);
    setSelected(null);
    setShowFacts(false);
    if (index < rounds.length - 1) {
      setIndex(index + 1);
      sound.click();
    }
  };

  const roundScore = scoreRound({ tries: rs.tries, hints: rs.hints, solved: rs.solved, correct: rs.correct, total: rs.total || round?.boxes.length });
  const factList = round ? round.boxes.map((b, i) => ({ b, i, fact: rs.facts[b.id] ?? (rs.answers?.[b.id]?.fact), text: (rs.answers?.[b.id]?.text) ?? cards.find((c) => c.id === rs.placements[b.id])?.text })).filter((x) => x.fact || editing) : [];
  const levelEnded = allFinished && isLast && finished;

  // The level-complete panel can sit below the fold on a phone: bring it into view.
  useEffect(() => {
    if (!levelEnded) return;
    const t = window.setTimeout(() => rootRef.current?.querySelector('.lab-final')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 300);
    return () => window.clearTimeout(t);
  }, [levelEnded, final?.status]);

  if (!rounds.length) return <p className="text-muted">This activity has no rounds yet.</p>;

  const controls = levelEnded ? null : !finished ? (
    <>
      <button type="button" className="lab-check" onClick={check} disabled={busy || rs.needsFix}><Icon name="check" size={18} strokeWidth={3} /> Check</button>
      <button type="button" className="lab-sq" onClick={hint} disabled={busy || rs.needsFix || rs.hintsLeft <= 0} aria-label={`Hint (${rs.hintsLeft} left)`} title={`Hint (${rs.hintsLeft} left)`}>
        <Icon name="lightbulb" size={18} />
        <span className="lab-sq__badge" aria-hidden="true">{rs.hintsLeft}</span>
      </button>
    </>
  ) : (
    <button type="button" className="lab-check is-next" onClick={nextRound}>Next photo <Icon name="arrow-right" size={18} /></button>
  );

  const factsButton = factList.length > 0 && (
    <button type="button" className="lab-roundend__facts" onClick={() => setShowFacts(true)}><Icon name="lightbulb" size={16} /> Did you know?</button>
  );

  let trayContent = null;
  if (ended) {
    trayContent = (
      <div className="lab-final" role="alert">
        <div className="lab-actions">
          <p className="lab-actions__reason"><Icon name="alert" size={18} /> {ended}</p>
          <div className="lab-actions__row">
            <button type="button" className="lab-act is-primary" onClick={() => (onRetry ? onRetry() : window.location.reload())} disabled={isRetrying}><Icon name="refresh" size={18} /> Start the level again</button>
          </div>
        </div>
      </div>
    );
  } else if (rs.needsFix) {
    trayContent = (
      <div className="lab-fix" role="status">
        <p className="lab-fix__text"><Icon name="alert" size={18} /> <strong>{rs.correct} of {rs.total} right</strong> <span>- fix the red ones</span></p>
        <span className="lab-fix__tries">{rs.triesLeft} {rs.triesLeft === 1 ? 'try' : 'tries'} left</span>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <button type="button" className="lab-act is-primary" onClick={tryAgain} autoFocus><Icon name="refresh" size={18} /> Try again</button>
      </div>
    );
  } else if (levelEnded) {
    const res = final?.result;
    const score = res?.score ?? null;
    trayContent = (
      <div className={`lab-final ${res?.isPassed ? 'is-passed' : ''}`} role="status" aria-live="polite">
        <div className="lab-final__head">
          {score !== null && <StarRow stars={starsFor(score)} />}
          <strong className="lab-final__title">
            {final?.status === 'saving' && 'Level complete · saving your score…'}
            {final?.status === 'error' && 'Your score could not be saved'}
            {final?.status === 'done' && `Level complete · ${score} points${res.isPassed ? ' · Passed' : ''}`}
          </strong>
          {factsButton}
        </div>
        {final?.status === 'error' && (
          <div className="lab-actions">
            <p className="lab-actions__reason">{final.error}</p>
            <div className="lab-actions__row">
              <button type="button" className="lab-act is-primary" onClick={() => { setFinal(null); }}><Icon name="refresh" size={18} /> Save again</button>
            </div>
          </div>
        )}
        {final?.status === 'done' && (
          <LevelActions result={res} onRetry={onRetry} isRetrying={isRetrying} onSeeResults={onShowResult ? () => onShowResult(res) : null} />
        )}
      </div>
    );
  } else if (finished) {
    trayContent = (
      <div className={`lab-roundend ${rs.solved ? 'is-solved' : ''}`}>
        <StarRow stars={starsFor(roundScore)} />
        <span className="lab-roundend__text">{rs.solved ? 'Round complete' : 'Round over'} · {roundScore} points</span>
        {factsButton}
      </div>
    );
  }

  const art = round?.art ?? null;
  // Real photos sit on a calm, plain background; the cartoon field is only for the drawn specimens.
  const photoGame = rounds.length > 0 && rounds.every((r) => !r.art);
  const counter = rounds.length > 1 ? `${index + 1} of ${rounds.length}` : `Level ${mission.levelNumber}`;

  return (
    <div
      ref={rootRef}
      className={`lab-game lab-game--${screen} ${photoGame ? 'lab-game--photo' : ''} ${full.pseudoFull ? 'is-pseudo-full' : ''} ${full.isFull ? 'is-full' : ''}`}
      style={fit ? { '--lab-fit': `${fit}px` } : undefined}
    >
      {!photoGame && <CartoonBackdrop />}
      {screen === 'play' && round && (
        <section className="lab-play" aria-labelledby="lab-round-title">
          <header className="lab-top">
            <h3 id="lab-round-title" className="lab-top__title"><span {...ed(`rounds.${round.id}.title`)}>{round.title}</span>{round.subtitle ? <em> ({round.subtitle})</em> : null}</h3>
            <div className="lab-top__chips">
              {!finished && <span className={`lab-chip ${rs.triesLeft === 1 ? 'is-low' : ''}`}>{rs.triesLeft} {rs.triesLeft === 1 ? 'try' : 'tries'} left</span>}
              <span className="lab-chip lab-chip--count" aria-label={rounds.length > 1 ? `Photo ${index + 1} of ${rounds.length}` : `Level ${mission.levelNumber}`}>{counter}</span>
            </div>
            {(round.intro || editing) && <RoundIntro key={round.id} text={round.intro} startOpen={Boolean(at?.intro)} mark={ed(`rounds.${round.id}.intro`)} />}
          </header>

          <LabelBoard
            key={round.id}
            round={round}
            cards={cards}
            placements={rs.placements}
            onPlace={(placements) => update(round.id, { placements, marks: Object.fromEntries(Object.entries(rs.marks).filter(([b, v]) => v && placements[b])) })}
            marks={rs.marks}
            locked={finished || busy || rs.needsFix || Boolean(ended)}
            reveal={rs.revealed ? rs.answers : null}
            hintBox={rs.hintBox}
            selected={selected}
            setSelected={setSelected}
            sound={sound}
            picture={art
              ? { node: <WeedSpecimen imageKey={art} />, aspect: 1, alt: `${round.title} specimen drawing` }
              : round.width && round.height ? { src: round.image, small: round.imageSmall, width: round.width, height: round.height, aspect: round.width / round.height, alt: round.alt || round.title } : null}
            credit={round.credit || round.license ? { author: round.credit, licence: round.license, licenceUrl: round.licenseUrl, source: round.source } : null}
            controls={controls}
            tools={<IconStrip sound={sound} full={full} />}
            trayContent={trayContent}
            final={levelEnded}
            overlay={(
              <>
                {message && <p key={message.at} className={`lab-toast is-${message.tone}`} role="status">{message.text}</p>}
                {rs.solved && celebrate > 0 && <Celebration key={celebrate} text={rs.tries <= 1 && rs.hints === 0 ? 'Perfect!' : 'Well done!'} />}
                {showFacts && (
                  <StageDialog title="Did you know?" onClose={() => setShowFacts(false)}>
                    <ul className="lab-facts">
                      {factList.map(({ b, i, fact, text }) => (
                        <li key={b.id}><span className="lab-facts__num">{i + 1}</span><span><strong>{text}</strong>: <span {...ed(`${b.edit}.fact`)}>{fact}</span></span></li>
                      ))}
                    </ul>
                  </StageDialog>
                )}
              </>
            )}
          />
        </section>
      )}
    </div>
  );
}
