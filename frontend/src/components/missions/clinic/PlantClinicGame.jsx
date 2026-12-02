import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import Icon from '../../common/Icon.jsx';
import CoachTour from '../ipmfarm/CoachTour.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { clinicHint, clinicToolUse } from '../../../services/missionService.js';
import { Greenhouse, MicroscopeView, PottedPlant, RootsView, UndersideView } from './clinicArt.jsx';
import Book, { pageDone } from './Book.jsx';
import Notifications from './Notifications.jsx';
import ZoomScope from './ZoomScope.jsx';
import { PRACTICE_ID, PRACTICE_PLANT, buildClinicTour, practiceTool, readClinicTour, rememberClinicTour, stripPractice } from './clinicTour.js';
import './clinic.css';
import './coachTour.css';

/** The five plant-pathology tools. */
const TOOLS = [
  { id: 'scope', label: 'Closer Inspection', short: 'Zoom', icon: 'zoom-in', sound: 'whir' },
  { id: 'underside', label: 'Underside', short: 'Underside', icon: 'refresh', sound: 'flip' },
  { id: 'stem', label: 'Stem & Roots', short: 'Stem & Roots', icon: 'sprout', sound: 'cut' },
  { id: 'microscope', label: 'Microscope', short: 'Microscope', icon: 'microscope', sound: 'whir' },
  { id: 'notes', label: 'Field Notes', short: 'Field Notes', icon: 'clipboard', sound: 'flip' },
];
const AUTOSAVE_VERSION = 2;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useMedia(query) {
  const get = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches);
  const [on, setOn] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const change = () => setOn(mq.matches);
    mq.addEventListener?.('change', change);
    return () => mq.removeEventListener?.('change', change);
  }, [query]);
  return on;
}

/** The server's answers (a real play) or the instructor preview's local ones. */
const serverApi = (attemptId) => ({
  tool: (plantId, tool) => clinicToolUse(attemptId, plantId, tool),
  hint: () => clinicHint(attemptId),
});

/**
 * Module 2: the Plant Clinic. The student picks plants off the greenhouse
 * shelves, examines them with the five tools (each use is answered and
 * counted by the server), circles symptoms with the zoom scope, and keeps a
 * page per plant in the journal book. Client requests arrive as
 * notifications. Submitting sends only the journal; the server scores it.
 */
export default function PlantClinicGame({ mission, onComplete, attempt, resume, autosave, seed, api: givenApi, openTutorial = false }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const api = useMemo(() => givenApi ?? serverApi(attempt?.id ?? autosave?.attemptId), [givenApi, attempt?.id, autosave?.attemptId]);
  const calm = useMemo(reducedMotion, []);
  const phone = useMedia('(max-width: 700px)');
  const saved = resume?.clinic ?? null;

  const [selected, setSelected] = useState(saved?.selected ?? null);
  const [tool, setTool] = useState(null);
  const [clue, setClue] = useState(null);
  const [clues, setClues] = useState(saved?.clues ?? {});
  const [pages, setPages] = useState(saved?.pages ?? {});
  const [order, setOrder] = useState(saved?.order ?? []);
  const [bookPage, setBookPage] = useState('summary');
  const [bookOpen, setBookOpen] = useState(false);
  const [left, setLeft] = useState(saved?.left ?? data.limits ?? {});
  const [hintsLeft, setHintsLeft] = useState(saved?.hintsLeft ?? data.hintsPerLevel ?? 3);
  const [hinted, setHinted] = useState(saved?.hinted ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [anim, setAnim] = useState(0);
  const [flipKey, setFlipKey] = useState(0);
  const [sheet, setSheet] = useState(null); // phones: 'requests' | null
  const [submitted, setSubmitted] = useState(false);
  const [tour, setTour] = useState(null);

  const plants = useMemo(() => (tour ? [PRACTICE_PLANT, ...data.plants] : data.plants), [tour, data.plants]);
  const plant = plants.find((p) => p.id === selected) ?? null;
  const toolsOn = TOOLS.filter((t) => data.tools.includes(t.id));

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
  const pageOf = (id) => (phone ? `${id}:L` : id);

  const pick = (id) => {
    if (submitted) return;
    setSelected(id);
    setTool(null);
    setClue(null);
    setError(null);
    if (order.includes(id)) setBookPage(pageOf(id));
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
      setBookPage(pageOf(plant.id));
      return;
    }
    // The practice plant (tutorial): its clues are worked out here; nothing is counted.
    if (plant.id === PRACTICE_ID) {
      const c = practiceTool(t.id);
      setClues((x) => ({ ...x, [key]: c }));
      setClue({ ...c, tool: t.id, plantId: plant.id });
      ensurePage(plant.id);
      // The book turns to the page of the plant being examined.
      setBookPage(pageOf(plant.id));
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
      setBookPage(pageOf(plant.id));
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
    setBookPage(pageOf(plant.id));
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

  const diagnose = (q) => {
    const id = Object.keys(pages).find((k) => pages[k]?.request === q.id);
    setBookOpen(true);
    setSheet(null);
    goPage(id ? pageOf(id) : 'summary');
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
    setBookOpen(false);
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
    phone,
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
    bookOpen,
    openBook: (id, side = 'R') => {
      setBookOpen(true);
      if (id) setBookPage(phone ? `${id}:${side}` : id);
    },
    closeBook: () => setBookOpen(false),
    status: (id) => pages[id]?.status ?? null,
    setStatus: (id, status) => changePage(id, { ...(pages[id] ?? {}), status }),
    closeRequests: () => setSheet(null),
  };
  const slot = typeof document !== 'undefined' ? document.getElementById('mission-topbar-slot') : null;

  const shelves = [0, 1, 2].map((n) => plants.filter((p) => (p.shelf ?? 0) === n)).filter((row) => row.length);
  const stateOf = (id) => (pages[id]?.status ? 'diagnosed' : order.includes(id) ? 'examined' : null);
  const marks = plant ? pages[plant.id]?.marks ?? [] : [];
  const inBook = clue && (pages[clue.plantId]?.clues ?? []).some((c) => c.tool === clue.tool);

  return (
    <div className={`pc pc5 ${calm ? 'is-calm' : ''} ${bookOpen ? 'has-book' : ''} ${sheet ? `has-sheet-${sheet}` : ''}`} data-mission-complete={submitted ? '' : undefined}>
      {/* Left: the five tools, nothing else */}
      <nav className="pc-tools" aria-label="Tools" data-tour="tools">
        {toolsOn.map((t) => {
          const limit = data.limits?.[t.id];
          const n = t.id in (data.limits ?? {}) ? left[t.id] ?? 0 : null;
          return (
            <button key={t.id} type="button" data-tour={`tool-${t.id}`} className={`pc-tool ${tool === t.id ? 'is-on' : ''}`} onClick={() => runTool(t)} disabled={!plant || submitted || busy} aria-pressed={tool === t.id} data-own-sound
              aria-label={`${t.label}${n === null ? ', unlimited' : `, ${n} of ${limit} uses left`}`}>
              <span className="pc-tool__icon"><Icon name={t.icon} size={22} /></span>
              <span className="pc-tool__label">{t.short}</span>
              {n !== null && (
                <span className="pc-dots" aria-hidden="true">{Array.from({ length: limit }, (_, i) => <i key={i} className={i < n ? 'is-left' : ''} />)}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Middle: the shelves and the examination stage only */}
      <main className="pc-center">
        <section className="pc-house" aria-label="Greenhouse shelves" data-tour="shelves">
          <Greenhouse />
          <div className="pc-shelves">
            {shelves.map((row, r) => (
              <div key={r} className="pc-shelf">
                {row.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`pc-shelfplant ${selected === p.id ? 'is-selected' : ''} ${hinted === p.id ? 'is-hinted' : ''}`}
                    onClick={() => pick(p.id)}
                    aria-pressed={selected === p.id}
                    aria-label={`${p.tag}${stateOf(p.id) ? `, ${stateOf(p.id)}` : ''}${hinted === p.id ? ', hint: worth examining' : ''}`}
                    data-own-sound
                    data-tour={p.id === PRACTICE_ID ? 'shelf-practice' : undefined}
                  >
                    <PottedPlant crop={p.crop} look={p.art.look} spots={p.art.spots} />
                    <span className="pc-tag">{p.tag}</span>
                    {stateOf(p.id) && <span className={`pc-badge is-${stateOf(p.id)}`} aria-hidden="true"><Icon name={stateOf(p.id) === 'diagnosed' ? 'check' : 'search'} size={12} /></span>}
                  </button>
                ))}
              </div>
            ))}
            <span className="pc-plank" aria-hidden="true" />
          </div>
        </section>

        <section className="pc-stage" aria-label="Examination table" aria-live="polite">
          {!plant && (
            <div className="pc-stage__empty" data-tour="stage">
              <CharacterBadge id="mila" expression="happy" />
              <p><strong>Ma&apos;am Mila:</strong> Welcome to the clinic! Read the requests, then tap a plant on the shelf to put it on the examination table.</p>
            </div>
          )}
          {plant && (
            <div className={`pc-table ${tool ? `is-${tool}` : ''}`} key={`${plant.id}-${tool}-${anim}`}>
              <div className="pc-table__round" data-tour="stage">
                {tool === 'scope' && <ZoomScope plant={plant} marks={marks} onMarks={setMarks} disabled={submitted} />}
                {tool === 'underside' && clue && <UndersideView crop={plant.crop} visual={clue.visual} />}
                {tool === 'stem' && clue && <RootsView visual={clue.visual} />}
                {tool === 'microscope' && clue && <MicroscopeView visual={clue.visual} image={clue.image} />}
                {(!tool || tool === 'notes' || (tool !== 'scope' && !clue)) && (
                  <div className="pc-table__plant">
                    <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} title={plant.tag} />
                    {tool === 'notes' && <span className="pc-fx pc-fx--notes" aria-hidden="true"><Icon name="clipboard" size={34} /></span>}
                  </div>
                )}
              </div>
              <span className="pc-table__name">{plant.tag}</span>
            </div>
          )}
          {/* The observation note: small, under the stage, never over the plant */}
          <div className="pc-note" aria-label="Observation note" data-tour="note">
            {error && <p className="pc-note__error" role="alert"><Icon name="alert" size={14} /> {error}</p>}
            {!error && !clue && <p className="pc-muted">{plant ? 'Choose a tool to examine this plant.' : 'Pick a plant first.'}</p>}
            {!error && clue && (
              <>
                <p className="pc-note__tool">{TOOLS.find((t) => t.id === clue.tool)?.label}</p>
                <p className={`pc-note__text ${clue.neutral ? 'is-neutral' : ''}`}>{clue.text}</p>
                {clue.tool === 'scope' && <p className="pc-muted">Tap the leaf to put a red circle on each symptom. Zoom in: some only show up close.</p>}
                <button type="button" className="pc-pin" onClick={pinClue} disabled={submitted || inBook} data-own-sound>
                  <Icon name={inBook ? 'check' : 'plus'} size={16} /> {inBook ? 'In the journal' : 'Add to journal'}
                </button>
              </>
            )}
          </div>
        </section>
      </main>

      {/* Right: the requests (notifications) and the journal book */}
      <aside className="pc-side">
        {!phone && <Notifications requests={data.requests} statusOf={statusOf} onDiagnose={diagnose} />}
        <Book
          data={data}
          plants={plants}
          pages={pages}
          order={order}
          page={bookPage}
          onPage={goPage}
          onChange={changePage}
          open={bookOpen}
          onOpen={(o) => { setBookOpen(o); if (o) sound.flip(); }}
          submitted={submitted}
          onSubmit={submit}
          canSubmit={requestsDone}
          missing={missing}
          statusOf={statusOf}
          single={phone}
          flipKey={flipKey}
        />
      </aside>

      {phone && sheet === 'requests' && (
        <div className="pc-sheet" role="dialog" aria-modal="false" aria-label="Client requests">
          <Notifications requests={data.requests} statusOf={statusOf} onDiagnose={diagnose} sheet onClose={() => setSheet(null)} />
        </div>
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

      {/* The top bar: progress, Hint, "?" and (phones) the requests bell */}
      {slot && !submitted && createPortal(
        <span className="pc-topbar">
          <span className="pc-progress" aria-label={`${diagnosed} of ${data.plants.length} plants diagnosed`}><Icon name="check-circle" size={14} /> {diagnosed}/{data.plants.length}</span>
          {phone && (
            <button type="button" className="pc-topbtn pc-topbtn--bell" onClick={() => setSheet((s) => (s ? null : 'requests'))} data-tour="bell" aria-label={`Client requests: ${openRequests} open`}>
              <Icon name="bell" size={20} />
              {openRequests > 0 && <span className="pc-bell__badge" aria-hidden="true">{openRequests}</span>}
            </button>
          )}
          <button type="button" className="pc-topbtn" onClick={askHint} disabled={busy || hintsLeft <= 0 || Boolean(tour)} data-tour="tool-hint" aria-label={`Hint: highlights a plant worth examining (${hintsLeft} left, ${data.hintPenalty} points each)`} title="Hint">
            <Icon name="lightbulb" size={20} />
            <span className="pc-topbtn__n" aria-hidden="true">{hintsLeft}</span>
          </button>
          <button type="button" className="pc-topbtn" onClick={() => (tour ? null : startTour('full'))} aria-label="Tutorial: how to play the Plant Clinic" title="Replay the tutorial" data-tour="help">
            <Icon name="help" size={20} />
          </button>
        </span>,
        slot,
      )}
    </div>
  );
}
