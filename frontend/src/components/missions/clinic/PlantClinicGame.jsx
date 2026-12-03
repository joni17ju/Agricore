import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import Icon from '../../common/Icon.jsx';
import CoachTour from '../ipmfarm/CoachTour.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { clinicHint, clinicToolUse } from '../../../services/missionService.js';
import { Greenhouse, MicroscopeView, PottedPlant, RootsView, UndersideView } from './clinicArt.jsx';
import Book, { ClosedBook, pageDone } from './Book.jsx';
import RequestsBar, { RequestList } from './Notifications.jsx';
import ZoomScope from './ZoomScope.jsx';
import { useClinicLayout, useDialog, useShelfFit } from './clinicLayout.js';
import { PRACTICE_ID, PRACTICE_PLANT, buildClinicTour, practiceTool, readClinicTour, rememberClinicTour, stripPractice } from './clinicTour.js';
import './clinic.css';
import './coachTour.css';

/** The five plant-pathology tools. */
const TOOLS = [
  { id: 'scope', label: 'Closer Inspection', short: 'Zoom', icon: 'zoom-in', sound: 'whir' },
  { id: 'underside', label: 'Underside', short: 'Underside', icon: 'refresh', sound: 'flip' },
  { id: 'stem', label: 'Stem & Roots', short: 'Stem & Roots', icon: 'sprout', sound: 'cut' },
  { id: 'microscope', label: 'Microscope', short: 'Micro­scope', icon: 'microscope', sound: 'whir' },
  { id: 'notes', label: 'Field Notes', short: 'Field Notes', icon: 'clipboard', sound: 'flip' },
];
const AUTOSAVE_VERSION = 2;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The server's answers (a real play) or the instructor preview's local ones. */
const serverApi = (attemptId) => ({
  tool: (plantId, tool) => clinicToolUse(attemptId, plantId, tool),
  hint: () => clinicHint(attemptId),
});

/** A sheet (tablets and phones): slides up from the bottom, or in from the right on a phone held sideways. */
function ClinicSheet({ side, title, label, onClose, children }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [offset, setOffset] = useState(0);
  useDialog(ref, true, onClose);
  // Drag the handle down (or right) to close.
  const down = (e) => {
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    if (!drag.current) return;
    setOffset(Math.max(0, side === 'right' ? e.clientX - drag.current.x : e.clientY - drag.current.y));
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    if (offset > 80) onClose();
    setOffset(0);
  };
  return (
    <>
      <div className="pc-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className={`pc-sheet is-${side}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={offset ? { transform: side === 'right' ? `translateX(${offset}px)` : `translateY(${offset}px)`, transition: 'none' } : undefined}
      >
        <div className="pc-sheet__handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true"><span /></div>
        {title && (
          <header className="pc-sheet__head">
            <strong>{title}</strong>
            <button type="button" className="pc-iconbtn" onClick={onClose} aria-label={`Close ${label.toLowerCase()}`} data-autofocus><Icon name="x" size={18} /></button>
          </header>
        )}
        <div className="pc-sheet__body">{children}</div>
      </div>
    </>
  );
}

/** Where the requests popover goes: over the side column, at most 70% of the window high. */
function placeOver(el) {
  const r = el?.getBoundingClientRect();
  if (!r) return null;
  const top = Math.max(8, r.top);
  return { top, left: r.left, width: r.width, maxHeight: Math.min(window.innerHeight * 0.7, window.innerHeight - top - 12) };
}

/** The client requests popover on desktop: floats over the side column with a backdrop, and scrolls by itself. */
function RequestsPopover({ anchor, onClose, children }) {
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  useDialog(ref, true, onClose);
  // Placed before the first paint (a layout effect), so it never shows in the wrong place.
  useLayoutEffect(() => {
    const place = () => setBox(placeOver(anchor.current));
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);
  return (
    <>
      <div className="pc-backdrop is-light" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className="pc-popover" role="dialog" aria-modal="true" aria-label="Client requests" style={box ?? undefined}>
        <header className="pc-sheet__head">
          <strong>Requests</strong>
          <button type="button" className="pc-iconbtn" onClick={onClose} aria-label="Close the requests" data-autofocus><Icon name="x" size={18} /></button>
        </header>
        <div className="pc-popover__body">{children}</div>
      </div>
    </>
  );
}

/** The top bar's "More" menu (narrower screens): Hint, the tutorial and sound. */
function TopMenu({ open, setOpen, hint, hintDisabled, hintsLeft, penalty, onTutorial, sound }) {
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
  const pick = (fn) => () => {
    setOpen(false);
    fn();
  };
  return (
    <span className="pc-more" ref={ref}>
      <button type="button" className="pc-topbtn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`More: hint (${hintsLeft} left), tutorial and sound`} data-tour="more">
        <Icon name="menu" size={20} />
        <span className="pc-topbtn__n" aria-hidden="true">{hintsLeft}</span>
      </button>
      {open && (
        <span className="pc-more__menu" role="menu">
          <button type="button" role="menuitem" className="pc-more__item" onClick={pick(hint)} disabled={hintDisabled} data-tour="tool-hint">
            <Icon name="lightbulb" size={18} /> Hint <small>({hintsLeft} left, −{penalty} points each)</small>
          </button>
          <button type="button" role="menuitem" className="pc-more__item" onClick={pick(onTutorial)} data-tour="help">
            <Icon name="help" size={18} /> How to play (tutorial)
          </button>
          {sound.enabled && (
            <button type="button" role="menuitemcheckbox" aria-checked={!sound.muted} className="pc-more__item" onClick={() => sound.setMuted(!sound.muted)}>
              <Icon name={sound.muted ? 'x-circle' : 'check-circle'} size={18} /> Sound {sound.muted ? 'off' : 'on'}
            </button>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Module 2: the Plant Clinic. The student picks plants off the greenhouse
 * shelves, examines them with the five tools (each use is answered and
 * counted by the server), circles symptoms with the zoom scope, and keeps a
 * page per plant in the journal book. Client requests arrive as
 * notifications. Submitting sends only the journal; the server scores it.
 *
 * The screen is one fixed grid (see clinicLayout.js for the layouts).
 */
export default function PlantClinicGame({ mission, onComplete, attempt, resume, autosave, seed, api: givenApi, openTutorial = false }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const api = useMemo(() => givenApi ?? serverApi(attempt?.id ?? autosave?.attemptId), [givenApi, attempt?.id, autosave?.attemptId]);
  const calm = useMemo(reducedMotion, []);
  const { layout, compact, menu } = useClinicLayout();
  const saved = resume?.clinic ?? null;

  const [selected, setSelected] = useState(saved?.selected ?? null);
  const [tool, setTool] = useState(null);
  const [clue, setClue] = useState(null);
  const [clues, setClues] = useState(saved?.clues ?? {});
  const [pages, setPages] = useState(saved?.pages ?? {});
  const [order, setOrder] = useState(saved?.order ?? []);
  const [bookPage, setBookPage] = useState('summary');
  const [bookOpen, setBookOpen] = useState(true); // desktop: the book open in the side column
  const [left, setLeft] = useState(saved?.left ?? data.limits ?? {});
  const [hintsLeft, setHintsLeft] = useState(saved?.hintsLeft ?? data.hintsPerLevel ?? 3);
  const [hinted, setHinted] = useState(saved?.hinted ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [anim, setAnim] = useState(0);
  const [flipKey, setFlipKey] = useState(0);
  const [sheet, setSheet] = useState(null); // tablets and phones: 'requests' | 'journal' | null (one at a time)
  const [popover, setPopover] = useState(null); // desktop: { focus } while the requests popover is open
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tour, setTour] = useState(null);
  const sideRef = useRef(null);
  const shelvesRef = useRef(null);

  const plants = useMemo(() => (tour ? [PRACTICE_PLANT, ...data.plants] : data.plants), [tour, data.plants]);
  const plant = plants.find((p) => p.id === selected) ?? null;
  const toolsOn = TOOLS.filter((t) => data.tools.includes(t.id));
  const fit = useShelfFit(shelvesRef, plants.length, layout === 'desktop' || layout === 'tablet');
  const journalShown = compact ? sheet === 'journal' : bookOpen;

  // Moving between layouts: a sheet only exists on small screens, the popover only on desktop.
  useEffect(() => {
    if (compact) setPopover(null);
    else setSheet(null);
  }, [compact]);

  // The greenhouse music and ambience, only while this game is on screen.
  useEffect(() => {
    sound.setBed({ music: 'calm', ambience: 'birds' });
    return () => sound.setBed(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave (never anything from the tutorial): a refresh resumes the same attempt.
  useEffect(() => {
    if (!autosave?.key || submitted) return;
    try {
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION,
        attemptId: autosave.attemptId,
        seed: Number.isInteger(seed) ? seed : 1,
        log: [],
        week: order.filter((id) => id !== PRACTICE_ID).length,
        savedAt: Date.now(),
        clinic: { ...stripPractice({ pages, order, clues }), selected: selected === PRACTICE_ID ? null : selected, left, hintsLeft, hinted },
      }));
    } catch {
      // Storage blocked: the level continues, it just cannot be resumed.
    }
  }, [autosave, seed, pages, order, selected, clues, left, hintsLeft, hinted, submitted]);

  const ensurePage = useCallback((plantId) => {
    setOrder((o) => (o.includes(plantId) ? o : [...o, plantId]));
    setPages((p) => (p[plantId] ? p : { ...p, [plantId]: { clues: [], marks: [] } }));
  }, []);
  const goPage = useCallback((key) => {
    if (!key) return;
    setBookPage(key);
    setFlipKey((k) => k + 1);
    sound.flip();
  }, [sound]);
  const openJournal = () => {
    setPopover(null);
    if (compact) setSheet('journal');
    else setBookOpen(true);
  };
  const closeJournal = () => {
    if (compact) setSheet((s) => (s === 'journal' ? null : s));
    else setBookOpen(false);
  };

  const pick = (id) => {
    if (submitted) return;
    setSelected(id);
    setTool(null);
    setClue(null);
    setError(null);
    if (order.includes(id)) setBookPage(id);
    sound.pickup();
  };

  const runTool = async (t) => {
    if (!plant || busy || submitted || !t) return;
    const key = `${plant.id}:${t.id}`;
    setTool(t.id);
    setError(null);
    setAnim((n) => n + 1);
    sound[t.sound]?.();
    if (clues[key]) {
      setClue({ ...clues[key], tool: t.id, plantId: plant.id });
      setBookPage(plant.id);
      return;
    }
    // The practice plant (tutorial): its clues are worked out here; nothing is counted.
    if (plant.id === PRACTICE_ID) {
      const c = practiceTool(t.id);
      setClues((x) => ({ ...x, [key]: c }));
      setClue({ ...c, tool: t.id, plantId: plant.id });
      ensurePage(plant.id);
      // The book turns to the page of the plant being examined.
      setBookPage(plant.id);
      return;
    }
    if (t.id in left && (left[t.id] ?? 0) <= 0) {
      setClue(null);
      setError(`No ${t.label} uses left in this level. Choose another tool.`);
      return;
    }
    setBusy(true);
    try {
      const r = await api.tool(plant.id, t.id);
      const c = { text: r.text, visual: r.visual, image: r.image ?? null, neutral: r.neutral };
      setClues((x) => ({ ...x, [key]: c }));
      if (r.left) setLeft(r.left);
      setClue({ ...c, tool: t.id, plantId: plant.id });
      ensurePage(plant.id);
      // The book turns to the page of the plant being examined.
      setBookPage(plant.id);
    } catch (err) {
      setError(err.message || 'That did not work. Try again.');
      if (err.code === 'tool_limit') setLeft((l) => ({ ...l, [t.id]: 0 }));
    } finally {
      setBusy(false);
    }
  };
  const runToolRef = useRef(null);
  runToolRef.current = runTool;

  const pinClue = () => {
    if (!clue || !plant) return;
    ensurePage(plant.id);
    setPages((p) => {
      const pg = p[plant.id] ?? { clues: [], marks: [] };
      if ((pg.clues ?? []).some((c) => c.tool === clue.tool)) return p;
      return { ...p, [plant.id]: { ...pg, clues: [...(pg.clues ?? []), { tool: clue.tool, text: clue.text }] } };
    });
    setBookPage(plant.id);
    setFlipKey((k) => k + 1);
    sound.scribble();
  };

  const setMarks = (marks, how) => {
    ensurePage(plant.id);
    setPages((p) => ({ ...p, [plant.id]: { ...(p[plant.id] ?? { clues: [] }), marks } }));
    if (how === 'add') sound.drop();
    else sound.click();
  };

  const changePage = (id, next) => {
    setPages((p) => {
      const out = { ...p, [id]: next };
      // One page per client: choosing a client here takes it off any other page.
      if (next.request) for (const k of Object.keys(out)) if (k !== id && out[k]?.request === next.request) out[k] = { ...out[k], request: undefined };
      return out;
    });
    if (pageDone(next) && !pageDone(pages[id])) sound.stamp();
    else sound.scribble();
  };

  const askHint = async () => {
    if (busy || hintsLeft <= 0 || submitted || tour) return;
    setBusy(true);
    try {
      const r = await api.hint();
      setHinted(r.plantId);
      setHintsLeft(r.hintsLeft);
      sound.alert();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const real = order.filter((id) => id !== PRACTICE_ID);
  const statusOf = (reqId) => {
    const pg = Object.values(pages).find((x) => x?.request === reqId);
    return pg && pageDone(pg) ? 'answered' : pg ? 'diagnosing' : 'open';
  };
  const openRequests = data.requests.filter((q) => statusOf(q.id) !== 'answered').length;
  const requestsDone = openRequests === 0;
  const missing = (() => {
    const open = data.requests.filter((q) => statusOf(q.id) !== 'answered');
    return open.length ? `Still to answer: ${open.map((q) => q.from).join(', ')} (a sick page with a cause and disease, matched to them).` : '';
  })();
  const diagnosed = real.filter((id) => pages[id]?.status).length;
  // The request shown on the compact bar: the one matched to the plant on the table, else the first still open.
  const featured = data.requests.find((q) => selected && pages[selected]?.request === q.id)
    ?? data.requests.find((q) => statusOf(q.id) !== 'answered')
    ?? data.requests[0];

  const diagnose = (q) => {
    const id = Object.keys(pages).find((k) => pages[k]?.request === q.id);
    setPopover(null);
    if (compact) setSheet('journal');
    else setBookOpen(true);
    goPage(id ?? 'summary');
    if (!id) setError(`Find the plant that looks like ${q.from}'s, examine it, then match its page to ${q.from}.`);
  };

  const submit = () => {
    if (!requestsDone || submitted) return;
    const clean = Object.fromEntries(Object.entries(stripPractice({ pages, order, clues }).pages).map(([id, pg]) => [id, {
      status: pg.status ?? null,
      symptoms: pg.status === 'sick' ? pg.symptoms ?? [] : [],
      cause: pg.status === 'sick' ? pg.cause ?? null : null,
      disease: pg.status === 'healthy' ? 'none' : pg.disease ?? null,
      request: pg.status === 'sick' ? pg.request ?? null : null,
      marks: pg.marks ?? [],
    }]));
    setSubmitted(true);
    setSheet(null);
    sound.stamp();
    window.setTimeout(() => sound.jingle(), 350);
    try {
      if (autosave?.key) window.localStorage.removeItem(autosave.key);
    } catch {
      // Nothing to clear.
    }
    window.setTimeout(() => onComplete({ pages: clean }), calm ? 200 : 900);
  };

  // ── The tutorial (Module 5's spotlight component, on a practice plant) ──
  const startTour = useCallback((mode) => {
    const steps = buildClinicTour({ level, data, mode });
    if (!steps.length) {
      rememberClinicTour(userId, { full: false, level });
      return;
    }
    setSelected(null);
    setTool(null);
    setClue(null);
    setError(null);
    setSheet(null);
    setPopover(null);
    setMenuOpen(false);
    setBookOpen(false);
    setTour({ mode, steps, key: Date.now() });
  }, [level, data, userId]);
  const endTour = useCallback(() => {
    if (tour) rememberClinicTour(userId, { full: tour.mode === 'full', level });
    setTour(null);
    const clean = stripPractice({ pages, order, clues });
    setPages(clean.pages);
    setOrder(clean.order);
    setClues(clean.clues);
    setBookPage('summary');
    setSelected((s) => (s === PRACTICE_ID ? null : s));
    setTool(null);
    setClue(null);
    setSheet(null);
    setMenuOpen(false);
    setBookOpen(true);
  }, [tour, userId, level, pages, order, clues]);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || submitted) return;
    opened.current = true;
    if (openTutorial) {
      startTour('full');
      return;
    }
    if (resume) return;
    const seen = readClinicTour(userId);
    if (level === 1 && !seen.full) startTour('full');
    else if (level > 1 && !seen.levels.includes(level)) startTour('new');
  }, [openTutorial, resume, userId, level, startTour, submitted]);
  const ctl = {
    selected,
    tool,
    layout,
    compact,
    phone: compact,
    menu,
    pick: (id) => pick(id),
    useTool: (id) => {
      if (selected !== PRACTICE_ID) pick(PRACTICE_ID);
      window.setTimeout(() => runToolRef.current?.(TOOLS.find((t) => t.id === id)), 30);
    },
    marks: (id) => pages[id]?.marks ?? [],
    addMark: (id, mark) => {
      if (tool !== 'scope') setTool('scope');
      ensurePage(id);
      setPages((p) => ({ ...p, [id]: { ...(p[id] ?? { clues: [] }), marks: [...(p[id]?.marks ?? []), mark] } }));
    },
    clueCount: (id) => (pages[id]?.clues ?? []).length,
    pin: () => pinClue(),
    bookOpen: journalShown,
    openBook: (id) => {
      openJournal();
      if (id) setBookPage(id);
    },
    closeBook: () => closeJournal(),
    status: (id) => pages[id]?.status ?? null,
    setStatus: (id, status) => changePage(id, { ...(pages[id] ?? {}), status }),
    closeRequests: () => {
      setSheet((s) => (s === 'requests' ? null : s));
      setPopover(null);
    },
    openMenu: () => setMenuOpen(true),
    closeMenu: () => setMenuOpen(false),
  };
  const slot = typeof document !== 'undefined' ? document.getElementById('mission-topbar-slot') : null;

  const stateOf = (id) => (pages[id]?.status ? 'diagnosed' : order.includes(id) ? 'examined' : null);
  const marks = plant ? pages[plant.id]?.marks ?? [] : [];
  const inBook = clue && (pages[clue.plantId]?.clues ?? []).some((c) => c.tool === clue.tool);
  const toggleSheet = (name) => setSheet((s) => (s === name ? null : name));
  const bookProps = {
    data, plants, pages, order, page: bookPage, onPage: goPage, onChange: changePage, submitted, onSubmit: submit,
    canSubmit: requestsDone, missing, statusOf, flipKey,
  };
  const rootClass = ['pc', 'pc5', calm && 'is-calm', !compact && !bookOpen && 'is-book-closed'].filter(Boolean).join(' ');

  return (
    <div className={rootClass} data-layout={layout} data-mission-complete={submitted ? '' : undefined}>
      {/* The five tools */}
      <nav className="pc-tools" aria-label="Tools" data-tour="tools">
        {toolsOn.map((t) => {
          const limit = data.limits?.[t.id];
          const n = t.id in (data.limits ?? {}) ? left[t.id] ?? 0 : null;
          return (
            <button key={t.id} type="button" data-tour={`tool-${t.id}`} className={`pc-tool ${tool === t.id ? 'is-on' : ''}`} onClick={() => runTool(t)} disabled={!plant || submitted || busy} aria-pressed={tool === t.id} data-own-sound
              aria-label={`${t.label}${n === null ? ', unlimited' : `, ${n} of ${limit} uses left`}`} title={t.label}>
              <span className="pc-tool__icon"><Icon name={t.icon} size={22} /></span>
              <span className="pc-tool__label">{t.short}</span>
              {n !== null && (
                <span className="pc-dots" aria-hidden="true">{Array.from({ length: limit }, (_, i) => <i key={i} className={i < n ? 'is-left' : ''} />)}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* The shelves over the examination stage */}
      <div className="pc-center">
        <section className="pc-house" aria-label="Greenhouse shelves" data-tour="shelves">
          <Greenhouse />
          <div className="pc-shelves" ref={shelvesRef} style={fit ? { '--cols': fit.cols, '--plant': `${fit.size}px` } : undefined}>
            {plants.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pc-shelfplant ${selected === p.id ? 'is-selected' : ''} ${hinted === p.id ? 'is-hinted' : ''}`}
                onClick={() => pick(p.id)}
                aria-pressed={selected === p.id}
                aria-label={`${p.tag}${stateOf(p.id) ? `, ${stateOf(p.id)}` : ''}${hinted === p.id ? ', hint: worth examining' : ''}`}
                title={p.tag}
                data-own-sound
                data-tour={p.id === PRACTICE_ID ? 'shelf-practice' : undefined}
              >
                <PottedPlant crop={p.crop} look={p.art.look} spots={p.art.spots} />
                <span className="pc-tag">{p.tag}</span>
                {stateOf(p.id) && <span className={`pc-badge is-${stateOf(p.id)}`} aria-hidden="true"><Icon name={stateOf(p.id) === 'diagnosed' ? 'check' : 'search'} size={12} /></span>}
              </button>
            ))}
          </div>
        </section>

        <section className="pc-stage" aria-label="Examination table" aria-live="polite">
          <div className="pc-stage__grid">
            <div className="pc-stage__view">
              {!plant && (
                <div className="pc-stage__empty" data-tour="stage">
                  <CharacterBadge id="mila" expression="happy" />
                  <p><strong>Ma&apos;am Mila:</strong> Welcome to the clinic! Read the requests, then tap a plant on the shelf to put it on the examination table.</p>
                </div>
              )}
              {plant && tool === 'scope' && (
                <div className="pc-table is-scope" key={`${plant.id}-scope-${anim}`} data-tour="stage">
                  <ZoomScope plant={plant} marks={marks} onMarks={setMarks} disabled={submitted} />
                </div>
              )}
              {plant && tool !== 'scope' && (
                <div className={`pc-table ${tool ? `is-${tool}` : ''}`} key={`${plant.id}-${tool}-${anim}`}>
                  <div className="pc-table__round" data-tour="stage">
                    {tool === 'underside' && clue && <UndersideView crop={plant.crop} visual={clue.visual} />}
                    {tool === 'stem' && clue && <RootsView visual={clue.visual} />}
                    {tool === 'microscope' && clue && <MicroscopeView visual={clue.visual} image={clue.image} />}
                    {(!tool || tool === 'notes' || !clue) && (
                      <div className="pc-table__plant">
                        <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} title={plant.tag} />
                        {tool === 'notes' && <span className="pc-fx pc-fx--notes" aria-hidden="true"><Icon name="clipboard" size={34} /></span>}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            {/* The observation note: beside or under the stage, never over the plant */}
            <div className="pc-note" aria-label="Observation note" data-tour="note">
              {plant && <p className="pc-note__head"><strong>{plant.tag}</strong>{clue && !error ? <span> · {TOOLS.find((t) => t.id === clue.tool)?.label}</span> : null}</p>}
              <div className="pc-note__body">
                {error && <p className="pc-note__error" role="alert"><Icon name="alert" size={14} /> {error}</p>}
                {!error && !clue && <p className="pc-muted">{plant ? 'Choose a tool to examine this plant.' : 'Pick a plant first.'}</p>}
                {!error && clue && <p className={`pc-note__text ${clue.neutral ? 'is-neutral' : ''}`}>{clue.text}</p>}
                {!error && clue?.tool === 'scope' && <p className="pc-muted pc-note__tip">Tap the leaf to put a red circle on each symptom. Zoom in: some only show up close.</p>}
              </div>
              {!error && clue && (
                <button type="button" className="pc-pin" onClick={pinClue} disabled={submitted || inBook} data-own-sound>
                  <Icon name={inBook ? 'check' : 'plus'} size={16} /> {inBook ? 'In the journal' : 'Add to journal'}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Desktop: the requests over the journal, in the side column */}
      {!compact && (
        <aside className="pc-side" ref={sideRef}>
          <RequestsBar requests={data.requests} statusOf={statusOf} featured={featured} onSeeAll={(focus) => setPopover({ focus })} />
          {bookOpen
            ? <Book {...bookProps} onClose={() => { setBookOpen(false); sound.flip(); }} />
            : <ClosedBook count={order.length} onOpen={() => { setBookOpen(true); sound.flip(); }} />}
        </aside>
      )}

      {/* Tablets and phones: a dock with the two sheets */}
      {compact && (
        <nav className="pc-dock" aria-label="Requests and journal">
          <button type="button" className={`pc-dockbtn ${sheet === 'requests' ? 'is-on' : ''}`} onClick={() => toggleSheet('requests')} aria-haspopup="dialog" aria-expanded={sheet === 'requests'} data-tour="requests-btn" aria-label={`Client requests: ${openRequests} open`}>
            <span className="pc-dockbtn__icon"><Icon name="bell" size={20} />{openRequests > 0 && <span className="pc-bell__badge" aria-hidden="true">{openRequests}</span>}</span>
            <span className="pc-dockbtn__label">Requests</span>
          </button>
          <button type="button" className={`pc-dockbtn ${sheet === 'journal' ? 'is-on' : ''}`} onClick={() => { toggleSheet('journal'); sound.flip(); }} aria-haspopup="dialog" aria-expanded={sheet === 'journal'} data-tour="book" aria-label={`Journal: ${order.length} plant page${order.length === 1 ? '' : 's'}`}>
            <span className="pc-dockbtn__icon"><Icon name="book" size={20} />{order.length > 0 && <span className="pc-topbtn__n" aria-hidden="true">{order.length}</span>}</span>
            <span className="pc-dockbtn__label">Journal</span>
          </button>
        </nav>
      )}

      {compact && sheet === 'requests' && (
        <ClinicSheet side={layout === 'landscape' ? 'right' : 'bottom'} title="Requests" label="Client requests" onClose={() => setSheet(null)}>
          <RequestList requests={data.requests} statusOf={statusOf} onDiagnose={diagnose} />
        </ClinicSheet>
      )}
      {compact && sheet === 'journal' && (
        <ClinicSheet side={layout === 'landscape' ? 'right' : 'bottom'} label="Journal book" onClose={() => setSheet(null)}>
          <Book {...bookProps} onClose={() => setSheet(null)} />
        </ClinicSheet>
      )}
      {!compact && popover && (
        <RequestsPopover anchor={sideRef} onClose={() => setPopover(null)}>
          <RequestList requests={data.requests} statusOf={statusOf} onDiagnose={diagnose} initial={popover.focus} />
        </RequestsPopover>
      )}

      {tour && (
        <CoachTour
          key={tour.key}
          steps={tour.steps}
          ctl={ctl}
          onClose={endTour}
          onFullTour={() => { setTour(null); window.setTimeout(() => startTour('full'), 0); }}
        />
      )}

      {/* The top bar: progress, then Hint and "?" (or one "More" menu with Hint, tutorial and sound) */}
      {slot && !submitted && createPortal(
        <span className={`pc-topbar ${menu ? 'is-compact' : ''}`}>
          <span className="pc-progress" aria-label={`${diagnosed} of ${data.plants.length} plants diagnosed`}><Icon name="check-circle" size={14} /> {diagnosed}/{data.plants.length}</span>
          {menu ? (
            <TopMenu open={menuOpen} setOpen={setMenuOpen} hint={askHint} hintDisabled={busy || hintsLeft <= 0 || Boolean(tour)} hintsLeft={hintsLeft} penalty={data.hintPenalty} onTutorial={() => (tour ? null : startTour('full'))} sound={sound} />
          ) : (
            <>
              <button type="button" className="pc-topbtn" onClick={askHint} disabled={busy || hintsLeft <= 0 || Boolean(tour)} data-tour="tool-hint" aria-label={`Hint: highlights a plant worth examining (${hintsLeft} left, ${data.hintPenalty} points each)`} title="Hint">
                <Icon name="lightbulb" size={20} />
                <span className="pc-topbtn__n" aria-hidden="true">{hintsLeft}</span>
              </button>
              <button type="button" className="pc-topbtn" onClick={() => (tour ? null : startTour('full'))} aria-label="Tutorial: how to play the Plant Clinic" title="Replay the tutorial" data-tour="help">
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
