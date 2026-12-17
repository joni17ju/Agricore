import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import Icon from '../../common/Icon.jsx';
import CoachTour from '../ipmfarm/CoachTour.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { clinicHint, clinicMarkCheck, clinicPageSubmit, clinicState, clinicToolUse, getClinicResult } from '../../../services/missionService.js';
import ClinicResultPanel from './ClinicResultPanel.jsx';
import { NO_REQUEST, clinicProgress, legacyUnmatched, pageMissing } from '../../../utils/plantClinic.js';
import { Greenhouse, MicroscopeView, PottedPlant, RootsView, ViewPhoto } from './clinicArt.jsx';
import Book, { ClosedBook } from './Book.jsx';
import RequestsBar, { Bell, RequestList, byStatus } from './Notifications.jsx';
import ZoomScope from './ZoomScope.jsx';
import { useClinicLayout, useDialog, useShelfFit } from './clinicLayout.js';
import { PRACTICE_ID, PRACTICE_PLANT, PRACTICE_REQUEST, buildClinicTour, practiceAnswers, practiceTool, readClinicTour, rememberClinicTour, stripPractice } from './clinicTour.js';
import './clinic.css';
import './coachTour.css';

/** The five plant-pathology tools. */
const TOOLS = [
  { id: 'scope', label: 'Closer Inspection', short: 'Zoom', icon: 'zoom-in', sound: 'whir' },
  { id: 'stem', label: 'Stem & Roots', short: 'Stem & Roots', icon: 'sprout', sound: 'cut' },
  { id: 'microscope', label: 'Microscope', short: 'Micro­scope', icon: 'microscope', sound: 'whir' },
  { id: 'notes', label: 'Field Notes', short: 'Field Notes', icon: 'clipboard', sound: 'flip' },
];
const AUTOSAVE_VERSION = 2;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The server's answers (a real play) or the instructor preview's local ones. */
const serverApi = (attemptId, missionId, studentId) => ({
  result: () => getClinicResult({ studentId, missionId, attemptId }),
  tool: (plantId, tool) => clinicToolUse(attemptId, plantId, tool),
  hint: () => clinicHint(attemptId),
  spotHint: (plantId) => clinicHint(attemptId, plantId),
  mark: (plantId, mark) => clinicMarkCheck(attemptId, plantId, mark),
  page: (plantId, page) => clinicPageSubmit(attemptId, plantId, page),
  state: () => clinicState(attemptId),
});

/** What a page sends when it is submitted (and what the level's end sends): only the answers of its status, and the tools whose clue it pinned. */
const pagePayload = (pg) => ({
  status: pg.status,
  symptoms: pg.status === 'sick' ? pg.symptoms ?? [] : [],
  cause: pg.status === 'sick' ? pg.cause ?? null : null,
  disease: pg.status === 'healthy' ? 'none' : pg.disease ?? null,
  request: pg.request ?? NO_REQUEST,
  marks: pg.marks ?? [],
  pinned: [...new Set((pg.clues ?? []).map((c) => c.tool))],
});

/** A small confirmation (above everything, the tutorial too): "Review" goes back, the other button confirms. */
function ConfirmDialog({ title, text, confirmLabel, cancelLabel = 'Review', onCancel, onConfirm, busy }) {
  const ref = useRef(null);
  useDialog(ref, true, onCancel);
  return (
    <>
      <div className="pc-backdrop is-confirm" onClick={onCancel} aria-hidden="true" />
      <div ref={ref} className="pc-confirm" role="alertdialog" aria-modal="true" aria-labelledby="pc-confirm-title" aria-describedby="pc-confirm-text">
        <h3 id="pc-confirm-title">{title}</h3>
        <p id="pc-confirm-text">{text}</p>
        <div className="pc-confirm__row">
          <button type="button" className="pc-confirm__btn is-secondary" onClick={onCancel} data-autofocus>{cancelLabel}</button>
          <button type="button" className="pc-confirm__btn" onClick={onConfirm} disabled={busy} data-confirm>{busy ? 'Sending…' : confirmLabel}</button>
        </div>
      </div>
    </>
  );
}

/**
 * Who took the leaf photos. Each photo's full credit (author, licence, file
 * page) is shown with the results, because the file titles name the disease.
 */
function CreditsDialog({ onClose }) {
  const ref = useRef(null);
  useDialog(ref, true, onClose);
  return (
    <>
      <div className="pc-backdrop is-confirm" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className="pc-confirm" role="dialog" aria-modal="true" aria-labelledby="pc-credits-title" data-photo-credits>
        <h3 id="pc-credits-title">Photo credits</h3>
        <p>The leaf photos are real photos shared by people on Wikimedia Commons and iNaturalist under free licences (public domain, CC0, CC BY and CC BY-SA). Thank you to every photographer.</p>
        <p>The name of each photographer and the licence of each photo show with your results, after you finish the level. We show them then because a photo's title can give away the answer.</p>
        <div className="pc-confirm__row">
          <button type="button" className="pc-confirm__btn" onClick={onClose} data-autofocus>Close</button>
        </div>
      </div>
    </>
  );
}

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
function TopMenu({ onCredits, open, setOpen, hint, hintDisabled, hintsLeft, penalty, onTutorial, sound }) {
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
          <button type="button" role="menuitem" className="pc-more__item" onClick={pick(onCredits)}>
            <Icon name="camera" size={18} /> Photo credits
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
export default function PlantClinicGame({ mission, onComplete, attempt, resume, autosave, seed, api: givenApi, openTutorial = false, onRetry = null, isRetrying = false, bestScore = 0 }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const api = useMemo(() => givenApi ?? serverApi(attempt?.id ?? autosave?.attemptId, mission._id, user?._id), [givenApi, attempt?.id, autosave?.attemptId, mission._id, user?._id]);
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
  // The inspector's friendly line ("Great eye!") and the hint's pulse ring on the leaf.
  const [feedback, setFeedback] = useState(null);
  const [spotPulse, setSpotPulse] = useState(null);
  const scopeRef = useRef(null);
  const markSeq = useRef(0);
  const [error, setError] = useState(null);
  const [anim, setAnim] = useState(0);
  const [flipKey, setFlipKey] = useState(0);
  const [sheet, setSheet] = useState(null); // tablets and phones: 'requests' | 'journal' | null (one at a time)
  const [popover, setPopover] = useState(null); // desktop: { focus } while the requests popover is open
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tour, setTour] = useState(null);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // { kind: 'page', plantId } | { kind: 'finish' }
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [results, setResults] = useState(null); // after the level: the server's result (score, breakdown, levelEnd…)
  const [cheer, setCheer] = useState(false); // the "All clients helped!" celebration
  const [cheerTimeUp, setCheerTimeUp] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [completeError, setCompleteError] = useState(null);
  const completedRun = Boolean(saved?.completed);
  const [toast, setToast] = useState(null);
  const [pulse, setPulse] = useState(0);
  const sideRef = useRef(null);
  const shelvesRef = useRef(null);

  // A plant's leaf photo arrives with its hand lens clue (never before): it is kept with the plant.
  const plants = useMemo(() => {
    const list = tour ? [PRACTICE_PLANT, ...data.plants] : data.plants;
    return list.map((p) => (clues[`${p.id}:scope`]?.photo ? { ...p, leafShot: clues[`${p.id}:scope`].photo } : p));
  }, [tour, data.plants, clues]);
  const plant = plants.find((p) => p.id === selected) ?? null;
  // Preload only the next plant's full size photo; the others load when they are opened.
  const nextPhoto = plants[plants.findIndex((p) => p.id === selected) + 1]?.plantPhoto?.src;
  useEffect(() => {
    if (!nextPhoto) return;
    const img = new Image();
    img.src = nextPhoto;
  }, [nextPhoto]);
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
      const c = { text: r.text, visual: r.visual, image: r.image ?? null, photo: r.photo ?? null, neutral: r.neutral };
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
  const lockPageRef = useRef(null);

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

  const sayLeaf = (text, tone, at = null) => setFeedback({ text, tone, key: Date.now(), x: at?.x, y: at?.y });
  const setMarks = (marks, how, mark) => {
    ensurePage(plant.id);
    setPages((p) => ({ ...p, [plant.id]: { ...(p[plant.id] ?? { clues: [] }), marks } }));
    if (how !== 'add') {
      sound.click();
      return;
    }
    sound.drop();
    // Friendly feedback on the new circle (it does not change the score). Not for the practice plant.
    if (!mark || !api.mark || plant.id === PRACTICE_ID) return;
    const seq = ++markSeq.current;
    const id = plant.id;
    api.mark(id, mark).then((r) => {
      if (seq !== markSeq.current) return;
      if (r.result === 'found') {
        sayLeaf('Great eye! That is a sick spot.', 'good', mark);
        sound.chime();
        scopeRef.current?.zoomTo(mark.x, mark.y, Math.max(mark.zoom, 1.5));
      } else if (r.result === 'closer') {
        sayLeaf('Something is there. Zoom in closer and circle it again.', 'near');
        sound.tick();
        scopeRef.current?.zoomTo(mark.x, mark.y, Math.max(mark.zoom, 2.5));
      } else {
        sayLeaf('Almost, look again. Tap the circle to take it away.', 'miss');
        sound.tick();
      }
    }).catch(() => {});
  };

  /** The hint in Closer Inspection: one of the level's hints, it shows where to look on this leaf. */
  const askSpotHint = async () => {
    if (!plant || busy || hintsLeft <= 0 || submitted || tour || !api.spotHint || plant.id === PRACTICE_ID) return;
    setBusy(true);
    try {
      const r = await api.spotHint(plant.id);
      setHintsLeft(r.hintsLeft);
      sound.alert();
      sayLeaf(r.text, 'hint');
      if (r.spot) {
        setSpotPulse({ ...r.spot, key: Date.now() });
        scopeRef.current?.zoomTo(r.spot.x, r.spot.y, r.spot.zoom > 1 ? 2.5 : 1.5);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!spotPulse) return undefined;
    const t = window.setTimeout(() => setSpotPulse(null), 3000);
    return () => window.clearTimeout(t);
  }, [spotPulse]);
  useEffect(() => {
    if (!feedback) return undefined;
    const t = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(t);
  }, [feedback]);
  useEffect(() => {
    setFeedback(null);
    setSpotPulse(null);
  }, [selected, tool]);

  const changePage = (id, next) => {
    if (submitted) return;
    // A locked page changes only when it is an older Healthy page getting its client match.
    if (pages[id]?.locked) {
      if (!pages[id]?.amendable) return;
      setPages((p) => ({ ...p, [id]: { ...p[id], request: next.request } }));
      sound.scribble();
      return;
    }
    setPages((p) => {
      if (p[id]?.locked) return p;
      const out = { ...p, [id]: next };
      // One page per client: choosing a client here takes it off any other draft (never off a submitted page).
      if (next.request && next.request !== NO_REQUEST) for (const k of Object.keys(out)) if (k !== id && !out[k]?.locked && out[k]?.request === next.request) out[k] = { ...out[k], request: undefined };
      return out;
    });
    sound.scribble();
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

  // The client requests (with the practice client while the tutorial runs).
  const requests = useMemo(() => (tour ? [PRACTICE_REQUEST, ...data.requests] : data.requests), [tour, data.requests]);
  /** The plant whose SUBMITTED page answers a request (a request is "answered" only then). */
  /*
   * The one rule (utils/plantClinic.js clinicProgress, used by the server too):
   * a request is answered when one SUBMITTED page is matched to it, whatever
   * that page says. Counter, bell, strike-through and completion all read it.
   */
  const lockedPages = Object.fromEntries(Object.entries(pages).filter(([, pg]) => pg?.locked));
  const progress = clinicProgress({ requests }, lockedPages);
  const realProgress = clinicProgress(data, lockedPages);
  const lockedRequest = (reqId) => progress.answered[reqId] ?? null;
  const statusOf = (reqId) => (lockedRequest(reqId) ? 'answered' : Object.values(pages).some((x) => x?.request === reqId) ? 'diagnosing' : 'open');
  const openRequests = progress.total - progress.count;
  const answeredCount = realProgress.count;
  const requestsDone = realProgress.done;
  // The request shown on the compact bar: the one matched to the plant on the table, else the first still open.
  const featured = requests.find((q) => selected && pages[selected]?.request === q.id)
    ?? byStatus(requests, statusOf)[0];

  const diagnose = (q) => {
    const id = lockedRequest(q.id) ?? Object.keys(pages).find((k) => pages[k]?.request === q.id);
    setPopover(null);
    if (compact) setSheet('journal');
    else setBookOpen(true);
    goPage(id ?? 'summary');
    if (!id) setError(`Find the plant that looks like ${q.from}'s, examine it, then match its page to ${q.from}.`);
  };

  const say = (text, tone = 'ok') => {
    setToast({ text, tone, key: Date.now() });
  };
  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 5000 : 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  /** Locks a page in the browser once it is recorded: the stamp, the check on its bookmark, the request crossed out. */
  const lockPage = (id) => {
    const pg = pages[id] ?? {};
    setPages((p) => ({ ...p, [id]: { ...(p[id] ?? {}), locked: true } }));
    sound.stamp();
    const q = requests.find((x) => x.id === pg.request);
    const name = q?.from ?? plants.find((p) => p.id === id)?.tag ?? 'this plant';
    say(`Diagnosis submitted for ${name}${q ? `: ${q.from}'s request is answered.` : '.'}`);
    if (q) setPulse((n) => n + 1);
  };

  /** "Submit diagnosis" on a page: a confirmation first (the page cannot be changed afterwards). */
  const askSubmit = (id) => {
    if (submitted || pages[id]?.locked || pageMissing(pages[id]).length) return;
    setConfirm({ kind: 'page', plantId: id });
  };
  const submitPage = async (id) => {
    const pg = pages[id];
    if (!pg || pg.locked || pageMissing(pg).length) return;
    // The tutorial's practice page: a demo, worked out here, never sent.
    if (id === PRACTICE_ID) {
      lockPage(id);
      return;
    }
    setSending(true);
    try {
      await api.page(id, pagePayload(pg));
      lockPage(id);
    } catch (err) {
      say(err.message || 'The diagnosis could not be sent. Try again.', 'error');
      // Locked elsewhere (another tab): take the server's version.
      if (err.code === 'page_locked' || err.code === 'request_taken') syncFromServer();
    } finally {
      setSending(false);
    }
  };

  /** An older Healthy page: send its client match (the server accepts only that change). */
  const amendPage = async (id) => {
    const pg = pages[id];
    if (!pg?.amendable || !pg.request || pg.request === NO_REQUEST) return;
    setSending(true);
    try {
      await api.page(id, pagePayload(pg));
      setPages((p) => ({ ...p, [id]: { ...p[id], amendable: false } }));
      const q = requests.find((x) => x.id === pg.request);
      sound.stamp();
      say(`Diagnosis submitted for ${q?.from ?? 'the client'}: ${q?.from ?? 'their'}'s request is answered.`);
      setPulse((n) => n + 1);
    } catch (err) {
      say(err.message || 'The client match could not be saved. Try again.', 'error');
    } finally {
      setSending(false);
    }
  };

  /** Remembers in this browser that the run is completed, so a refresh reopens the result panel instead of the game. */
  const rememberCompleted = (res) => {
    if (!autosave?.key) return;
    try {
      const clean = stripPractice({ pages, order, clues });
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION,
        attemptId: autosave.attemptId,
        seed: Number.isInteger(seed) ? seed : 1,
        log: [],
        week: clean.order.length,
        savedAt: Date.now(),
        clinic: { ...clean, selected: null, left, hintsLeft, hinted, completed: { attemptId: autosave.attemptId, score: res?.score ?? null } },
      }));
    } catch {
      // Storage blocked: the panel cannot be reopened after a refresh, nothing else changes.
    }
  };

  /**
   * Completing the level: the server scores the submitted pages (idempotent:
   * a retry returns the same result, never a second attempt) and returns every
   * page's result, which opens the result panel.
   */
  const finishLevel = async () => {
    if (!requestsDone || submitted || finishing || tour) return;
    setFinishing(true);
    setCompleteError(null);
    const locked = Object.fromEntries(Object.entries(stripPractice({ pages, order, clues }).pages).filter(([, pg]) => pg?.locked).map(([id, pg]) => [id, pagePayload(pg)]));
    try {
      const res = await onComplete({ pages: locked }, undefined, { stay: true });
      if (!res) {
        // The instructor preview shows its own result; an ended attempt is shown by the page.
        setCheer(false);
        return;
      }
      setSubmitted(true);
      setSelected(null);
      setTool(null);
      setClue(null);
      setPopover(null);
      setSheet(null);
      setResults(res);
      rememberCompleted(res);
      setBookPage('summary');
      setFlipKey((k) => k + 1);
    } catch {
      // Shown once the celebration is over (the submitted pages stay locked on the server).
      setCompleteError('We could not load your results. Try again.');
    } finally {
      setFinishing(false);
    }
  };
  const askFinish = () => finishLevel();

  // The last client crossed out: a short celebration, and the level completes by itself.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!requestsDone || submitted || tour || completedRun || autoStarted.current) return;
    autoStarted.current = true;
    setCheer(true);
    setCheerTimeUp(false);
    sound.jingle();
    window.setTimeout(() => setCheerTimeUp(true), 1500);
    finishLevel();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestsDone, submitted, tour, completedRun]);
  // The panel opens once the result is in and the celebration is over (or skipped).
  const panelShown = useRef(false);
  useEffect(() => {
    if (!results || panelShown.current) return;
    if (cheer && !cheerTimeUp) return;
    panelShown.current = true;
    setCheer(false);
    setToast(null);
    setPanelOpen(true);
  }, [results, cheer, cheerTimeUp]);
  // A failed completion: the celebration ends, then the Retry message shows.
  useEffect(() => {
    if (completeError && cheer && cheerTimeUp) setCheer(false);
  }, [completeError, cheer, cheerTimeUp]);
  // Skip the celebration with a tap or any key.
  useEffect(() => {
    if (!cheer) return undefined;
    const skip = () => setCheerTimeUp(true);
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [cheer]);

  // A refresh after completion: the level is not playable again; the result panel opens from the server's result.
  const loadedCompleted = useRef(false);
  const loadCompleted = useCallback(() => {
    if (!api.result) return;
    setCompleteError(null);
    api.result().then((res) => {
      setResults(res);
    }).catch(() => setCompleteError('We could not load your results. Try again.'));
  }, [api]);
  useEffect(() => {
    if (!completedRun || loadedCompleted.current) return;
    loadedCompleted.current = true;
    setSubmitted(true);
    loadCompleted();
  }, [completedRun, loadCompleted]);

  /** Closes the panel; focus goes back to the top bar's Results button. */
  const closePanel = () => {
    setPanelOpen(false);
    window.setTimeout(() => document.querySelector('[data-results-btn]')?.focus({ preventScroll: true }), 30);
  };
  const reviewJournal = () => {
    setPanelOpen(false);
    setBookPage('summary');
    setFlipKey((k) => k + 1);
    if (compact) setSheet('journal');
    else setBookOpen(true);
    sound.flip();
  };

  /** Resume (on any browser): the server's locked pages and tool counts win over the saved copy. */
  const syncFromServer = useCallback(() => {
    if (!api.state) return;
    api.state().then((st) => {
      const locked = st?.pages ?? {};
      setPages((p) => {
        const out = { ...p };
        for (const [id, pg] of Object.entries(locked)) {
          out[id] = {
            ...(p[id] ?? { clues: [], marks: [] }),
            status: pg.status,
            symptoms: pg.symptoms ?? [],
            cause: pg.cause ?? undefined,
            disease: pg.disease ?? undefined,
            request: pg.request ?? NO_REQUEST,
            marks: pg.marks ?? p[id]?.marks ?? [],
            locked: true,
            // Submitted before Healthy pages could answer a client: its client may still be chosen once.
            amendable: legacyUnmatched(pg),
          };
        }
        return out;
      });
      setOrder((o) => [...o, ...Object.keys(locked).filter((id) => !o.includes(id))]);
      if (st?.left) setLeft(st.left);
      if (typeof st?.hintsLeft === 'number') setHintsLeft(st.hintsLeft);
    }).catch(() => {
      // Offline: the saved copy stands; the server still refuses changes to locked pages.
    });
  }, [api]);
  const synced = useRef(false);
  useEffect(() => {
    if (synced.current || !resume || completedRun) return;
    synced.current = true;
    syncFromServer();
  }, [resume, syncFromServer, completedRun]);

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
    ready: (id) => Boolean(pages[id]) && pageMissing(pages[id]).length === 0,
    locked: (id) => Boolean(pages[id]?.locked),
    fillPractice: () => changePage(PRACTICE_ID, { ...(pages[PRACTICE_ID] ?? { clues: [], marks: [] }), ...practiceAnswers(data) }),
    submitPractice: () => {
      if (!pages[PRACTICE_ID]) return;
      setConfirm(null);
      if (pageMissing(pages[PRACTICE_ID]).length) changePage(PRACTICE_ID, { ...pages[PRACTICE_ID], ...practiceAnswers(data) });
      window.setTimeout(() => lockPageRef.current?.(PRACTICE_ID), 30);
    },
    closeRequests: () => {
      setSheet((s) => (s === 'requests' ? null : s));
      setPopover(null);
    },
    openMenu: () => setMenuOpen(true),
    closeMenu: () => setMenuOpen(false),
  };
  lockPageRef.current = lockPage;
  const slot = typeof document !== 'undefined' ? document.getElementById('mission-topbar-slot') : null;

  // Shelf badges: "Diagnosed" once the page is submitted, "Examined" before.
  const stateOf = (id) => (pages[id]?.locked ? 'diagnosed' : order.includes(id) ? 'examined' : null);
  const marks = plant ? pages[plant.id]?.marks ?? [] : [];
  const inBook = clue && (pages[clue.plantId]?.clues ?? []).some((c) => c.tool === clue.tool);
  const toggleSheet = (name) => setSheet((s) => (s === name ? null : name));
  const bookProps = {
    data: tour ? { ...data, requests } : data, plants, pages, order, page: bookPage, onPage: goPage, onChange: changePage, statusOf, flipKey,
    onSubmitPage: askSubmit, canFinish: requestsDone && !tour, onFinish: askFinish, finishing, results, done: submitted,
    onShowResult: results ? () => setPanelOpen(true) : null, lockedRequest, onAmend: amendPage, sending,
  };
  const rootClass = ['pc', 'pc5', calm && 'is-calm', !compact && !bookOpen && 'is-book-closed'].filter(Boolean).join(' ');

  return (
    <div className={rootClass} data-layout={layout} data-inspecting={plant && tool === 'scope' ? '' : undefined} data-mission-complete={submitted ? '' : undefined}>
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
                <PottedPlant crop={p.crop} look={p.art.look} spots={p.art.spots} photo={p.plantPhoto} />
                <span className="pc-tag">{p.tag}</span>
                {stateOf(p.id) === 'diagnosed' && <span className="pc-badge is-diagnosed" aria-hidden="true"><Icon name="check" size={12} /><span className="pc-badge__text">Diagnosed</span></span>}
                {stateOf(p.id) === 'examined' && <span className="pc-badge is-examined" aria-hidden="true"><Icon name="search" size={12} /></span>}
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
                  {submitted
                    ? <p><strong>Ma&apos;am Mila:</strong> Level finished! Open the journal: every page now shows its result, with the correct answers and why.</p>
                    : <p><strong>Ma&apos;am Mila:</strong> Welcome to the clinic! Read the requests, then tap a plant on the shelf to put it on the examination table.</p>}
                </div>
              )}
              {plant && tool === 'scope' && (
                <div className="pc-table is-scope" key={`${plant.id}-scope-${anim}`} data-tour="stage">
                  <ZoomScope ref={scopeRef} plant={plant} photo={plant.leafShot ?? null} waiting={Boolean(plant.leafPhoto && !plant.leafShot && busy)} marks={marks} onMarks={setMarks} disabled={submitted || Boolean(pages[plant.id]?.locked)} feedback={feedback} pulse={spotPulse} onHint={plant.id === PRACTICE_ID || !api.spotHint ? null : askSpotHint} hintsLeft={hintsLeft} hintPenalty={data.hintPenalty} hintBusy={busy || Boolean(tour)} />
                </div>
              )}
              {plant && tool !== 'scope' && (
                <div className={`pc-table ${tool ? `is-${tool}` : ''}`} key={`${plant.id}-${tool}-${anim}`}>
                  <div className="pc-table__round" data-tour="stage">
                    {tool === 'stem' && clue && <ViewPhoto photo={clue.photo} alt="Stem and roots of the client's plant" fallback={<RootsView visual={clue.visual} />} />}
                    {tool === 'microscope' && clue && <MicroscopeView visual={clue.visual} image={clue.image} />}
                    {(!tool || tool === 'notes' || !clue) && (
                      <div className="pc-table__plant">
                        <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} title={plant.tag} photo={plant.plantPhoto} big />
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
                <button type="button" className="pc-pin" onClick={pinClue} disabled={submitted || inBook || Boolean(pages[clue.plantId]?.locked)} data-own-sound>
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
          <RequestsBar requests={requests} statusOf={statusOf} featured={featured} onSeeAll={(focus) => setPopover({ focus })} pulse={pulse} />
          {bookOpen
            ? <Book {...bookProps} onClose={() => { setBookOpen(false); sound.flip(); }} />
            : <ClosedBook count={order.length} onOpen={() => { setBookOpen(true); sound.flip(); }} />}
        </aside>
      )}

      {/* Tablets and phones: a dock with the two sheets */}
      {compact && (
        <nav className="pc-dock" aria-label="Requests and journal">
          <button type="button" className={`pc-dockbtn ${sheet === 'requests' ? 'is-on' : ''}`} onClick={() => toggleSheet('requests')} aria-haspopup="dialog" aria-expanded={sheet === 'requests'} data-tour="requests-btn" aria-label={`Client requests: ${openRequests} open`}>
            <span className="pc-dockbtn__icon"><Bell count={openRequests} pulse={pulse} /></span>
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
          <RequestList requests={requests} statusOf={statusOf} onDiagnose={diagnose} />
        </ClinicSheet>
      )}
      {compact && sheet === 'journal' && (
        <ClinicSheet side={layout === 'landscape' ? 'right' : 'bottom'} label="Journal book" onClose={() => setSheet(null)}>
          <Book {...bookProps} onClose={() => setSheet(null)} />
        </ClinicSheet>
      )}
      {!compact && popover && (
        <RequestsPopover anchor={sideRef} onClose={() => setPopover(null)}>
          <RequestList requests={requests} statusOf={statusOf} onDiagnose={diagnose} initial={popover.focus} />
        </RequestsPopover>
      )}

      {creditsOpen && <CreditsDialog onClose={() => setCreditsOpen(false)} />}
      {confirm?.kind === 'page' && (
        <ConfirmDialog
          title="Submit this diagnosis?"
          text={`You cannot change it after you submit.${confirm.plantId === PRACTICE_ID ? ' (Practice: nothing is sent or scored.)' : ''}`}
          confirmLabel="Submit"
          busy={sending}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => { const id = confirm.plantId; await submitPage(id); setConfirm(null); }}
        />
      )}
      {cheer && (
        <div className="pc-cheer" role="status" aria-live="polite" onClick={() => setCheerTimeUp(true)}>
          <div className="pc-cheer__confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
          <div className="pc-cheer__card">
            <span className="pc-cheer__stamp" aria-hidden="true">DONE!</span>
            <strong>All clients helped!</strong>
            <span className="pc-muted">{cheerTimeUp && !results ? 'Getting your results…' : 'Every request is answered. Your results are on the way.'}</span>
            <small className="pc-muted">Tap or press any key to skip.</small>
          </div>
        </div>
      )}
      {completeError && !panelOpen && !cheer && (
        <ConfirmDialog
          title="We could not load your results."
          text="Try again. Your submitted pages are saved, so nothing is lost."
          confirmLabel="Retry"
          cancelLabel="Close"
          busy={finishing}
          onCancel={() => setCompleteError(null)}
          onConfirm={() => (completedRun ? loadCompleted() : finishLevel())}
        />
      )}
      {panelOpen && results && (
        <ClinicResultPanel
          result={results}
          data={data}
          pages={pages}
          levelTitle={data.title ?? `Level ${level}`}
          bestScore={bestScore}
          onClose={closePanel}
          onReviewJournal={reviewJournal}
          onRetry={onRetry ?? (() => {})}
          isRetrying={isRetrying}
        />
      )}
      {toast && (
        <p className={`pc-toast is-${toast.tone}`} key={toast.key} role={toast.tone === 'error' ? 'alert' : 'status'}>
          <Icon name={toast.tone === 'error' ? 'alert' : 'check-circle'} size={16} /> {toast.text}
        </p>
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
      {slot && submitted && results && createPortal(
        <span className={`pc-topbar ${menu ? 'is-compact' : ''}`}>
          <button type="button" className="pc-topfinish is-done" onClick={() => setPanelOpen(true)} data-results-btn aria-haspopup="dialog" aria-label={`Results: ${results.score}%, ${results.isPassed ? 'passed' : 'not passed yet'}`}>
            <Icon name="chart" size={16} /> <span>Results</span>
          </button>
        </span>,
        slot,
      )}
      {slot && !submitted && createPortal(
        <span className={`pc-topbar ${menu ? 'is-compact' : ''}`}>
          {requestsDone && !tour ? (
            <button type="button" className="pc-topfinish" onClick={askFinish} disabled={finishing} data-tour="finish-top">
              <Icon name="trophy" size={16} /> <span>{finishing ? 'Scoring…' : 'Finish level'}</span>
            </button>
          ) : (
            <span className="pc-progress" aria-label={`${answeredCount} of ${data.requests.length} diagnosed`}><span className="pc-leafrow" aria-hidden="true">{data.requests.map((q, i) => <Icon key={q.id} name="leaf" size={16} className={i < answeredCount ? 'is-done' : ''} />)}</span><span className="pc-progress__n"> {answeredCount}/{data.requests.length}</span><span className="pc-progress__word"> diagnosed</span></span>
          )}
          {menu ? (
            <TopMenu onCredits={() => setCreditsOpen(true)} open={menuOpen} setOpen={setMenuOpen} hint={askHint} hintDisabled={busy || hintsLeft <= 0 || Boolean(tour)} hintsLeft={hintsLeft} penalty={data.hintPenalty} onTutorial={() => (tour ? null : startTour('full'))} sound={sound} />
          ) : (
            <>
              <button type="button" className="pc-topbtn" onClick={askHint} disabled={busy || hintsLeft <= 0 || Boolean(tour)} data-tour="tool-hint" aria-label={`Hint: highlights a plant worth examining (${hintsLeft} left, ${data.hintPenalty} points each)`} title="Hint">
                <Icon name="lightbulb" size={20} />
                <span className="pc-topbtn__n" aria-hidden="true">{hintsLeft}</span>
              </button>
              <button type="button" className="pc-topbtn" onClick={() => (tour ? null : startTour('full'))} aria-label="Tutorial: how to play the Plant Clinic" title="Replay the tutorial" data-tour="help">
                <Icon name="help" size={20} />
              </button>
              <button type="button" className="pc-topbtn" onClick={() => setCreditsOpen(true)} aria-label="Photo credits: who took the leaf photos" title="Photo credits">
                <Icon name="camera" size={20} />
              </button>
            </>
          )}
        </span>,
        slot,
      )}
    </div>
  );
}
