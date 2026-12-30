import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { ATTEMPT_ENDED_CODES, decideCard } from '../../../services/missionService.js';
import { useEditMarks } from '../edit/editMode.js';
import { useMissionPaused } from '../exit/missionPause.js';
import { useFitHeight } from '../labelling/labelHooks.js';
import AudioSettings from './audio/AudioSettings.jsx';
import { SFX_NAMES, urls } from './audio/audioManager.js';
import { useScenarioAudio } from './audio/useScenarioAudio.js';
import { displayOrder } from './cardOrder.js';
import { CHARACTERS, Character, CharacterBadge } from './Characters.jsx';
import { CardBack, CardFace, framesFor } from './DecisionCard.jsx';
import { effectFor } from './decisionEffects.js';
import { EffectScene } from './EffectLayer.jsx';
import Scene from './Scene.jsx';
import { METERS, SCENES, meterDelta, sceneFor, splitBubbles } from './scenes.js';
import { initialPick, pickReducer } from './selection.js';
import './scenario.css';

const TYPE_MS = 28;
// The confirmed decision plays out: sound, banner, meters, end state, then the guide speaks.
const EFFECT_STEPS = { sound: 0, banner: 300, meters: 800, settle: 1700, outcome: 2600 };
const CALM_STEPS = { sound: 0, banner: 0, meters: 0, settle: 0, outcome: 900 };
const EFFECT_SFX = { whoosh: 'whoosh', spray: 'spray', sprout: 'sprout', buzz: 'buzz', click: 'click', gate: 'gate' };
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Module 1 (Introduction to Crop Protection) as an animated cartoon scenario
 * game: each scenario is a scene with characters who tell the situation in
 * speech bubbles (the scenario's own words), then three decision cards are
 * dealt; the chosen card plays out on the scene, and the guide explains why.
 *
 * Only the presentation is new. The answers are the same as before,
 * { choices: { [scenarioId]: decisionId } }, scored by the server by id; the
 * cards are shown in a seeded order per attempt (cardOrder.js), and the
 * meters, streak and XP pops are visual only.
 */
export default function ScenarioGame({ mission, onComplete, seed, attempt = null, onAttemptEnded, mode = 'play', at = null }) {
  const data = mission.scenarioData;
  const scenarios = useMemo(() => (Array.isArray(data.scenarios) ? data.scenarios : []), [data]);
  const level = mission.levelNumber ?? 1;
  const { audio, settings, update, unlocked, muted, setMuted, buzz } = useScenarioAudio({ off: mode === 'edit' });
  const editing = mode === 'edit';
  const ed = useEditMarks();
  const rootRef = useRef(null);
  const fit = useFitHeight(rootRef);
  const calm = useMemo(() => editing || reducedMotion(), [editing]);

  const [index, setIndex] = useState(at?.index ?? 0);
  const [phase, setPhase] = useState(at?.phase ?? 'dialogue'); // dialogue → deal → choose → outcome → (next) … → final
  const [bubble, setBubble] = useState(0);
  const [typed, setTyped] = useState(0);
  const [talking, setTalking] = useState(false);
  // Choosing: one card is lifted (selected), then confirmed (selection.js).
  const [pick, dispatch] = useReducer(pickReducer, initialPick);
  const selected = pick.selected;
  const [confirmedOnce, setConfirmedOnce] = useState(false);
  const confirmRef = useRef(null);
  // The decision effect: the effect, how far it has got (0 acting, 1 banner, 2 settled), and how it plays.
  const [effect, setEffect] = useState(null);
  const [fxStage, setFxStage] = useState(0);
  const [fxMode, setFxMode] = useState('play');
  const [deltas, setDeltas] = useState(null);
  const fxSteps = useRef([]);
  const fxTimers = useRef([]);
  const fxClock = useRef({ start: 0, elapsed: 0, running: false });
  const [focusPos, setFocusPos] = useState(0);
  const [answers, setAnswers] = useState(at?.answers ?? {});
  // The server's answer to each confirmed card: { [scenarioId]: { points, isBest, outcome, explanation, best } }.
  const [verdicts, setVerdicts] = useState(at?.verdicts ?? {});
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');
  const [results, setResults] = useState([]);
  const [meters, setMeters] = useState({ food: 50, income: 50, health: 50 });
  const [streak, setStreak] = useState(0);
  const [xpPop, setXpPop] = useState(null);
  const [dealt, setDealt] = useState(0);
  const sent = useRef(false);
  // Animations pause while the tab is hidden (the audio does too, in useScenarioAudio).
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  // ...and while the "Leave this mission?" dialog is open.
  const exitOpen = useMissionPaused();
  const paused = hidden || exitOpen;
  const cardRefs = useRef([]);
  const voiceRun = useRef(0);
  // True while the current line has a real voice (recorded or Read aloud): then no blips at all.
  const voiced = useRef(false);

  const scenario = scenarios[index];
  const sc = useMemo(() => (scenario ? sceneFor(level, scenario) : null), [level, scenario]);
  const sceneDef = sc ? SCENES[sc.scene] : null;
  const bubbles = useMemo(() => (scenario ? splitBubbles(scenario.prompt) : []), [scenario]);
  const order = useMemo(() => (!scenario ? [] : editing ? scenario.choices : displayOrder(scenario.choices, seed, `${level}:${scenario.id}`)), [scenario, seed, level, editing]);
  const palettes = useMemo(() => framesFor(order), [order]);
  const chosen = scenario ? order.find((c) => c.id === answers[scenario.id]) : null;
  const verdict = scenario ? verdicts[scenario.id] : null;
  const best = verdict?.best ?? null;
  const isGood = Boolean(verdict?.isBest);
  const xpPer = Math.round((mission.maxXP ?? 100) / Math.max(1, scenarios.length));

  // What is being said right now: a prompt bubble, or the guide's outcome line.
  const line = useMemo(() => (phase === 'outcome' && chosen
    ? { who: 'mila', text: verdict?.outcome ?? '', key: urls.outcome(sc.key, chosen.id) }
    : phase === 'dialogue' ? { who: sc?.speaker ?? 'mila', text: (editing ? scenario?.prompt : bubbles[bubble]) ?? '', key: urls.voice(sc?.key, bubble + 1) } : null), [phase, chosen, verdict, sc, scenario, bubbles, bubble, editing]);
  const lineText = line?.text ?? '';
  // While a recorded line is being fetched (at most a moment), the text waits so the voice starts with it.
  const [waitingVoice, setWaitingVoice] = useState(false);
  const typing = Boolean(line) && typed < lineText.length && !waitingVoice;
  // The line is fully shown (the Why? panel and the Next buttons appear only then).
  const lineDone = Boolean(line) && !waitingVoice && typed >= lineText.length;

  /* ── Music, ambience and preloading follow the scene (after the first tap) ── */
  useEffect(() => {
    if (!unlocked || !sceneDef) return;
    if (phase === 'final') {
      audio.setMood('victory');
      audio.setAmbience('birds');
      return;
    }
    audio.setMood(sceneDef.music);
    audio.setAmbience(sceneDef.ambience);
    const next = scenarios[index + 1];
    const nextSc = next ? sceneFor(level, next) : null;
    const filesFor = (s, k) => (s ? [...splitBubbles(s.prompt).map((_, n) => urls.voice(k.key, n + 1)), ...s.choices.map((c) => urls.outcome(k.key, c.id))] : []);
    audio.preload([
      ...SFX_NAMES.map(urls.sfx),
      urls.music(sceneDef.music), urls.ambience(sceneDef.ambience),
      ...filesFor(scenario, sc),
      ...(nextSc ? [urls.music(SCENES[nextSc.scene].music), urls.ambience(SCENES[nextSc.scene].ambience), ...filesFor(next, nextSc)] : []),
    ]);
  }, [unlocked, sceneDef, phase, audio, scenarios, index, level, scenario, sc]);

  /* ── Each line: its recorded voice if there is one, else Read aloud or voice blips while it types ── */
  useEffect(() => {
    if (!line) return undefined;
    setTyped(calm ? lineText.length : 0);
    audio.sfx('bubble');
    const run = voiceRun.current + 1;
    voiceRun.current = run;
    const profile = CHARACTERS[line.who] ?? CHARACTERS.mila;
    const speakNow = () => {
      if (voiceRun.current !== run) return;
      setWaitingVoice(false);
      voiced.current = false;
      let handle = audio.playVoice(line.key);
      if (!handle && settings.readAloud) handle = audio.speak(lineText, profile.speech);
      if (handle) {
        voiced.current = true;
        setTalking(true);
        handle.ended.then(() => voiceRun.current === run && setTalking(false));
      } else setTalking(!calm);
    };
    if (audio.has(line.key) || !audio.state.started) speakNow();
    else {
      // A recorded line may still be loading: wait for it briefly, never longer (the blips take over).
      setWaitingVoice(true);
      const timer = window.setTimeout(speakNow, 400);
      // Loaded, or known to have no file: go on at once (no file is the usual case: no wait at all).
      audio.load(line.key).then(() => {
        window.clearTimeout(timer);
        speakNow();
      });
    }
    return () => {
      voiceRun.current += 1;
      audio.stopVoice();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index, bubble, audio]);

  // Music ducks while a character "talks" with blips, as it does for a recorded line.
  const blipping = typing && settings.blips && !settings.readAloud;
  useEffect(() => {
    if (!blipping) return undefined;
    audio.duck(true);
    return () => {
      if (!audio.state.voices) audio.duck(false);
    };
  }, [blipping, audio]);

  // The typewriter (and the blips, one every few letters, when nothing else is speaking).
  useEffect(() => {
    if (!typing) {
      if (!audio.state.voices) setTalking(false);
      return undefined;
    }
    const profile = (CHARACTERS[line.who] ?? CHARACTERS.mila).voice;
    const t = window.setTimeout(() => {
      setTyped((n) => n + 1);
      const ch = lineText[typed];
      if (settings.blips && !settings.readAloud && !voiced.current && typed % 3 === 0 && /\S/.test(ch)) audio.blip(profile, ch);
    }, TYPE_MS);
    return () => window.clearTimeout(t);
  }, [typing, typed, lineText, line, settings.blips, settings.readAloud, audio]);

  /* ── Moving on ── */
  const finishTyping = () => {
    setWaitingVoice(false);
    voiceRun.current += 1;
    setTyped(lineText.length);
    audio.stopVoice();
    setTalking(false);
  };
  const deal = useCallback(() => {
    setPhase('deal');
    setDealt(0);
    audio.sfx('deal');
    const steps = calm ? [0, 0, 0] : [350, 650, 950];
    steps.forEach((ms, i) => window.setTimeout(() => {
      setDealt(i + 1);
      audio.sfx('flip');
    }, ms));
    window.setTimeout(() => {
      setPhase('choose');
      setFocusPos(0);
      window.setTimeout(() => cardRefs.current[0]?.focus({ preventScroll: true }), 30);
    }, calm ? 50 : 1250);
  }, [audio, calm]);

  const advance = () => {
    if (phase !== 'dialogue') return;
    if (!lineDone) return finishTyping();
    if (bubble < bubbles.length - 1) {
      setBubble((b) => b + 1);
      return undefined;
    }
    return deal();
  };

  /* ── The decision effect: each step runs once, on its timer, or at once when skipped ── */
  const clearFxTimers = () => {
    fxTimers.current.forEach((t) => window.clearTimeout(t));
    fxTimers.current = [];
  };
  const runFxStep = (i) => {
    const step = fxSteps.current[i];
    if (!step || step.done) return;
    step.done = true;
    step.fn();
  };
  const scheduleFx = (from) => {
    clearFxTimers();
    fxClock.current = { start: performance.now() - from, elapsed: from, running: true };
    fxSteps.current.forEach((step, i) => {
      if (!step.done) fxTimers.current.push(window.setTimeout(() => runFxStep(i), Math.max(0, step.at - from)));
    });
  };
  const skipEffect = () => {
    if (phase !== 'effect') return;
    clearFxTimers();
    fxClock.current.running = false;
    setFxMode('done');
    fxSteps.current.forEach((_, i) => runFxStep(i));
  };
  // Paused (tab hidden, exit dialog open): the steps wait, and carry on from where they were.
  useEffect(() => {
    if (phase !== 'effect') return;
    if (paused && fxClock.current.running) {
      fxClock.current.elapsed = performance.now() - fxClock.current.start;
      fxClock.current.running = false;
      clearFxTimers();
    } else if (!paused && !fxClock.current.running) scheduleFx(fxClock.current.elapsed);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, phase]);
  useEffect(() => clearFxTimers, []);

  /** A confirmed card goes to the server, which keeps it and answers with its feedback. */
  const confirm = async (choice) => {
    if (phase !== 'choose' || !choice || asking) return;
    setAsking(true);
    setAskError('');
    try {
      const got = await decideCard(attempt?.id, scenario.id, choice.id);
      setVerdicts((v) => ({ ...v, [scenario.id]: got }));
      // The server keeps the first card (for example one confirmed just before the connection dropped).
      play(order.find((c) => c.id === got.choiceId) ?? choice, got);
    } catch (err) {
      if (ATTEMPT_ENDED_CODES.includes(err?.code)) onAttemptEnded?.(err.code);
      setAskError(err?.message ?? 'Your card could not be sent. Please try again.');
      dispatch({ type: 'reset' });
      audio.sfx('wrong');
    } finally {
      setAsking(false);
    }
  };
  /** Acts the decision out. */
  const play = (choice, { points, isBest: good }) => {
    setAnswers((a) => ({ ...a, [scenario.id]: choice.id }));
    setResults((list) => [...list, { scenario, choice, good }]);
    setConfirmedOnce(true);
    audio.sfx('confirm');
    const fx = effectFor(sc.key, choice, good);
    const nextStreak = good ? streak + 1 : 0;
    const at = calm ? CALM_STEPS : EFFECT_STEPS;
    setEffect(fx);
    setFxStage(0);
    setFxMode(calm ? 'done' : 'play');
    setBubble(0);
    setPhase('effect');
    fxSteps.current = [
      { at: at.sound + 120, fn: () => audio.sfx(EFFECT_SFX[fx.sound] ?? 'click') },
      { at: at.banner, fn: () => setFxStage((s) => Math.max(s, 1)) },
      {
        at: at.meters,
        fn: () => {
          // Meters and XP pops: visual only (the server scores the decision ids).
          const d = meterDelta(points);
          setMeters((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.max(5, Math.min(100, v + d[k]))])));
          setDeltas({ key: Date.now(), ...d });
        },
      },
      {
        at: at.settle,
        fn: () => {
          setFxStage(2);
          audio.sfx(good ? 'correct' : 'wrong');
          buzz(good ? 40 : [30, 60, 30]);
          setStreak(nextStreak);
          if (good && nextStreak >= 2) audio.sfx('streak');
        },
      },
      {
        at: at.outcome,
        fn: () => {
          fxClock.current.running = false;
          setFxMode('done');
          setXpPop({ key: Date.now(), xp: Math.round((xpPer * points) / 100) });
          audio.sfx('xp');
          setPhase('outcome');
        },
      },
    ];
    scheduleFx(0);
  };

  // A confirmed pick (Confirm, Enter, or a second tap on the card) starts the effect.
  useEffect(() => {
    if (pick.confirmed && phase === 'choose') confirm(order.find((c) => c.id === pick.confirmed));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick.confirmed]);

  const choose = (choice, pos) => {
    if (phase !== 'choose') return;
    setFocusPos(pos);
    if (selected !== choice.id) audio.sfx('select');
    setAskError('');
    dispatch({ type: 'select', id: choice.id });
  };
  const unpick = () => {
    const pos = order.findIndex((c) => c.id === selected);
    dispatch({ type: 'unselect' });
    audio.sfx('click');
    window.setTimeout(() => cardRefs.current[Math.max(0, pos)]?.focus({ preventScroll: true }), 30);
  };
  // The lifted card's Confirm button takes the focus (Enter confirms; Escape puts it back).
  useEffect(() => {
    if (phase === 'choose' && selected) window.setTimeout(() => confirmRef.current?.focus({ preventScroll: true }), 30);
  }, [selected, phase]);

  const nextScenario = () => {
    audio.stopVoice();
    clearFxTimers();
    setEffect(null);
    setDeltas(null);
    setFxStage(0);
    dispatch({ type: 'reset' });
    if (index < scenarios.length - 1) {
      audio.sfx('transition');
      setIndex((i) => i + 1);
      setBubble(0);
      setXpPop(null);
      setPhase('dialogue');
    } else {
      setPhase('final');
      audio.sfx('complete');
    }
  };

  const finish = () => {
    if (sent.current) return;
    sent.current = true;
    audio.sfx('click');
    onComplete({ choices: answers });
    window.setTimeout(() => {
      sent.current = false;
    }, 5000);
  };

  // Keyboard: Enter/Space advance the story; 1–3 pick a card, arrows move between (or switch) cards,
  // Enter confirms the lifted card, Escape puts it back; during the effect, Enter/Space/Escape skip it.
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || exitOpen) return;
      if (e.target?.closest?.('.sg-audio__panel, input, textarea, select')) return;
      const arrow = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (phase === 'choose') {
        const n = Number(e.key);
        if (n >= 1 && n <= order.length) {
          e.preventDefault();
          choose(order[n - 1], n - 1);
        } else if (arrow && selected) {
          e.preventDefault();
          dispatch({ type: 'switch', dir: arrow, ids: order.map((c) => c.id) });
          audio.sfx('select');
        } else if (arrow && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
          e.preventDefault();
          const p = (focusPos + arrow + order.length) % order.length;
          setFocusPos(p);
          cardRefs.current[p]?.focus({ preventScroll: true });
          audio.sfx('hover');
        } else if (e.key === 'Escape' && selected) {
          e.preventDefault();
          e.stopPropagation();
          unpick();
        } else if (e.key === 'Enter' && selected && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          dispatch({ type: 'confirm' });
        }
      } else if (phase === 'effect' && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
        e.preventDefault();
        skipEffect();
      } else if (phase === 'dialogue' && (e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!scenario && phase !== 'final') return <p className="text-muted">This mission has no scenarios.</p>;

  // The effect has settled into its end state (good or bad), then the outcome follows.
  const settled = phase === 'outcome' || (phase === 'effect' && fxStage >= 2);
  const outcomeMood = settled ? (isGood ? 'good' : 'bad') : phase === 'final' ? 'good' : null;
  const speakerId = phase === 'outcome' ? 'mila' : sc?.speaker;
  // The guide stands on the left; the scenario's villager on the right.
  const villager = sc ? (sc.speaker === 'mila' ? sc.listener : sc.speaker) : null;
  const speakerExpr = settled ? (isGood ? 'happy' : 'thinking') : sc?.mood ?? 'neutral';
  const otherExpr = settled ? (isGood ? 'happy' : 'worried') : 'thinking';
  const goodCount = results.filter((x) => x.good).length;
  const showFx = (phase === 'effect' || phase === 'outcome') && effect;
  const selectedChoice = phase === 'choose' && selected ? order.find((c) => c.id === selected) : null;
  const selectedPos = selectedChoice ? order.indexOf(selectedChoice) : -1;
  // While a card is lifted: a faint, still hint of what it does (never whether it works).
  const hint = selectedChoice && sc ? effectFor(sc.key, selectedChoice, true) : null;
  const react = phase === 'effect' && fxStage >= 2 && effect ? ({ jump: 'cheer' }[effect.react] ?? effect.react) : null;
  // The camera pushes in (and stays in until the next situation) or shakes once.
  const camera = showFx && !calm && effect.camera && (phase === 'effect' || effect.camera === 'push') ? effect.camera : null;

  return (
    <div
      ref={rootRef}
      className={`sg sg--${phase} ${calm ? 'is-calm' : ''} ${paused ? 'is-hidden' : ''} ${phase === 'effect' && fxMode === 'done' ? 'is-skipped' : ''}`}
      style={fit ? { '--sg-fit': `${fit}px` } : undefined}
      onClick={phase === 'effect' ? skipEffect : undefined}
    >
      <Scene
        sceneId={phase === 'final' ? 'harvest-festival' : sc.scene}
        variant={phase === 'final' ? 'day' : sc.variant}
        outcome={outcomeMood}
        camera={camera}
        label={phase === 'final' ? SCENES['harvest-festival'].title : sceneDef.title}
      />
      {showFx && <EffectScene effect={effect} mode={phase === 'outcome' ? 'done' : fxMode} />}
      {hint && <EffectScene key={selected} effect={hint} mode="hint" />}
      {showFx && <div className={`sg-light is-${effect.light}`} aria-hidden="true" />}

      {/* HUD: progress, streak, the (visual) meters, sound settings */}
      <header className="sg-hud">
        <div className="sg-hud__progress" aria-label={`Scenario ${Math.min(index + 1, scenarios.length)} of ${scenarios.length}`}>
          {scenarios.map((s, i) => (
            <span key={s.id} className={`sg-dot ${i < results.length ? (results[i].good ? 'is-good' : 'is-miss') : i === index ? 'is-now' : ''}`} />
          ))}
          <span className="sg-hud__count">{Math.min(index + 1, scenarios.length)}/{scenarios.length}</span>
          {streak >= 2 && <span className="sg-streak" key={streak}><Icon name="flame" size={14} /> {streak}</span>}
        </div>
        <div className="sg-meters" aria-label="Village meters (for fun; not your score)">
          {METERS.map((m) => (
            <div key={m.id} className="sg-meter" title={`${m.label} ${meters[m.id]}%`}>
              <Icon name={m.icon} size={14} />
              <span className="sg-meter__bar"><span style={{ width: `${meters[m.id]}%` }} /></span>
              {deltas && deltas[m.id] ? (
                <span key={deltas.key} className={`sg-meter__delta ${deltas[m.id] > 0 ? 'is-up' : 'is-down'}`} aria-hidden="true">
                  {deltas[m.id] > 0 ? '+' : ''}{deltas[m.id]}
                </span>
              ) : null}
              <span className="sr-only">{m.label} {meters[m.id]}%</span>
            </div>
          ))}
        </div>
        <AudioSettings settings={settings} update={update} muted={muted} setMuted={setMuted} />
      </header>

      {phase !== 'final' && (
        <>
          {/* The cast */}
          <div className={`sg-cast ${react ? `is-${react}` : ''}`} aria-hidden="true">
            <div className={`sg-actor is-left ${speakerId === 'mila' ? 'is-speaking' : ''}`}>
              <Character id="mila" expression={speakerId === 'mila' ? speakerExpr : otherExpr} talking={talking && speakerId === 'mila'} />
            </div>
            {villager && villager !== 'mila' && (
              <div className={`sg-actor is-right ${speakerId === villager ? 'is-speaking' : ''}`}>
                <Character id={villager} expression={speakerId === villager ? speakerExpr : otherExpr} talking={talking && speakerId === villager} />
              </div>
            )}
          </div>

          {/* The speech bubble (visual-novel style), always on screen as captions */}
          {(phase === 'dialogue' || phase === 'outcome') && line && (
            <section
              className={`sg-bubble ${phase === 'outcome' ? (isGood ? 'is-good' : 'is-bad') : ''}`}
              onClick={phase === 'dialogue' ? advance : undefined}
              data-own-sound
            >
              <div className="sg-bubble__tag">
                <CharacterBadge id={line.who} expression={line.who === speakerId ? speakerExpr : 'neutral'} talking={talking} />
                <span><strong>{CHARACTERS[line.who]?.name}</strong> <small>{CHARACTERS[line.who]?.role}</small></span>
                {scenario.dataVisual && phase === 'dialogue' && (
                  <span className={`sg-data is-${scenario.dataVisual.trend}`}>
                    <span {...ed(`scenarios.${scenario.id}.dataVisual.trend`)}><Icon name={scenario.dataVisual.trend === 'down' ? 'trend-down' : 'trend-up'} size={14} /></span> <span {...ed(`scenarios.${scenario.id}.dataVisual.value`)}>{scenario.dataVisual.value}</span> <small {...ed(`scenarios.${scenario.id}.dataVisual.label`)}>{scenario.dataVisual.label}</small>
                  </span>
                )}
                <button
                  type="button"
                  className="sg-iconbtn sg-replay"
                  data-own-sound
                  aria-label="Replay this line"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTyped(0);
                    voiceRun.current += 1;
                    const h = audio.playVoice(line.key) ?? (settings.readAloud ? audio.speak(lineText, CHARACTERS[line.who]?.speech) : null);
                    setTalking(true);
                    h?.ended.then(() => setTalking(false));
                  }}
                >
                  <Icon name="refresh" size={16} />
                </button>
              </div>
              <p className="sg-bubble__text" aria-hidden="true"><span {...ed(phase === 'outcome' ? `scenarios.${scenario.id}.choices.${chosen?.id}.outcome` : `scenarios.${scenario.id}.prompt`)}>{editing ? lineText : lineText.slice(0, typed)}</span><span className="sg-caret" /></p>
              <p className="sr-only" aria-live="polite">{CHARACTERS[line.who]?.name}: {lineText}</p>

              {phase === 'dialogue' && (
                <button type="button" className="sg-next" data-own-sound onClick={(e) => { e.stopPropagation(); advance(); }}>
                  {!lineDone ? 'Skip' : bubble < bubbles.length - 1 ? 'Next' : 'Show my choices'} <Icon name="chevron-right" size={18} />
                </button>
              )}
              {phase === 'outcome' && lineDone && (
                <div className="sg-why">
                  <p><strong>Why?</strong> <span {...ed(`scenarios.${scenario.id}.explanation`)}>{verdict?.explanation}</span></p>
                  {!isGood && best && <p className="sg-tip"><Icon name="lightbulb" size={16} /> <span>Next time, try: <strong>{best.title}</strong>.</span></p>}
                  <button type="button" className="sg-next is-primary" data-own-sound onClick={nextScenario}>
                    {index < scenarios.length - 1 ? 'Next situation' : 'See my summary'} <Icon name="arrow-right" size={18} />
                  </button>
                </div>
              )}
              {phase === 'outcome' && !lineDone && (
                <button type="button" className="sg-next" data-own-sound onClick={finishTyping}>Skip <Icon name="chevron-right" size={18} /></button>
              )}
              {xpPop && phase === 'outcome' && <span key={xpPop.key} className="sg-xp" aria-hidden="true">+{xpPop.xp} XP</span>}
            </section>
          )}

          {/* While choosing, the situation stays readable as a short caption (one line while a card is lifted). */}
          {(phase === 'deal' || phase === 'choose') && (
            <section className={`sg-recap ${selected ? 'is-compact' : ''}`} aria-label="The situation">
              <CharacterBadge id={sc.speaker} expression={sc.mood} />
              <p {...ed(`scenarios.${scenario.id}.prompt`)}>{scenario.prompt}</p>
              {(sc.speaker !== 'mila' || (villager && villager !== 'mila')) && <span className="sg-recap__other"><CharacterBadge id={sc.speaker === 'mila' ? villager : 'mila'} expression="thinking" /></span>}
            </section>
          )}

          {/* The hand of decision cards */}
          {(phase === 'deal' || phase === 'choose' || phase === 'effect' || phase === 'outcome') && (
            <div className={`sg-hand ${selected ? 'has-selected' : ''}`} role="group" aria-label="Your choices">
              {phase === 'choose' && (
                <p className={`sg-hand__help ${askError ? 'is-error' : ''}`} id="sg-hand-help" role={askError ? 'alert' : undefined}>{askError ? askError : asking ? 'Checking your card…' : selected ? 'Confirm your card, or pick a different one.' : 'Pick a card: tap it, or press 1, 2 or 3.'}</p>
              )}
              {order.map((choice, pos) => {
                const isChosen = chosen?.id === choice.id;
                if ((phase === 'outcome' || phase === 'effect') && !isChosen) return null;
                const faceUp = phase !== 'deal' || dealt > pos;
                const isPicked = selected === choice.id;
                return (
                  <button
                    key={choice.id}
                    ref={(el) => { cardRefs.current[pos] = el; }}
                    type="button"
                    data-own-sound
                    className={`dc ${faceUp ? 'is-up' : ''} ${dealt > pos || phase !== 'deal' ? 'is-dealt' : ''} ${isPicked ? 'is-picked' : ''} ${isChosen ? 'is-chosen' : ''}`}
                    style={{ '--rot': `${(pos - (order.length - 1) / 2) * 6}deg`, '--lift': `${Math.abs(pos - (order.length - 1) / 2) * 10}px` }}
                    onClick={() => choose(choice, pos)}
                    onPointerEnter={() => phase === 'choose' && audio.sfx('hover')}
                    disabled={phase !== 'choose' && !editing}
                    tabIndex={phase === 'choose' ? (focusPos === pos ? 0 : -1) : -1}
                    aria-pressed={isPicked}
                    aria-describedby={phase === 'choose' ? 'sg-hand-help' : undefined}
                    aria-label={`Card ${pos + 1}: ${choice.title}. ${choice.description}`}
                  >
                    <span className="dc__inner">
                      <CardFace choice={choice} palette={palettes[pos]} number={pos + 1} ed={ed} at={`scenarios.${scenario.id}.choices.${choice.id}`} />
                      <CardBack />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* The lifted card, above everything, with Confirm right under it. */}
          {selectedChoice && (
            <div className="sg-pick" role="group" aria-label="Your pick">
              {!confirmedOnce && <p className="sg-pick__tip">Tap Confirm, or tap the card again.</p>}
              <button
                type="button"
                className="dc dc--lifted is-up is-dealt"
                data-own-sound
                onClick={() => dispatch({ type: 'confirm' })}
                aria-label={`Card ${selectedPos + 1}: ${selectedChoice.title}. ${selectedChoice.description}. Tap to confirm.`}
              >
                <span className="dc__inner">
                  <CardFace choice={selectedChoice} palette={palettes[selectedPos]} number={selectedPos + 1} />
                  <CardBack />
                </span>
              </button>
              <div className="sg-pick__actions">
                <button ref={confirmRef} type="button" className="sg-confirm" disabled={asking} data-own-sound onClick={() => dispatch({ type: 'confirm' })}>
                  <Icon name="check" size={20} /> Confirm
                </button>
                <button type="button" className="sg-unpick" data-own-sound onClick={unpick}>Pick a different card</button>
              </div>
            </div>
          )}

          {/* The decision acted out: the banner word, a burst of confetti for a good one, and Skip. */}
          {phase === 'effect' && effect && (
            <>
              {fxStage >= 1 && <p className={`sg-banner ${effect.tone === 'bad' ? 'is-bad' : ''}`} role="status">{effect.banner}</p>}
              {fxStage >= 2 && effect.tone === 'good' && !calm && (
                <div className="sg-effect-top" aria-hidden="true">
                  <div className="sg-confetti">
                    {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i % 6) * 70}ms`, '--r': `${(i % 5) * 60 - 120}deg` }} />)}
                  </div>
                </div>
              )}
              <button type="button" className="sg-skip" data-own-sound onClick={(e) => { e.stopPropagation(); skipEffect(); }}>
                Skip <Icon name="chevron-right" size={16} />
              </button>
            </>
          )}
        </>
      )}

      {phase === 'final' && (
        <section className="sg-final" data-mission-complete aria-labelledby="sg-final-title">
          <div className="sg-confetti" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => <span key={i} style={{ '--x': `${(i * 41) % 100}%`, '--d': `${(i % 8) * 90}ms`, '--r': `${(i % 5) * 60 - 120}deg` }} />)}
          </div>
          <div className="sg-final__card">
            <Character id="mila" expression="happy" className="sg-final__guide" />
            <h2 id="sg-final-title">{goodCount === scenarios.length ? 'Amazing work!' : goodCount > 0 ? 'Good job!' : 'Nice try!'}</h2>
            <p>You made the best choice in <strong>{goodCount} of {scenarios.length}</strong> situations.</p>
            <ol className="sg-summary">
              {results.map(({ scenario: s, choice, good }) => (
                <li key={s.id} className={good ? 'is-good' : 'is-miss'}>
                  <Icon name={good ? 'check-circle' : 'refresh'} size={18} />
                  <span><strong>{choice.title}</strong> · {SCENES[sceneFor(level, s).scene]?.title}</span>
                </li>
              ))}
            </ol>
            <button type="button" className="sg-next is-primary" data-own-sound onClick={finish}><Icon name="trophy" size={18} /> See my results</button>
            <p className="sg-final__note">Your real score is worked out by AgriCore when you see your results.</p>
          </div>
        </section>
      )}
    </div>
  );
}
