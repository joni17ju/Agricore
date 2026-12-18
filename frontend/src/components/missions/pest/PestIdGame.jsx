import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext.jsx';
import Icon from '../../common/Icon.jsx';
import CoachTour from '../ipmfarm/CoachTour.jsx';
import { SpeakerIcon, useMissionSound } from '../sound/MissionSound.jsx';
import { pestAct, pestTimer } from '../../../services/missionService.js';
import { LAB_VERSION, STEP_LABELS, catLabel } from '../../../utils/pestId.js';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { useClinicLayout, useDialog } from '../clinic/clinicLayout.js';
import DefenseField from './DefenseField.jsx';
import GreenField from './GreenField.jsx';
import { FieldCard, KeyPanel } from './LabPanels.jsx';
import { groupOf, keyTitle, slotsOf } from './labText.js';
import LensStage from './LensStage.jsx';
import PestDex, { PhotoCredits } from './PestDex.jsx';
import SpecimenPhoto from './SpecimenPhoto.jsx';
import { ClockPill, StartPanel, TimeUpBanner } from './LabClock.jsx';
import { useLabClock } from './useLabClock.js';
import { timeLimitOf } from '../../../utils/speedBonus.js';
import { DEMO_ID, DEMO_KEY, DEMO_PUBLIC, DEMO_SLOTS, buildPestTour, demoApi, readPestTour, rememberPestTour } from './pestTour.js';
import '../clinic/coachTour.css';
import './pest.css';

const AUTOSAVE_VERSION = 2;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Every action carries the game version: a page from before an update is refused (409 lab_stale) and offers a restart.
const serverApi = (attemptId) => {
  const act = (body) => pestAct(attemptId, { lab: LAB_VERSION, ...body });
  return {
    reveal: async (specimenId, feature) => act({ type: 'reveal', specimenId, feature }),
    key: (specimenId, node, option) => act({ type: 'key', specimenId, node, option }),
    species: (specimenId, pick) => act({ type: 'species', specimenId, pick }),
    defend: (pest, card) => act({ type: 'defend', pest, card }),
  };
};
/** The instructor preview's clock: kept on this device only (nothing is sent). */
const localTimer = (limitSeconds) => {
  let startedAt = null;
  return async ({ start } = {}) => {
    if (start && !startedAt) startedAt = new Date();
    return { startedAt, serverNow: new Date(), limitSeconds };
  };
};
/** Ma'am Mila's first-use bubble in level 1 (shown until a question is unlocked once; remembered per user). */
const MILA_PREFIX = 'agricore.pestMila.v1.';
const readMila = (userId) => {
  try {
    return window.localStorage.getItem(MILA_PREFIX + userId) === 'done';
  } catch {
    return false;
  }
};
const rememberMila = (userId) => {
  try {
    window.localStorage.setItem(MILA_PREFIX + userId, 'done');
  } catch {
    // Storage blocked: the bubble may show again next time.
  }
};

/** An overlay: a centred dialog on wide screens (focus kept inside, Escape closes). */
function Overlay({ label, onClose, children, className = '' }) {
  const ref = useRef(null);
  useDialog(ref, true, onClose);
  return (
    <>
      <div className="pid-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={`pid-overlay ${className}`} role="dialog" aria-modal="true" aria-label={label}>{children}</div>
    </>
  );
}

/** A side section as a sheet on tablets and phones (bottom, or right on a phone held sideways). */
function Sheet({ side, label, onClose, children, className = '', anchor = null }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [offset, setOffset] = useState(0);
  // A side sheet (phone held sideways) starts below the mission top bar, so its title and close button stay visible.
  const [top] = useState(() => (side === 'right' ? Math.max(0, Math.round(document.querySelector('.mission-topbar')?.getBoundingClientRect().bottom ?? 0)) : 0));
  // A card over the specimen (laptop): placed over the stage it belongs to.
  const [over] = useState(() => {
    if (side !== 'over') return null;
    const r = anchor?.current?.getBoundingClientRect();
    if (!r) return null;
    // Only the part of the stage that is on screen counts (the card never leaves the screen).
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, window.innerHeight);
    if (bottom - top < 260) return null;
    const width = Math.min(480, r.width - 24);
    return { left: Math.round(r.left + (r.width - width) / 2), width: Math.round(width), bottom: Math.round(window.innerHeight - bottom + 12), maxHeight: Math.round(bottom - top - 24) };
  });
  useDialog(ref, true, onClose);
  return (
    <>
      <div className="pid-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={`pid-sheet is-${side} ${className}`} role="dialog" aria-modal="true" aria-label={label} style={{ ...(top ? { top } : {}), ...(over ?? {}), ...(offset ? { transform: side === 'right' ? `translateX(${offset}px)` : `translateY(${offset}px)`, transition: 'none' } : {}) }}>
        <div
          className="pid-sheet__handle"
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => drag.current && setOffset(Math.max(0, side === 'right' ? e.clientX - drag.current.x : e.clientY - drag.current.y))}
          onPointerUp={() => { drag.current = null; if (offset > 80) onClose(); setOffset(0); }}
          aria-hidden="true"
        ><span /></div>
        <div className="pid-sheet__head">
          <h3>{label}</h3>
          <button type="button" className="pid-iconbtn" onClick={onClose} aria-label={`Close ${label}`} data-autofocus><Icon name="x" size={18} /></button>
        </div>
        <div className="pid-sheet__body">{children}</div>
      </div>
    </>
  );
}

/** A collapsible section of the side column. */
function Section({ id, title, icon, open, onToggle, badge, children, tour }) {
  return (
    <section className={`pid-section ${open ? 'is-open' : ''}`} data-tour={tour}>
      <h3>
        <button type="button" className="pid-section__head" onClick={onToggle} aria-expanded={open} aria-controls={`pid-sec-${id}`}>
          <Icon name={icon} size={18} /> <span>{title}</span>
          {badge}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} className="pid-section__chev" />
        </button>
      </h3>
      {open && <div id={`pid-sec-${id}`} className="pid-section__body">{children}</div>}
    </section>
  );
}

const emptyLab = () => ({ found: {}, key: { path: [] }, wrong: null, species: {}, why: null, tip: null });

/**
 * Module 3: the Bug Lab. Each specimen is a real photo examined with a hand
 * lens (hotspots on its body parts fill the Field Card), identified with the
 * level's key (each question unlocked by the feature it needs) and, from
 * level 3, named from 3 or 4 cards; from level 4 the identified pests are
 * defended in a still green field by dragging natural enemies and tactics
 * onto them. Every reveal, answer and match is checked and counted by the
 * server; the score comes from the server's record only.
 */
export default function PestIdGame({ mission, onComplete, attempt, resume, autosave, seed, api: givenApi, openTutorial = false }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const calm = useMemo(reducedMotion, []);
  const { layout, compact } = useClinicLayout();
  const realApi = useMemo(() => givenApi ?? serverApi(attempt?.id ?? autosave?.attemptId), [givenApi, attempt?.id, autosave?.attemptId]);
  const demo = useMemo(() => demoApi(), []);
  // An autosave from an older version of the game is not resumed (its server record restarts too).
  const saved = resume?.pest?.lab === LAB_VERSION ? resume.pest : null;
  const hasDefend = (data.steps ?? []).includes('defend');

  const [selected, setSelected] = useState(saved?.selected ?? data.specimens[0]?.id ?? null);
  const [lab, setLab] = useState(saved?.lab_ ?? {});
  const [defense, setDefense] = useState(saved?.defense ?? {});
  const [found, setFound] = useState(saved?.found ?? []);
  // The question layer: opens by itself when a found part unlocks the key question.
  const [ask, setAsk] = useState(false);
  const stageRef = useRef(null);
  const [view, setView] = useState(saved?.view ?? 'lab');
  const [lit, setLit] = useState(null);
  const [stale, setStale] = useState(false);
  const [milaDone, setMilaDone] = useState(() => readMila(userId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [pop, setPop] = useState(null);
  const [sheet, setSheet] = useState(null); // 'card' | 'key' | 'defend' | null
  const [openSec, setOpenSec] = useState({ card: true, key: true, defend: true });
  const [overlay, setOverlay] = useState(null); // 'dex' | 'credits'
  const [toast, setToast] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [tour, setTour] = useState(null);
  // The clock (utils/speedBonus.js): Start after the tutorial; the server keeps the time and decides the bonus.
  const attemptId = attempt?.id ?? autosave?.attemptId;
  const limitSeconds = data.timeLimitSeconds ?? timeLimitOf(data);
  const timer = useMemo(() => (givenApi || !attemptId ? localTimer(limitSeconds) : (body) => pestTimer(attemptId, body)), [givenApi, attemptId, limitSeconds]);
  const markStale = useCallback(() => setStale(true), []);
  const clock = useLabClock({ timer, limitSeconds, active: true, frozen: submitted, sound, onStale: markStale });

  const specimens = useMemo(() => (tour ? [DEMO_PUBLIC, ...data.specimens] : data.specimens), [tour, data.specimens]);
  const specimen = specimens.find((s) => s.id === selected) ?? specimens[0];
  const isDemo = specimen?.id === DEMO_ID;
  const api = isDemo ? demo : realApi;
  const viewData = isDemo ? { ...data, key: DEMO_KEY, slots: DEMO_SLOTS, group: 'mixed', species: false, freeReveals: 99, revealPenalty: 0 } : data;
  const group = groupOf(viewData, specimen);
  const slots = slotsOf(viewData);
  const st = lab[specimen?.id] ?? emptyLab();
  const keyOver = (s) => Boolean(s?.key?.done || s?.key?.shown);
  const idDone = (id) => {
    const s = lab[id];
    return keyOver(s) && (!data.species || Boolean(s?.species?.done || s?.species?.shown));
  };
  const real = data.specimens;
  const allIdentified = real.every((s) => idDone(s.id));
  const defenseOver = !hasDefend || (data.defense?.pests ?? []).every((p) => defense[p.id]?.done || defense[p.id]?.shown);
  const finished = allIdentified && defenseOver;
  const foundCats = Object.values(st.found ?? {}).map((f) => f.cat);
  // The current key question and the part it needs (for the slot it lights and Ma'am Mila).
  const keyAt = st.key?.done || st.key?.shown ? null : (st.key?.at ?? viewData.key.start);
  const needCat = keyAt ? viewData.key.nodes[keyAt]?.needs || null : null;
  const lockedNow = Boolean(needCat) && !foundCats.includes(needCat);
  const doneCount = real.filter((s) => idDone(s.id)).length;

  // While the question layer is open the page does not scroll (and does not jump when it closes).
  useEffect(() => {
    if (!ask) return undefined;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { root.style.overflow = before; };
  }, [ask]);
  // A new specimen, or a key that is finished, closes the layer.
  useEffect(() => { if (!keyAt) setAsk(false); }, [keyAt]);
  useEffect(() => { setAsk(false); }, [specimen?.id]);

  const update = useCallback((id, fn) => setLab((all) => ({ ...all, [id]: fn(all[id] ?? emptyLab()) })), []);

  useEffect(() => {
    sound.setBed({ music: 'calm', ambience: 'birds' });
    return () => sound.setBed(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave (never the practice specimen): a refresh resumes the same attempt.
  useEffect(() => {
    if (!autosave?.key || submitted) return;
    const { [DEMO_ID]: _demo, ...realLab } = lab;
    try {
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION, attemptId: autosave.attemptId, seed: Number.isInteger(seed) ? seed : 1, log: [], week: doneCount, savedAt: Date.now(),
        pest: { lab: LAB_VERSION, selected: selected === DEMO_ID ? null : selected, lab_: realLab, defense, found, view },
      }));
    } catch {
      // Storage blocked: the level continues, it just cannot be resumed.
    }
  }, [autosave, seed, selected, lab, defense, found, view, submitted, doneCount]);

  const call = async (fn) => {
    if (busy) return null;
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      if (err.code === 'lab_stale') setStale(true);
      setError(err.message || 'That did not work. Try again.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const discover = (dex) => {
    if (!dex || isDemo) return;
    setFound((f) => (f.some((x) => x.id === dex.id) ? f : [...f, { ...dex, level }]));
    setPop(null);
    setToast({ name: dex.common, key: Date.now() });
    window.setTimeout(() => sound.jingle(), 350);
  };

  const select = (id) => {
    if (submitted) return;
    setSelected(id);
    setView('lab');
    setError(null);
    sound.flip();
  };

  // Close the question layer and give focus back to the specimen (no page jump).
  const closeAsk = () => {
    setAsk(false);
    window.setTimeout(() => stageRef.current?.querySelector('button, [tabindex]')?.focus({ preventScroll: true }), 0);
  };

  const reveal = (pid) => call(async () => {
    const id = specimen.id;
    const f = await api.reveal(id, pid);
    if (!f) return;
    const had = Object.values((lab[id] ?? emptyLab()).found ?? {}).some((x) => x.cat === f.cat);
    update(id, (s) => ({ ...s, found: { ...s.found, [pid]: { cat: f.cat, title: f.title, text: f.text } } }));
    const unlocks = f.cat === needCat && id === specimen.id;
    // The question opens by itself as soon as a find makes it answerable (no scrolling to it).
    if (id === specimen.id && keyAt && (unlocks || (!tour && !lockedNow))) {
      setSheet(null);
      setAsk(true);
    }
    if (!f.again) {
      setPop({ ...f, unlocks, key: Date.now() });
      // A Field Card slot lights up: a small animation and a chime (the question it was locking opens by itself).
      if (!had && slots.includes(f.cat)) {
        setLit({ cat: f.cat, key: Date.now() });
        sound.chime();
      } else sound.scribble();
    }
    if (unlocks && level === 1 && !isDemo && !milaDone) {
      setMilaDone(true);
      rememberMila(userId);
    }
  });

  const answerKey = (node, option) => call(async () => {
    const id = specimen.id;
    const r = await api.key(id, node, option);
    if (r.correct) {
      update(id, (s) => ({
        ...s,
        wrong: null,
        key: { ...s.key, at: r.next ?? null, path: [...(s.key.path ?? []), { node, option }], done: Boolean(r.result), result: r.result ?? s.key.result, resultLabel: r.resultLabel ?? s.key.resultLabel },
        ...(r.why ? { why: r.why, tip: r.tip } : {}),
      }));
      if (r.result) sound.stamp(); else sound.flip();
      if (r.dex) discover(r.dex);
      // The next question stays open when its part is found already; otherwise back to the specimen.
      const nextNeed = r.next ? viewData.key.nodes[r.next]?.needs || null : null;
      if (!r.next || (nextNeed && !foundCats.includes(nextNeed))) closeAsk();
    } else {
      update(id, (s) => ({
        ...s,
        wrong: r.shown ? null : { whyNot: r.whyNot, triesLeft: r.triesLeft },
        ...(r.shown ? {
          key: { ...s.key, shown: true, at: null, shownPath: r.shown.path, result: r.shown.result, resultLabel: r.shown.resultLabel },
          ...(r.shown.species ? { species: { ...s.species, shown: true, label: r.shown.speciesLabel } } : {}),
          why: r.why, tip: r.tip,
        } : {}),
      }));
      sound.wrong();
      if (r.shown) window.setTimeout(() => sound.stamp(), 250);
      if (r.shown) closeAsk();
    }
  });

  const pickSpecies = (pick) => call(async () => {
    const id = specimen.id;
    const r = await api.species(id, pick);
    if (r.correct) {
      update(id, (s) => ({ ...s, species: { ...s.species, done: true, label: r.speciesLabel, wrong: null }, why: r.why, tip: r.tip }));
      sound.stamp();
      if (r.dex) discover(r.dex);
    } else {
      update(id, (s) => ({
        ...s,
        species: { ...s.species, tried: [...(s.species.tried ?? []), pick], wrong: r.shown ? null : { whyNot: r.whyNot, triesLeft: r.triesLeft }, ...(r.shown ? { shown: true, label: r.shown.speciesLabel } : {}) },
        ...(r.shown ? { why: r.why, tip: r.tip } : {}),
      }));
      sound.wrong();
    }
  });


  const match = async (pest, card) => {
    const r = await call(() => api.defend(pest, card));
    if (!r) return null;
    const label = data.defense.tray.find((c) => c.id === card)?.label;
    setDefense((d) => ({
      ...d,
      [pest]: r.correct
        ? { done: true, by: card, byLabel: label, how: r.how }
        : r.shown ? { shown: true, by: r.shown.by, byLabel: r.shown.label, how: r.shown.how }
          : { ...(d[pest] ?? {}), whyNot: r.whyNot },
    }));
    return r;
  };

  const submit = () => {
    if (!finished || submitted) return;
    setSubmitted(true);
    setSheet(null);
    sound.stamp();
    window.setTimeout(() => sound.jingle(), 350);
    try {
      if (autosave?.key) window.localStorage.removeItem(autosave.key);
    } catch {
      // Nothing to clear.
    }
    window.setTimeout(() => onComplete({ specimens: real.map((s) => s.id) }), calm ? 200 : 800);
  };

  function openSection(name) {
    if (compact) setSheet(name);
    else {
      setOpenSec((o) => ({ ...o, [name]: true }));
      window.setTimeout(() => document.querySelector(`[data-sec="${name}"]`)?.scrollIntoView({ block: 'nearest' }), 30);
    }
  }

  // The feature card pops for a few seconds after each find.
  useEffect(() => {
    if (!pop) return undefined;
    const t = window.setTimeout(() => setPop(null), 4200);
    return () => window.clearTimeout(t);
  }, [pop]);
  useEffect(() => {
    if (!lit) return undefined;
    const t = window.setTimeout(() => setLit(null), 1600);
    return () => window.clearTimeout(t);
  }, [lit]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // ── The tutorial (on the practice locust) ──
  const startTour = useCallback((mode) => {
    const steps = buildPestTour({ level, data, mode });
    if (!steps.length) {
      rememberPestTour(userId, { full: false, level });
      return;
    }
    setOverlay(null);
    setSheet(null);
    setView('lab');
    setSelected(DEMO_ID);
    setTour({ mode, steps, key: Date.now() });
  }, [level, data, userId]);
  const endTour = useCallback(() => {
    if (tour) rememberPestTour(userId, { full: tour.mode === 'full', level });
    setTour(null);
    setLab(({ [DEMO_ID]: _demo, ...rest }) => rest);
    setSelected(data.specimens[0]?.id ?? null);
    setSheet(null);
    setOverlay(null);
  }, [tour, userId, level, data.specimens]);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || submitted) return;
    opened.current = true;
    if (openTutorial) {
      startTour('full');
      return;
    }
    if (resume) return;
    const seen = readPestTour(userId);
    if (!seen.full) startTour('full');
    else if (!seen.levels.includes(level)) startTour('new');
  }, [openTutorial, resume, userId, level, startTour, submitted]);
  const ctl = {
    compact,
    selectDemo: () => { setSelected(DEMO_ID); setView('lab'); },
    closeSheets: () => setSheet(null),
    openSection: (name) => openSection(name),
    demoFound: () => Object.keys(lab[DEMO_ID]?.found ?? {}).length,
    revealDemo: (pid) => { setSelected(DEMO_ID); window.setTimeout(() => reveal(pid), 30); },
    demoKeySteps: () => (lab[DEMO_ID]?.key?.path ?? []).length,
    answerDemo: (node, option) => {
      if (!Object.values(lab[DEMO_ID]?.found ?? {}).some((f) => f.cat === 'covering')) reveal('h1').then(() => window.setTimeout(() => answerKey(node, option), 60));
      else answerKey(node, option);
    },
  };

  // ── The step indicator (for the selected specimen; Defend for the whole level) ──
  const stepState = {
    examine: Object.keys(st.found ?? {}).length >= 2 || keyOver(st) ? 'done' : 'now',
    identify: idDone(specimen?.id) ? 'done' : 'now',
    defend: defenseOver && allIdentified ? 'done' : allIdentified ? 'now' : 'todo',
  };
  let current = (data.steps ?? ['examine', 'identify']).find((s) => stepState[s] !== 'done') ?? null;
  if (view === 'defend') current = 'defend';

  const cardPanel = specimen && (
    <>
      {error && <p className="pid-error" role="alert"><Icon name="alert" size={14} /> {error}</p>}
      <FieldCard data={viewData} specimen={specimen} found={st.found} onChip={reveal} busy={busy || submitted} needCat={needCat} lit={lit} revealedCount={Object.keys(st.found ?? {}).length} />
    </>
  );
  const keyPanel = specimen && (
    <KeyPanel
      key={specimen.id}
      data={viewData}
      specimen={specimen}
      state={st}
      foundCats={foundCats}
      onAnswer={answerKey}
      onBack={() => update(specimen.id, (s) => ({ ...s, wrong: null }))}
      onSpecies={pickSpecies}
      busy={busy || submitted}
    />
  );
  const defendPanel = hasDefend && (
    <div className="pid-defendlist">
      {!allIdentified && <p className="pid-muted"><Icon name="lock" size={14} /> Identify every specimen first ({doneCount} of {real.length} done). Then the field opens.</p>}
      {allIdentified && view !== 'defend' && <button type="button" className="pid-btn is-primary" onClick={() => { setView('defend'); setSheet(null); sound.flip(); }}><Icon name="shield" size={16} /> Defend the field</button>}
      <ul>
        {data.defense.pests.map((p) => {
          const d = defense[p.id] ?? {};
          return <li key={p.id} className={d.done ? 'is-done' : d.shown ? 'is-shown' : ''}><Icon name={d.done ? 'check-circle' : d.shown ? 'eye' : 'target'} size={14} /> <span><b>{p.label}</b>{d.byLabel ? `: ${d.byLabel}` : ''}</span></li>;
        })}
      </ul>
    </div>
  );

  const stepsBar = (
    <ol className="pid-stepper" aria-label="Steps" data-tour="steps">
      {(data.steps ?? ['examine', 'identify']).map((s, i) => (
        <li key={s} className={`is-${stepState[s]} ${current === s ? 'is-current' : ''}`} aria-current={current === s ? 'step' : undefined}>
          <span className="pid-stepper__n" aria-hidden="true">{stepState[s] === 'done' ? <Icon name="check" size={12} /> : i + 1}</span>
          <span className="pid-stepper__label">{STEP_LABELS[s]}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <div className={`pid pid-lab ${calm ? 'is-calm' : ''}`} data-layout={layout} data-view={view} data-mission-complete={submitted ? '' : undefined}>
      <GreenField className="pid-bg" />
      {stale && (
        <div className="pid-stale" role="alert">
          <p><Icon name="alert" size={16} /> <strong>The Bug Lab was updated.</strong> Please start this level again.</p>
          <button type="button" className="pid-btn is-primary" onClick={() => { try { if (autosave?.key) window.localStorage.removeItem(autosave.key); } catch { /* nothing to clear */ } window.location.reload(); }}>Start again</button>
        </div>
      )}
      {clock.loaded && !clock.started && !tour && !submitted && !stale && <StartPanel clock={clock} onTutorial={() => startTour('full')} />}
      {(clock.timeUp === 'live' || clock.timeUp === 'resume') && !submitted && <TimeUpBanner onClose={clock.dismissTimeUp} />}
      <header className="pid-top">
        <div className="pid-top__title">
          <strong>Level {level}</strong>
          <span>{data.topic || data.title}</span>
        </div>
        {stepsBar}
        <div className="pid-top__tools">
          <ClockPill clock={clock} calm={calm} />
          <span className="pid-progress" aria-label={`${doneCount} of ${real.length} specimens identified`}><Icon name="check-circle" size={14} /> {doneCount}/{real.length}</span>
          <button type="button" className="pid-topbtn pid-topbtn--dex" onClick={() => setOverlay('dex')} aria-label={`Pest Dex (${found.length} new this level)`} title="Pest Dex" data-tour="dex">
            <Icon name="book" size={20} />
            {found.length > 0 && <span className="pid-topbtn__n" aria-hidden="true">{found.length}</span>}
          </button>
          <button type="button" className="pid-topbtn" onClick={() => (tour ? null : startTour('full'))} aria-label="Tutorial: how to play" title="Tutorial" data-tour="help"><Icon name="help" size={20} /></button>
          {sound.enabled && (
            <button type="button" className="pid-topbtn pid-topbtn--sound" onClick={() => sound.setMuted(!sound.muted)} aria-pressed={!sound.muted} aria-label={sound.muted ? 'Sound off: turn on' : 'Sound on: turn off'} title="Sound">
              <SpeakerIcon muted={sound.muted} />
            </button>
          )}
        </div>
      </header>

      <section className="pid-stagecol" aria-label={view === 'defend' ? 'Field defence' : 'Specimen stage'}>
        <div className="pid-stagebox" ref={stageRef}>
          {view === 'defend' && hasDefend ? (
            <DefenseField defense={data.defense} state={defense} onMatch={match} busy={busy || submitted} calm={calm} sound={sound} />
          ) : specimen && (
            <LensStage
              key={specimen.id}
              specimen={specimen}
              found={st.found}
              onReveal={reveal}
              busy={busy || submitted}
              sound={sound}
              calm={calm}
            />
          )}
          {view === 'lab' && specimen && keyAt && !lockedNow && !ask && !submitted && !tour && (
            <button type="button" className="pid-btn is-primary pid-askbtn" onClick={() => setAsk(true)}>
              <Icon name="list-ordered" size={18} /> Answer question
            </button>
          )}
          {pop && view === 'lab' && (
            <div key={pop.key} className="pid-pop" role="status">
              <Icon name="sparkles" size={18} />
              <span><b>{pop.title}</b> {pop.text}<small>{pop.free ? ' Added to your Field Card.' : ` Added to your Field Card (−${pop.cost}).`}{pop.unlocks ? ' The question is unlocked!' : ''}</small></span>
            </div>
          )}
          {level === 1 && !tour && !isDemo && !milaDone && !submitted && view === 'lab' && lockedNow && !pop && (
            <div className="pid-mila" role="note" data-mila>
              <CharacterBadge id="mila" expression="happy" />
              <p><strong>Ma&apos;am Mila:</strong> Find the {catLabel(needCat, group).toLowerCase()} and tap its glowing ring. Stuck? Press Show me.</p>
              <button type="button" className="pid-iconbtn" onClick={() => { setMilaDone(true); rememberMila(userId); }} aria-label="Close Ma'am Mila's tip"><Icon name="x" size={16} /></button>
              <span className="pid-mila__arrow" aria-hidden="true" />
            </div>
          )}
        </div>
        <div className="pid-traybar">
          <ol className="pid-specimens" aria-label="Specimens" data-tour="tray">
            {specimens.map((s, i) => {
              const ls = lab[s.id];
              const status = s.id === DEMO_ID ? 'demo' : idDone(s.id) ? (ls?.key?.done && (!data.species || ls?.species?.done) ? 'right' : 'shown') : Object.keys(ls?.found ?? {}).length ? 'working' : 'new';
              return (
                <li key={s.id}>
                  <button type="button" className={`pid-thumb is-${status} ${s.id === specimen?.id && view === 'lab' ? 'is-selected' : ''}`} onClick={() => select(s.id)} aria-pressed={s.id === specimen?.id && view === 'lab'} aria-label={`${s.id === DEMO_ID ? 'Practice specimen' : `Specimen ${i + 1 - (tour ? 1 : 0)}`}: ${{ demo: 'practice', right: 'identified', shown: 'answer shown', working: 'in progress', new: 'not started' }[status]}`} data-own-sound>
                    <SpecimenPhoto specimen={s} thumb alt="" />
                    <span className={`pid-thumb__badge is-${status}`} aria-hidden="true"><Icon name={{ right: 'check', shown: 'eye', working: 'search', new: 'zoom-in', demo: 'star' }[status] ?? 'zoom-in'} size={12} /></span>
                  </button>
                </li>
              );
            })}
            {hasDefend && (
              <li>
                <button type="button" className={`pid-thumb is-field ${view === 'defend' ? 'is-selected' : ''}`} onClick={() => { if (allIdentified) { setView('defend'); sound.flip(); } }} disabled={!allIdentified} aria-pressed={view === 'defend'} aria-label={allIdentified ? 'The field: defend it' : 'The field: identify every specimen first'}>
                  <span className="pid-thumb__field"><Icon name={allIdentified ? 'shield' : 'lock'} size={22} /></span>
                  <small>Field</small>
                </button>
              </li>
            )}
          </ol>
          <button type="button" className="pid-finish" onClick={submit} disabled={!finished || submitted || Boolean(tour)} data-tour="finish">
            <Icon name="check-circle" size={18} /> <span>Finish level</span>
          </button>
        </div>
      </section>

      {!compact && (
        <aside className="pid-side" aria-label="Field Card, key and defence">
          <div data-sec="card"><Section id="card" title="Field Card" icon="clipboard" open={openSec.card} onToggle={() => setOpenSec((o) => ({ ...o, card: !o.card }))} badge={<span className="pid-count">{Object.keys(st.found ?? {}).length}</span>} tour="sec-card">{cardPanel}</Section></div>
          <div data-sec="key"><Section id="key" title={keyTitle(viewData)} icon="list-ordered" open={openSec.key} onToggle={() => setOpenSec((o) => ({ ...o, key: !o.key }))} tour="sec-key">{keyPanel}</Section></div>
          {hasDefend && <div data-sec="defend"><Section id="defend" title="Field defence" icon="shield" open={openSec.defend} onToggle={() => setOpenSec((o) => ({ ...o, defend: !o.defend }))} tour="sec-defend">{defendPanel}</Section></div>}
        </aside>
      )}

      {compact && (
        <nav className="pid-dock" aria-label="Lab panels">
          <button type="button" onClick={() => setSheet('card')} data-tour="dock-card"><Icon name="clipboard" size={20} /><span>Field Card</span>{Object.keys(st.found ?? {}).length > 0 && <b className="pid-dock__n">{Object.keys(st.found).length}</b>}</button>
          <button type="button" onClick={() => setSheet('key')} data-tour="dock-key"><Icon name="list-ordered" size={20} /><span>Key</span></button>
          {hasDefend && <button type="button" onClick={() => setSheet('defend')} data-tour="dock-defend"><Icon name="shield" size={20} /><span>Defend</span></button>}
          <button type="button" onClick={() => setOverlay('dex')}><Icon name="book" size={20} /><span>Pest Dex</span></button>
        </nav>
      )}
      {ask && view === 'lab' && specimen && !(compact && sheet === 'key') && (
        <Sheet
          side={compact ? (layout !== 'landscape' ? 'bottom' : 'right') : 'over'}
          anchor={stageRef}
          className="is-ask"
          label="Answer the question"
          onClose={() => { if (!busy) closeAsk(); }}
        >
          {keyPanel}
        </Sheet>
      )}
      {compact && sheet === 'card' && <Sheet side={layout === 'landscape' ? 'right' : 'bottom'} label="Field Card" onClose={() => setSheet(null)}>{cardPanel}</Sheet>}
      {compact && sheet === 'key' && <Sheet side={layout === 'landscape' ? 'right' : 'bottom'} label={keyTitle(viewData)} onClose={() => setSheet(null)}>{keyPanel}</Sheet>}
      {compact && sheet === 'defend' && <Sheet side={layout === 'landscape' ? 'right' : 'bottom'} label="Field defence" onClose={() => setSheet(null)}>{defendPanel}</Sheet>}

      {overlay === 'dex' && (
        <Overlay label="Pest Dex" onClose={() => setOverlay(null)} className="is-dex">
          <PestDex found={found} onClose={() => setOverlay(null)} />
        </Overlay>
      )}
      {overlay === 'credits' && (
        <Overlay label="Photo credits" onClose={() => setOverlay(null)}>
          <header className="pid-overlay__head">
            <h2>Photo credits</h2>
            <button type="button" className="pid-iconbtn" onClick={() => setOverlay(null)} aria-label="Close the photo credits" data-autofocus><Icon name="x" size={18} /></button>
          </header>
          <PhotoCredits />
        </Overlay>
      )}

      {toast && (
        <p key={toast.key} className="pid-toast" role="status">
          <Icon name="sparkles" size={18} /> <span>New in your Pest Dex: <strong>{toast.name}</strong></span>
        </p>
      )}

      {tour && (
        <CoachTour key={tour.key} steps={tour.steps} ctl={ctl} onClose={endTour} onFullTour={() => { setTour(null); window.setTimeout(() => startTour('full'), 0); }} />
      )}
    </div>
  );
}
