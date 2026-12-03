import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import Icon from '../../common/Icon.jsx';
import CoachTour from '../ipmfarm/CoachTour.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import { pestCheck, pestClue, pestHint } from '../../../services/missionService.js';
import { CLUE_ICONS, CLUE_LABELS, PEST_CLUES, STEP_LABELS } from '../../../utils/pestId.js';
import { useClinicLayout, useDialog } from '../clinic/clinicLayout.js';
import { FieldBackdrop } from './pestArt.jsx';
import PestDex, { PhotoCredits } from './PestDex.jsx';
import SpecimenPhoto from './SpecimenPhoto.jsx';
import { DEMO_ID, DEMO_OPTIONS, DEMO_PUBLIC, buildPestTour, demoApi, readPestTour, rememberPestTour } from './pestTour.js';
import '../clinic/coachTour.css';
import './pest.css';

const AUTOSAVE_VERSION = 1;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const serverApi = (attemptId) => ({
  clue: (specimenId, clue) => pestClue(attemptId, specimenId, clue),
  check: (specimenId, answers) => pestCheck(attemptId, specimenId, answers),
  hint: (specimenId) => pestHint(attemptId, specimenId),
});
const stepLabel = (data, step) => (step === 'action' ? data.actionLabel : STEP_LABELS[step]);

/** An overlay: a centred dialog on wide screens, a sheet on small ones (focus kept inside, Escape closes). */
function Overlay({ label, onClose, side = 'center', children, className = '' }) {
  const ref = useRef(null);
  useDialog(ref, true, onClose);
  return (
    <>
      <div className="pid-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={`pid-overlay is-${side} ${className}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </>
  );
}

/** The top bar's "More" menu on narrower screens: Pest Dex, Hint, tutorial, credits, sound. */
function TopMenu({ open, setOpen, items }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => {
      if (ref.current?.contains(e.target) || e.target.closest?.('.ipm-coach')) return;
      setOpen(false);
    };
    const key = (e) => e.key === 'Escape' && !document.querySelector('.ipm-coach') && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open, setOpen]);
  return (
    <span className="pid-more" ref={ref}>
      <button type="button" className="pid-topbtn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="More: Pest Dex, hint, tutorial, photo credits and sound" data-tour="more">
        <Icon name="menu" size={20} />
      </button>
      {open && (
        <span className="pid-more__menu" role="menu">
          {items.filter(Boolean).map((it) => (
            <button key={it.label} type="button" role={it.check ? 'menuitemcheckbox' : 'menuitem'} aria-checked={it.check ? it.checked : undefined} className="pid-more__item" onClick={() => { if (!it.keep) setOpen(false); it.onClick(); }} disabled={it.disabled} data-tour={it.tour}>
              <Icon name={it.icon} size={18} /> {it.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** One specimen card on the board: the photo, the current answer and a status badge. */
function SpecimenCard({ specimen, index, data, answer, state, selected, onSelect, demo }) {
  const slotStep = data.steps.includes('species') ? 'species' : 'order';
  const label = answer?.[slotStep] ? data.options[slotStep]?.find((o) => o.id === answer[slotStep])?.label : null;
  const status = state?.solved ? 'right' : state?.revealed ? 'shown' : state?.tries ? 'wrong' : answer && Object.keys(answer).length ? 'working' : 'new';
  return (
    <li className="pid-card" style={{ '--i': index }}>
      <button
        type="button"
        className={`pid-card__btn is-${status} ${selected ? 'is-selected' : ''}`}
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Specimen ${index + 1}${demo ? ' (practice)' : ''}: ${label ? `${slotStep === 'order' ? 'order' : 'species'} ${label}` : 'not answered yet'}${status === 'right' ? ', correct' : status === 'shown' ? ', answer shown' : ''}`}
        data-tour={demo ? 'card-demo' : undefined}
        data-own-sound
      >
        <SpecimenPhoto specimen={specimen} thumb alt="" />
        <span className="pid-card__slot">
          <small>{slotStep === 'order' ? 'Order:' : 'Species:'}</small>
          <strong>{label ?? '—'}</strong>
        </span>
        <span className={`pid-badge is-${status}`} aria-hidden="true">
          <Icon name={status === 'right' ? 'check' : status === 'shown' ? 'eye' : status === 'wrong' ? 'refresh' : status === 'working' ? 'edit' : 'search'} size={14} />
        </span>
        {demo && <span className="pid-card__demo">Practice</span>}
      </button>
    </li>
  );
}

/**
 * The clue panel for the selected specimen: its photo, the clue buttons
 * (the first ones free), the answer stepper, Check, and after the last check
 * the answers with "Why?" and a tip.
 */
function CluePanel({ data, specimen, index, answer, clues, state, removed, onClue, onAnswer, onCheck, onNext, busy, error, onCredits }) {
  const [justOpened, setJustOpened] = useState(null);
  const done = state?.solved || state?.revealed;
  const steps = data.steps;
  const ready = steps.every((s) => answer?.[s]);
  const triesLeft = Math.max(0, data.triesPerSpecimen - (state?.tries ?? 0));
  return (
    <div className="pid-panel__inner">
      <SpecimenPhoto specimen={specimen} credit onCredits={onCredits} className="pid-panel__photo" alt={`Specimen ${index + 1}`} />
      <section className="pid-clues" aria-label="Clues" data-tour="clues">
        <h3>Clues <small>{data.cluePenalty > 0 ? `The first ${data.freeClues} are free; the others cost ${data.cluePenalty} points each.` : 'All clues are free in this level.'}</small></h3>
        <div className="pid-clues__buttons">
          {PEST_CLUES.filter((k) => specimen.clues.includes(k)).map((k) => {
            const open = clues?.[k];
            const free = specimen.free.includes(k) || data.cluePenalty === 0;
            return (
              <button
                key={k}
                type="button"
                className={`pid-cluebtn ${open ? 'is-open' : ''}`}
                onClick={async () => { if (!open) { await onClue(k); setJustOpened(k); } }}
                disabled={busy && !open}
                aria-pressed={Boolean(open)}
                data-tour={`clue-${k}`}
                data-own-sound
              >
                <Icon name={CLUE_ICONS[k]} size={16} />
                <span>{CLUE_LABELS[k]}</span>
                {!open && <small className={free ? 'is-free' : 'is-paid'}>{free ? 'Free' : `−${data.cluePenalty}`}</small>}
              </button>
            );
          })}
        </div>
        <ul className="pid-clues__list">
          {PEST_CLUES.filter((k) => clues?.[k]).map((k) => (
            <li key={k} className={justOpened === k ? 'is-new' : ''}>
              <span className="pid-clues__icon" aria-hidden="true"><Icon name={CLUE_ICONS[k]} size={16} /></span>
              <span><strong>{CLUE_LABELS[k]}:</strong> {clues[k].text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="pid-steps" aria-label="Your answer" data-tour="stepper">
        <ol>
          {steps.map((step, n) => {
            const result = state?.results?.[step];
            const shown = done ? state.answer?.[step] : null;
            return (
              <li key={step} className={`pid-step ${result === true ? 'is-right' : result === false ? 'is-wrong' : ''}`} data-tour={`step-${step}`}>
                <h4><span className="pid-step__n">{n + 1}</span> {stepLabel(data, step)} {result === true && <Icon name="check" size={14} />}</h4>
                <div className="pid-chips" role="radiogroup" aria-label={stepLabel(data, step)}>
                  {(specimen.choices[step] ?? []).map((id) => {
                    const o = data.options[step].find((x) => x.id === id);
                    if (!o) return null;
                    const gone = removed?.[step]?.includes(id);
                    const on = (done ? shown : answer?.[step]) === id;
                    return (
                      <label key={id} className={`pid-chip ${on ? 'is-on' : ''} ${gone ? 'is-gone' : ''}`}>
                        <input type="radio" name={`${specimen.id}-${step}`} checked={on} disabled={done || gone} onChange={() => onAnswer(step, id)} />
                        <span>{o.label}</span>
                      </label>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ol>
        {error && <p className="pid-error" role="alert"><Icon name="alert" size={14} /> {error}</p>}
        {!done ? (
          <div className="pid-check" data-tour="check">
            <button type="button" className="pid-checkbtn" onClick={onCheck} disabled={!ready || busy} data-own-sound>
              <Icon name="check" size={18} /> Check
            </button>
            <span className="pid-muted">{triesLeft} {triesLeft === 1 ? 'try' : 'tries'} left{state?.tries ? ` · each extra try −${data.tryPenalty}` : ''}</span>
          </div>
        ) : (
          <div className={`pid-done ${state.solved ? 'is-right' : 'is-shown'}`}>
            <span className="pid-stamp" aria-hidden="true">{state.solved ? 'IDENTIFIED' : 'ANSWER SHOWN'}</span>
            {state.why && <p><strong>Why?</strong> {state.why}</p>}
            {state.tip && <p className="pid-tip"><Icon name="lightbulb" size={14} /> {state.tip}</p>}
            {onNext && <button type="button" className="pid-nextbtn" onClick={onNext}>Next specimen <Icon name="arrow-right" size={16} /></button>}
          </div>
        )}
      </section>
    </div>
  );
}

/** A sheet for the clue panel on tablets and phones (bottom, or right on a phone held sideways). */
function PanelSheet({ side, onClose, children }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [offset, setOffset] = useState(0);
  useDialog(ref, true, onClose);
  return (
    <>
      <div className="pid-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={`pid-sheet is-${side}`} role="dialog" aria-modal="true" aria-label="Specimen and clues" style={offset ? { transform: side === 'right' ? `translateX(${offset}px)` : `translateY(${offset}px)`, transition: 'none' } : undefined}>
        <div
          className="pid-sheet__handle"
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => drag.current && setOffset(Math.max(0, side === 'right' ? e.clientX - drag.current.x : e.clientY - drag.current.y))}
          onPointerUp={() => { drag.current = null; if (offset > 80) onClose(); setOffset(0); }}
          aria-hidden="true"
        ><span /></div>
        <div className="pid-sheet__head">
          <button type="button" className="pid-iconbtn" onClick={onClose} aria-label="Close the specimen" data-autofocus><Icon name="x" size={18} /></button>
        </div>
        <div className="pid-sheet__body">{children}</div>
      </div>
    </>
  );
}

/**
 * Module 3: Pest Identification. Real photos of arthropods, natural enemies
 * and vertebrate pests; clues unlocked one by one (by the server); the
 * group, order, species and natural enemy or tactic chosen step by step and
 * checked on the server; every correct identification fills the Pest Dex.
 */
export default function PestIdGame({ mission, onComplete, attempt, resume, autosave, seed, api: givenApi, openTutorial = false }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const calm = useMemo(reducedMotion, []);
  const { layout, compact, menu } = useClinicLayout();
  const realApi = useMemo(() => givenApi ?? serverApi(attempt?.id ?? autosave?.attemptId), [givenApi, attempt?.id, autosave?.attemptId]);
  const demo = useMemo(() => demoApi(), []);
  const saved = resume?.pest ?? null;

  const [selected, setSelected] = useState(saved?.selected ?? data.specimens[0]?.id ?? null);
  const [answers, setAnswers] = useState(saved?.answers ?? {});
  const [clues, setClues] = useState(saved?.clues ?? {});
  const [states, setStates] = useState(saved?.states ?? {});
  const [removed, setRemoved] = useState(saved?.removed ?? {});
  const [hintsLeft, setHintsLeft] = useState(saved?.hintsLeft ?? data.hintsPerLevel ?? 2);
  const [found, setFound] = useState(saved?.found ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [overlay, setOverlay] = useState(null); // 'dex' | 'credits' | null
  const [toast, setToast] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tour, setTour] = useState(null);

  const specimens = useMemo(() => (tour ? [DEMO_PUBLIC, ...data.specimens] : data.specimens), [tour, data.specimens]);
  const specimen = specimens.find((s) => s.id === selected) ?? specimens[0];
  const index = specimens.indexOf(specimen);
  const api = specimen?.id === DEMO_ID ? demo : realApi;
  // The practice specimen brings its own answer lists (it is not part of the level).
  const demoView = useMemo(() => ({ ...data, options: { ...data.options, ...Object.fromEntries(data.steps.map((st) => [st, [...(data.options[st] ?? []), ...(DEMO_OPTIONS[st] ?? [])]])) } }), [data]);
  const real = data.specimens;
  const doneCount = real.filter((s) => states[s.id]?.solved || states[s.id]?.revealed).length;
  const answered = (s) => data.steps.every((st) => (states[s.id]?.solved || states[s.id]?.revealed ? states[s.id]?.answer?.[st] : answers[s.id]?.[st]));
  const ready = real.every(answered);

  // Music and ambience only while the game is on screen.
  useEffect(() => {
    sound.setBed({ music: 'calm', ambience: 'birds' });
    return () => sound.setBed(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave (never the tutorial's practice specimen): a refresh resumes the same attempt.
  useEffect(() => {
    if (!autosave?.key || submitted) return;
    const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== DEMO_ID));
    try {
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION, attemptId: autosave.attemptId, seed: Number.isInteger(seed) ? seed : 1, log: [], week: doneCount, savedAt: Date.now(),
        pest: { selected: selected === DEMO_ID ? null : selected, answers: strip(answers), clues: strip(clues), states: strip(states), removed: strip(removed), hintsLeft, found },
      }));
    } catch {
      // Storage blocked: the level continues, it just cannot be resumed.
    }
  }, [autosave, seed, selected, answers, clues, states, removed, hintsLeft, found, submitted, doneCount]);

  const select = (id) => {
    if (submitted) return;
    setSelected(id);
    setError(null);
    if (compact) setSheetOpen(true);
    sound.flip();
  };

  const unlock = async (clue) => {
    if (busy || !specimen) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.clue(specimen.id, clue);
      setClues((c) => ({ ...c, [specimen.id]: { ...(c[specimen.id] ?? {}), [clue]: { text: r.text, free: r.free, cost: r.cost } } }));
      sound.pickup();
    } catch (err) {
      setError(err.message || 'That clue could not be opened. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const answer = (step, id) => {
    setAnswers((a) => ({ ...a, [specimen.id]: { ...(a[specimen.id] ?? {}), [step]: id } }));
    sound.click();
  };

  const check = async () => {
    if (busy || !specimen) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.check(specimen.id, answers[specimen.id]);
      setStates((s) => ({ ...s, [specimen.id]: { tries: (s[specimen.id]?.tries ?? 0) + 1, results: r.results, solved: r.solved, revealed: r.revealed, answer: r.answer ?? null, why: r.why ?? null, tip: r.tip ?? null } }));
      if (r.solved) {
        sound.correct();
        if (r.dex && specimen.id !== DEMO_ID) {
          setFound((f) => (f.some((x) => x.id === r.dex.id) ? f : [...f, { ...r.dex, level }]));
          setToast({ name: r.dex.common, key: Date.now() });
          window.setTimeout(() => sound.jingle(), 300);
        }
      } else {
        sound.wrong();
        if (r.revealed) sound.stamp();
      }
    } catch (err) {
      setError(err.message || 'That check did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const askHint = async () => {
    if (busy || hintsLeft <= 0 || submitted || !specimen || specimen.id === DEMO_ID) return;
    setBusy(true);
    try {
      const r = await api.hint(specimen.id);
      setRemoved((x) => ({ ...x, [specimen.id]: { ...(x[specimen.id] ?? {}), [r.step]: [...(x[specimen.id]?.[r.step] ?? []), ...r.remove] } }));
      setAnswers((a) => {
        const cur = a[specimen.id]?.[r.step];
        return r.remove.includes(cur) ? { ...a, [specimen.id]: { ...a[specimen.id], [r.step]: undefined } } : a;
      });
      setHintsLeft(r.hintsLeft);
      setError(null);
      sound.alert();
      if (compact) setSheetOpen(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const nextSpecimen = () => {
    const order = specimens.filter((s) => s.id !== DEMO_ID);
    const i = order.findIndex((s) => s.id === specimen.id);
    const next = order.slice(i + 1).concat(order.slice(0, i + 1)).find((s) => !(states[s.id]?.solved || states[s.id]?.revealed));
    if (next) select(next.id);
    else if (compact) setSheetOpen(false);
  };

  const submit = () => {
    if (!ready || submitted) return;
    const final = Object.fromEntries(real.map((s) => {
      const st = states[s.id];
      const a = st?.solved || st?.revealed ? st.answer : answers[s.id];
      return [s.id, Object.fromEntries(data.steps.map((step) => [step, a?.[step] ?? null]))];
    }));
    setSubmitted(true);
    setSheetOpen(false);
    sound.stamp();
    window.setTimeout(() => sound.jingle(), 350);
    try {
      if (autosave?.key) window.localStorage.removeItem(autosave.key);
    } catch {
      // Nothing to clear.
    }
    window.setTimeout(() => onComplete({ specimens: final }), calm ? 200 : 800);
  };

  // ── The tutorial (the Module 5 spotlight component, on a practice specimen) ──
  const startTour = useCallback((mode) => {
    const steps = buildPestTour({ level, data, mode });
    if (!steps.length) {
      rememberPestTour(userId, { full: false, level });
      return;
    }
    setOverlay(null);
    setMenuOpen(false);
    setSheetOpen(false);
    setSelected(DEMO_ID);
    setTour({ mode, steps, key: Date.now() });
  }, [level, data, userId]);
  const endTour = useCallback(() => {
    if (tour) rememberPestTour(userId, { full: tour.mode === 'full', level });
    setTour(null);
    const drop = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== DEMO_ID));
    setAnswers(drop);
    setClues(drop);
    setStates(drop);
    setSelected(data.specimens[0]?.id ?? null);
    setSheetOpen(false);
    setMenuOpen(false);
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
    selected,
    compact,
    menu,
    select: (id) => select(id),
    openPanel: () => compact && setSheetOpen(true),
    closePanel: () => setSheetOpen(false),
    clueOpen: (id, k) => Boolean(clues[id]?.[k]),
    unlockDemo: (k) => { setSelected(DEMO_ID); window.setTimeout(() => unlock(k), 30); },
    answer: (id, step) => answers[id]?.[step] ?? null,
    setDemoAnswer: (step, value) => setAnswers((a) => ({ ...a, [DEMO_ID]: { ...(a[DEMO_ID] ?? {}), [step]: value } })),
    checked: (id) => Boolean(states[id]?.tries),
    checkDemo: () => check(),
    dexOpen: overlay === 'dex',
    openDex: () => setOverlay('dex'),
    closeDex: () => setOverlay(null),
    openMenu: () => setMenuOpen(true),
    closeMenu: () => setMenuOpen(false),
  };

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const slot = typeof document !== 'undefined' ? document.getElementById('mission-topbar-slot') : null;
  const panel = specimen && (
    <CluePanel
      key={specimen.id}
      data={specimen.id === DEMO_ID ? { ...demoView, triesPerSpecimen: 99 } : data}
      specimen={specimen}
      index={index}
      answer={answers[specimen.id]}
      clues={clues[specimen.id]}
      state={states[specimen.id]}
      removed={removed[specimen.id]}
      onClue={unlock}
      onAnswer={answer}
      onCheck={check}
      onNext={specimen.id === DEMO_ID ? null : nextSpecimen}
      busy={busy || submitted}
      error={error}
      onCredits={() => setOverlay('credits')}
    />
  );

  return (
    <div className={`pid ${calm ? 'is-calm' : ''} bg-${data.background ?? 'field'}`} data-layout={layout} data-mission-complete={submitted ? '' : undefined}>
      <section className="pid-board" aria-label="Specimens" data-tour="specimens">
        <FieldBackdrop />
        <header className="pid-board__head">
          <h2>{data.topic || 'Identify each specimen'}</h2>
          <p className="pid-muted">Tap a specimen, unlock clues, then answer {data.steps.length} steps and press Check.</p>
        </header>
        <ol className="pid-cards">
          {specimens.map((s, i) => (
            <SpecimenCard key={s.id} specimen={s} index={i} data={s.id === DEMO_ID ? demoView : data} answer={states[s.id]?.answer ?? answers[s.id]} state={states[s.id]} selected={s.id === specimen?.id} onSelect={() => select(s.id)} demo={s.id === DEMO_ID} />
          ))}
        </ol>
        <footer className="pid-board__foot" data-tour="finish">
          <span className="pid-muted">{doneCount} of {real.length} checked to the end · every specimen needs all {data.steps.length} answers</span>
          <button type="button" className="pid-finish" onClick={submit} disabled={!ready || submitted || Boolean(tour)}>
            <Icon name="check-circle" size={18} /> Finish level
          </button>
        </footer>
      </section>

      {!compact && <aside className="pid-panel" aria-label="Specimen and clues" data-tour="panel">{panel}</aside>}
      {compact && sheetOpen && specimen && <PanelSheet side={layout === 'landscape' ? 'right' : 'bottom'} onClose={() => setSheetOpen(false)}>{panel}</PanelSheet>}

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
          <Icon name="sparkles" size={18} /> New in your Pest Dex: <strong>{toast.name}</strong>
        </p>
      )}

      {tour && (
        <CoachTour key={tour.key} steps={tour.steps} ctl={ctl} onClose={endTour} onFullTour={() => { setTour(null); window.setTimeout(() => startTour('full'), 0); }} />
      )}

      {slot && !submitted && createPortal(
        <span className={`pid-topbar ${menu ? 'is-compact' : ''}`}>
          <span className="pid-progress" aria-label={`${doneCount} of ${real.length} specimens checked`}><Icon name="check-circle" size={14} /> {doneCount}/{real.length}</span>
          <button type="button" className="pid-topbtn pid-topbtn--dex" onClick={() => setOverlay('dex')} aria-label={`Pest Dex (${found.length} new this level)`} title="Pest Dex" data-tour="dex">
            <Icon name="book" size={20} />
            {found.length > 0 && <span className="pid-topbtn__n" aria-hidden="true">{found.length}</span>}
          </button>
          {menu ? (
            <TopMenu
              open={menuOpen}
              setOpen={setMenuOpen}
              items={[
                { label: `Hint (${hintsLeft} left, −${data.hintPenalty} points)`, icon: 'lightbulb', onClick: askHint, disabled: busy || hintsLeft <= 0 || Boolean(tour) || specimen?.id === DEMO_ID, tour: 'hint' },
                { label: 'How to play (tutorial)', icon: 'help', onClick: () => (tour ? null : startTour('full')), tour: 'help' },
                { label: 'Photo credits', icon: 'image', onClick: () => setOverlay('credits') },
                sound.enabled ? { label: `Sound ${sound.muted ? 'off' : 'on'}`, icon: sound.muted ? 'x-circle' : 'check-circle', onClick: () => sound.setMuted(!sound.muted), check: true, checked: !sound.muted, keep: true } : null,
              ]}
            />
          ) : (
            <>
              <button type="button" className="pid-topbtn" onClick={askHint} disabled={busy || hintsLeft <= 0 || Boolean(tour) || specimen?.id === DEMO_ID} aria-label={`Hint: removes two wrong choices for the selected specimen (${hintsLeft} left, ${data.hintPenalty} points each)`} title="Hint" data-tour="hint">
                <Icon name="lightbulb" size={20} />
                <span className="pid-topbtn__n" aria-hidden="true">{hintsLeft}</span>
              </button>
              <button type="button" className="pid-topbtn" onClick={() => (tour ? null : startTour('full'))} aria-label="Tutorial: how to play" title="Replay the tutorial" data-tour="help">
                <Icon name="help" size={20} />
              </button>
            </>
          )}
        </span>,
        slot,
      )}
    </div>
  );
}
