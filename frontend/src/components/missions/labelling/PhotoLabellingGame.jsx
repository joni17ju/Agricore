import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkRound, dealCards, factsFor, hintFor, labellingRules, publicScenario, revealRound, scoreRound, starsFor } from '../../../utils/photoLabelling.js';
import { checkLabellingRound, hintLabellingRound } from '../../../services/missionService.js';
import Icon from '../../common/Icon.jsx';
import { SpeakerIcon, useMissionSound } from '../sound/MissionSound.jsx';
import LabelBoard from './LabelBoard.jsx';
import './labelling.css';

const AUTOSAVE_VERSION = 1;
const WRONG_RETURN_MS = 900;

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

const freshRound = (rules) => ({ placements: {}, last: null, marks: {}, facts: {}, triesLeft: rules.triesPerRound, hintsLeft: rules.hintsPerRound, tries: 0, hints: 0, solved: false, revealed: false, answers: null, correct: 0, total: 0, hintBox: null });

function Confetti() {
  return (
    <div className="lab-confetti" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ '--x': `${(i * 53) % 100}%`, '--d': `${(i % 6) * 70}ms`, '--r': `${(i % 5) * 70 - 140}deg` }} />)}
    </div>
  );
}

function StarRow({ stars, label }) {
  return (
    <span className="lab-stars" role="img" aria-label={label ?? `${stars} of 3 stars`}>
      {[0, 1, 2].map((i) => <Icon key={i} name="star" size={18} className={i < stars ? 'is-on' : ''} />)}
    </span>
  );
}

/**
 * Photo labelling (Module 4): a title screen, a how-to-play card, then one
 * round per photo. Drag each word card to its box, press Check: right boxes
 * turn green and show a fact, wrong cards pop back to the tray. A round has a
 * few tries (then the answers are shown) and hints for a small penalty. At the
 * end only the placements last checked are sent; the server scores its own
 * record of the checks.
 */
export default function PhotoLabellingGame({ mission, onComplete, seed, attempt = null, resume = null, autosave = null }) {
  const data = mission.scenarioData;
  const sound = useMissionSound();
  const checker = useChecker({ data, attempt, seed });
  const { scenario, rules } = checker;
  const rounds = scenario.rounds;
  const saved = resume?.labelling ?? null;
  const [screen, setScreen] = useState(saved ? 'play' : 'title');
  const [index, setIndex] = useState(saved?.index ?? 0);
  const [state, setState] = useState(() => saved?.rounds ?? Object.fromEntries(rounds.map((r) => [r.id, freshRound(rules)])));
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [celebrate, setCelebrate] = useState(0);
  const [pseudoFull, setPseudoFull] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const rootRef = useRef(null);
  const submitted = useRef(false);

  const round = rounds[index];
  const rs = state[round?.id] ?? freshRound(rules);
  const cards = checker.cards[round?.id] ?? [];
  const finished = rs.solved || rs.revealed;
  const allFinished = rounds.every((r) => state[r.id]?.solved || state[r.id]?.revealed);
  const update = useCallback((id, patch) => setState((s) => ({ ...s, [id]: { ...s[id], ...(typeof patch === 'function' ? patch(s[id]) : patch) } })), []);

  // Autosave the run (a student's attempt only), so a refresh resumes it.
  useEffect(() => {
    if (!autosave?.key || !checker.remote || screen !== 'play') return;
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
  }, [autosave, checker.remote, checker.cards, screen, index, state, seed]);

  useEffect(() => {
    const on = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const say = (text, tone = 'info') => setMessage({ text, tone, at: Date.now() });

  const check = async () => {
    if (busy || finished) return;
    const missing = round.boxes.filter((b) => !rs.placements[b.id]).length;
    if (missing) {
      say(`Put a card in every box first (${missing} empty).`, 'warn');
      sound.wrong();
      return;
    }
    setBusy(true);
    try {
      const res = await checker.check(round.id, rs.placements);
      const marks = res.results;
      update(round.id, (prev) => ({
        marks,
        last: { ...prev.placements },
        facts: { ...prev.facts, ...res.facts },
        triesLeft: res.triesLeft,
        hintsLeft: res.hintsLeft ?? prev.hintsLeft,
        tries: prev.tries + 1,
        solved: res.solved,
        revealed: res.revealed,
        answers: res.answers ?? null,
        correct: res.correct,
        total: res.total,
        hintBox: null,
      }));
      setSelected(null);
      if (res.solved) {
        sound.victory();
        setCelebrate((c) => c + 1);
        say(rs.tries === 0 && rs.hints === 0 ? 'Perfect! Every label is right on the first try.' : 'All labels are right!', 'ok');
      } else if (res.revealed) {
        sound.fail();
        say(`${res.correct} of ${res.total} right. No tries left: the answers are shown in amber.`, 'warn');
      } else {
        if (res.correct) sound.correct();
        window.setTimeout(() => sound.wrong(), res.correct ? 250 : 0);
        say(`${res.correct} of ${res.total} right. The wrong cards go back to the tray: try again (${res.triesLeft} ${res.triesLeft === 1 ? 'try' : 'tries'} left).`, 'warn');
        // Wrong cards pop back to the tray after a moment; right ones stay, locked.
        window.setTimeout(() => {
          update(round.id, (prev) => ({
            placements: Object.fromEntries(Object.entries(prev.placements).filter(([b]) => marks[b])),
            marks: Object.fromEntries(Object.entries(prev.marks).filter(([, v]) => v)),
          }));
        }, WRONG_RETURN_MS);
      }
    } catch (err) {
      say(err.message, 'error');
      sound.wrong();
    } finally {
      setBusy(false);
    }
  };

  const hint = async () => {
    if (busy || finished || rs.hintsLeft <= 0) return;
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
      say(`Hint: "${h.text}" goes in box ${round.boxes.findIndex((b) => b.id === h.boxId) + 1}. Hints lower this round's score a little.`, 'info');
    } catch (err) {
      say(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const nextRound = () => {
    setMessage(null);
    setSelected(null);
    if (index < rounds.length - 1) {
      setIndex(index + 1);
      sound.click();
      rootRef.current?.scrollIntoView?.({ block: 'start' });
    }
  };

  const finish = () => {
    if (submitted.current || !allFinished) return;
    submitted.current = true;
    const answers = { rounds: Object.fromEntries(rounds.map((r) => [r.id, state[r.id].last])) };
    const localRecord = checker.getLocalRecord();
    onComplete(answers, localRecord ? { labelling: localRecord } : undefined);
    window.setTimeout(() => {
      submitted.current = false;
    }, 5000);
  };

  const toggleFullscreen = async () => {
    const el = rootRef.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled && el?.requestFullscreen) await el.requestFullscreen();
      else setPseudoFull((v) => !v);
    } catch {
      setPseudoFull((v) => !v);
    }
  };

  const roundScore = scoreRound({ tries: rs.tries, hints: rs.hints, solved: rs.solved, correct: rs.correct, total: rs.total || round?.boxes.length });
  const progress = Math.round((rounds.filter((r) => state[r.id]?.solved || state[r.id]?.revealed).length / Math.max(1, rounds.length)) * 100);
  const factList = round ? round.boxes.map((b, i) => ({ b, i, fact: rs.facts[b.id] ?? (rs.answers?.[b.id]?.fact), text: (rs.answers?.[b.id]?.text) ?? cards.find((c) => c.id === rs.placements[b.id])?.text })).filter((x) => x.fact) : [];

  if (!rounds.length) return <p className="text-muted">This activity has no rounds yet.</p>;

  return (
    <div ref={rootRef} className={`lab-game ${pseudoFull ? 'is-pseudo-full' : ''} ${isFull ? 'is-full' : ''}`}>
      {screen === 'title' && (
        <section className="lab-title">
          <div className="lab-title__card">
            <Icon name="leaf" size={44} className="lab-title__icon" />
            <h2>{scenario.activityName ?? scenario.title}</h2>
            <p className="lab-title__bar">{scenario.subtitle ?? 'Labelling Activity'}</p>
            <p className="lab-title__meta">{rounds.length} photos · {rules.triesPerRound} tries each</p>
            <button type="button" className="lab-big-btn" onClick={() => { sound.start(); setScreen('howto'); }}>Let's go!</button>
          </div>
        </section>
      )}

      {screen === 'howto' && (
        <section className="lab-title">
          <div className="lab-title__card lab-howto">
            <h2><Icon name="info" size={22} /> How to play</h2>
            <p className="lab-howto__lead">Drag and drop the word cards into the right boxes on the photo!</p>
            <ol>
              <li>Drag a card onto a box (or tap a card, then tap a box). Drop a card on a filled box to swap.</li>
              <li>Press <strong>Check</strong>. Right labels turn green and show a fact; wrong cards go back to the tray.</li>
              <li>You have {rules.triesPerRound} tries per photo. A <strong>Hint</strong> fills one box for a small penalty.</li>
            </ol>
            <button type="button" className="lab-big-btn" onClick={() => { sound.click(); setScreen('play'); }}><Icon name="play" size={20} /> Play</button>
          </div>
        </section>
      )}

      {screen === 'play' && round && (
        <section className="lab-play" aria-labelledby="lab-round-title">
          <header className="lab-head">
            <div className="lab-head__count">Photo {index + 1} of {rounds.length}{!finished && <span className="lab-head__tries"> · {rs.triesLeft} {rs.triesLeft === 1 ? 'try' : 'tries'} left</span>}</div>
            <div className="lab-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Rounds finished"><span style={{ width: `${progress}%` }} /></div>
            <h3 id="lab-round-title">{round.title}</h3>
            {round.intro && <p className="lab-head__intro">{round.intro}</p>}
          </header>

          <LabelBoard
            key={round.id}
            round={round}
            cards={cards}
            placements={rs.placements}
            onPlace={(placements) => update(round.id, { placements, marks: Object.fromEntries(Object.entries(rs.marks).filter(([b, v]) => v && placements[b])) })}
            marks={rs.marks}
            locked={finished || busy}
            reveal={rs.revealed ? rs.answers : null}
            hintBox={rs.hintBox}
            selected={selected}
            setSelected={setSelected}
            sound={sound}
          />
          {(round.credit || round.license) && <p className="lab-credit">Photo: {round.credit}{round.license ? ` · ${round.license}` : ''}</p>}

          {message && <p key={message.at} className={`lab-message is-${message.tone}`} role="status">{message.text}</p>}

          {factList.length > 0 && (
            <section className="lab-facts" aria-label="Facts">
              <h4><Icon name="lightbulb" size={16} /> Did you know?</h4>
              <ul>
                {factList.map(({ b, i, fact, text }) => (
                  <li key={b.id}><span className="lab-facts__num">{i + 1}</span><span><strong>{text}</strong>: {fact}</span></li>
                ))}
              </ul>
            </section>
          )}

          {finished && (
            <div className={`lab-roundend ${rs.solved ? 'is-solved' : ''}`}>
              {rs.solved && celebrate > 0 && <Confetti key={celebrate} />}
              <StarRow stars={starsFor(roundScore)} />
              <span>{rs.solved ? 'Round complete' : 'Round over'} · {roundScore} points</span>
            </div>
          )}

          <footer className="lab-bar">
            <div className="lab-bar__left">
              {!finished ? (
                <>
                  <button type="button" className="lab-check" onClick={check} disabled={busy}><Icon name="check" size={20} /> Check</button>
                  <button type="button" className="lab-hint" onClick={hint} disabled={busy || rs.hintsLeft <= 0}>
                    <Icon name="lightbulb" size={18} /> Hint <small>({rs.hintsLeft} left)</small>
                  </button>
                  <span className="lab-tries">{rs.triesLeft} {rs.triesLeft === 1 ? 'try' : 'tries'} left</span>
                </>
              ) : index < rounds.length - 1 ? (
                <button type="button" className="lab-check" onClick={nextRound}>Next photo <Icon name="arrow-right" size={20} /></button>
              ) : (
                <button type="button" className="lab-check" onClick={finish} disabled={!allFinished}><Icon name="trophy" size={20} /> See my results</button>
              )}
            </div>
            <div className="lab-bar__right">
              <button type="button" className="lab-icon-btn" onClick={() => sound.setMuted?.(!sound.muted)} aria-pressed={!sound.muted} aria-label={sound.muted ? 'Turn sound on' : 'Turn sound off'} title="Sound">
                <SpeakerIcon muted={sound.muted} />
              </button>
              <button type="button" className="lab-icon-btn" onClick={toggleFullscreen} aria-pressed={isFull || pseudoFull} aria-label={isFull || pseudoFull ? 'Exit full screen' : 'Full screen'} title="Full screen">
                <Icon name={isFull || pseudoFull ? 'collapse' : 'expand'} size={18} />
              </button>
            </div>
          </footer>
        </section>
      )}
    </div>
  );
}
