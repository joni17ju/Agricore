import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import Icon from '../../common/Icon.jsx';
import CoachTour from '../ipmfarm/CoachTour.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';
import { clinicHint, clinicToolUse } from '../../../services/missionService.js';
import { Greenhouse, MicroscopeView, PottedPlant, RootsView, UndersideView } from './clinicArt.jsx';
import Journal, { pageDone } from './Journal.jsx';
import ZoomScope from './ZoomScope.jsx';
import { PRACTICE_ID, PRACTICE_PLANT, buildClinicTour, practiceTool, readClinicTour, rememberClinicTour, stripPractice } from './clinicTour.js';
import './clinic.css';
import './coachTour.css';

const TOOLS = [
  { id: 'scope', label: 'Closer Inspection', short: 'Zoom', icon: 'zoom-in', sound: 'whir' },
  { id: 'smell', label: 'Smell', short: 'Smell', icon: 'wind', sound: 'sniff' },
  { id: 'touch', label: 'Touch', short: 'Touch', icon: 'hand', sound: 'squish' },
  { id: 'underside', label: 'Underside', short: 'Underside', icon: 'refresh', sound: 'flip' },
  { id: 'roots', label: 'Roots', short: 'Roots', icon: 'sprout', sound: 'lift' },
  { id: 'microscope', label: 'Microscope', short: 'Microscope', icon: 'microscope', sound: 'whir' },
  { id: 'compare', label: 'Compare', short: 'Compare', icon: 'layers', sound: 'flip' },
];
const AUTOSAVE_VERSION = 1;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The server's answers (a real play) or the instructor preview's local ones. */
const serverApi = (attemptId) => ({
  tool: (plantId, tool) => clinicToolUse(attemptId, plantId, tool),
  hint: () => clinicHint(attemptId),
});

/**
 * Module 2: the Plant Clinic. The student picks plants off the greenhouse
 * shelves, examines them with tools (each tool use is answered and counted
 * by the server), marks symptoms with the zoom scope, and keeps a journal
 * page per plant. Submitting sends only the journal; the server scores it.
 */
export default function PlantClinicGame({ mission, onComplete, attempt, resume, autosave, seed, api: givenApi, openTutorial = false }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const api = useMemo(() => givenApi ?? serverApi(attempt?.id ?? autosave?.attemptId), [givenApi, attempt?.id, autosave?.attemptId]);
  const calm = useMemo(reducedMotion, []);
  const saved = resume?.clinic ?? null;

  const [selected, setSelected] = useState(saved?.selected ?? null);
  const [tool, setTool] = useState(null);
  const [clue, setClue] = useState(null);
  const [clues, setClues] = useState(saved?.clues ?? {});
  const [pages, setPages] = useState(saved?.pages ?? {});
  const [order, setOrder] = useState(saved?.order ?? []);
  const [current, setCurrent] = useState(saved?.current ?? null);
  const [left, setLeft] = useState(saved?.left ?? data.limits ?? {});
  const [hintsLeft, setHintsLeft] = useState(saved?.hintsLeft ?? data.hintsPerLevel ?? 3);
  const [hinted, setHinted] = useState(saved?.hinted ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [anim, setAnim] = useState(0);
  const [flipKey, setFlipKey] = useState(0);
  const [sheet, setSheet] = useState(null); // phones: 'journal' | null
  const [submitted, setSubmitted] = useState(false);
  // The guided tutorial (a practice plant joins the shelf while it is open; nothing in it counts).
  const [tour, setTour] = useState(null);
  const zoomRef = useRef(1);

  const plants = useMemo(() => (tour ? [PRACTICE_PLANT, ...data.plants] : data.plants), [tour, data.plants]);
  const plant = plants.find((p) => p.id === selected) ?? null;
  const toolsOn = TOOLS.filter((t) => data.tools.includes(t.id));

  // The greenhouse music and ambience, only while this game is on screen.
  useEffect(() => {
    sound.setBed({ music: 'calm', ambience: 'birds' });
    return () => sound.setBed(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave: the journal and what the server already answered (a refresh resumes the same attempt).
  useEffect(() => {
    if (!autosave?.key || submitted) return;
    try {
      window.localStorage.setItem(autosave.key, JSON.stringify({
        v: AUTOSAVE_VERSION,
        attemptId: autosave.attemptId,
        seed: Number.isInteger(seed) ? seed : 1,
        log: [],
        week: order.length,
        savedAt: Date.now(),
        clinic: { ...stripPractice({ pages, order, clues }), current: current === PRACTICE_ID ? null : current, selected: selected === PRACTICE_ID ? null : selected, left, hintsLeft, hinted },
      }));
    } catch {
      // Storage blocked: the level continues, it just cannot be resumed.
    }
  }, [autosave, seed, pages, order, current, selected, clues, left, hintsLeft, hinted, submitted]);

  const ensurePage = useCallback((plantId) => {
    setOrder((o) => (o.includes(plantId) ? o : [...o, plantId]));
    setPages((p) => (p[plantId] ? p : { ...p, [plantId]: { clues: [], marks: [] } }));
    setCurrent(plantId);
  }, []);

  const pick = (id) => {
    if (submitted) return;
    setSelected(id);
    setTool(null);
    setClue(null);
    setError(null);
    if (order.includes(id)) setCurrent(id);
    sound.pickup();
  };

  const runTool = async (t) => {
    if (!plant || busy || submitted) return;
    const key = `${plant.id}:${t.id}`;
    setTool(t.id);
    setError(null);
    setAnim((n) => n + 1);
    sound[t.sound]?.();
    if (clues[key]) {
      setClue({ ...clues[key], tool: t.id, plantId: plant.id });
      return;
    }
    if (plant.id === PRACTICE_ID) {
      const c = practiceTool(t.id);
      setClues((x) => ({ ...x, [key]: c }));
      setClue({ ...c, tool: t.id, plantId: plant.id });
      ensurePage(plant.id);
      return;
    }
    if (t.id !== 'scope' && (left[t.id] ?? 0) <= 0) {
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
    } catch (err) {
      setError(err.message || 'That did not work. Try again.');
      if (err.code === 'tool_limit') setLeft((l) => ({ ...l, [t.id]: 0 }));
    } finally {
      setBusy(false);
    }
  };

  const pinClue = () => {
    if (!clue || !plant) return;
    ensurePage(plant.id);
    setPages((p) => {
      const pg = p[plant.id] ?? { clues: [], marks: [] };
      if ((pg.clues ?? []).some((c) => c.tool === clue.tool)) return p;
      return { ...p, [plant.id]: { ...pg, clues: [...(pg.clues ?? []), { tool: clue.tool, text: clue.text }] } };
    });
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
    sound.scribble();
  };
  const flipTo = (id) => {
    if (!id) return;
    setCurrent(id);
    setFlipKey((k) => k + 1);
    sound.flip();
  };

  const askHint = async () => {
    if (busy || hintsLeft <= 0 || submitted) return;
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

  const requestsDone = data.requests.every((q) => Object.values(pages).some((pg) => pg?.request === q.id && pageDone(pg)));
  const missing = (() => {
    const open = data.requests.filter((q) => !Object.values(pages).some((pg) => pg?.request === q.id && pageDone(pg)));
    return open.length ? `Still to answer: ${open.map((q) => q.from).join(', ')} (a sick page with a cause and disease, matched to them).` : '';
  })();

  const submit = () => {
    if (!requestsDone || submitted) return;
    const clean = Object.fromEntries(Object.entries(pages).map(([id, pg]) => [id, {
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
    setTour({ mode, steps, key: Date.now() });
  }, [level, data, userId]);
  const endTour = useCallback(() => {
    if (tour) rememberClinicTour(userId, { full: tour.mode === 'full', level });
    setTour(null);
    const clean = stripPractice({ pages, order, clues });
    setPages(clean.pages);
    setOrder(clean.order);
    setClues(clean.clues);
    setCurrent((c) => (c === PRACTICE_ID ? clean.order[0] ?? null : c));
    setSelected((s) => (s === PRACTICE_ID ? null : s));
    setTool(null);
    setClue(null);
    setSheet(null);
  }, [tour, userId, level, pages, order, clues]);
  // First time: the full tutorial on level 1, the new features on later levels; the intro's button opens it too.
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
    status: (id) => pages[id]?.status ?? null,
    setStatus: (id, status) => changePage(id, { ...(pages[id] ?? {}), status }),
    openJournal: () => setSheet('journal'),
    closeJournal: () => setSheet(null),
  };
  const runToolRef = useRef(null);
  runToolRef.current = runTool;
  const slot = typeof document !== 'undefined' ? document.getElementById('mission-topbar-slot') : null;

  const shelves = [0, 1, 2].map((n) => plants.filter((p) => (p.shelf ?? 0) === n)).filter((row) => row.length);
  const stateOf = (id) => (pages[id]?.status ? 'diagnosed' : order.includes(id) ? 'examined' : null);
  const marks = plant ? pages[plant.id]?.marks ?? [] : [];

  return (
    <div className={`pc ${calm ? 'is-calm' : ''} ${sheet ? `has-sheet-${sheet}` : ''}`} data-mission-complete={submitted ? '' : undefined}>
      {/* The greenhouse and its shelves */}
      <section className="pc-house" aria-label="Greenhouse shelves">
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
              <span className="pc-plank" aria-hidden="true" />
            </div>
          ))}
        </div>
      </section>

      {/* Client requests on the clipboard */}
      <section className="pc-clipboard" aria-label="Client requests" data-tour="clipboard">
        <span className="pc-clip" aria-hidden="true" />
        <ol>
          {data.requests.map((q, i) => {
            const done = Object.values(pages).some((pg) => pg?.request === q.id && pageDone(pg));
            return (
              <li key={q.id} className={done ? 'is-done' : ''}>
                <CharacterBadge id={q.avatar || 'ramon'} expression={done ? 'happy' : 'thinking'} />
                <p><strong>{i + 1}. {q.from}</strong> <small>{q.role}</small><br />“{q.text}”</p>
                {done && <Icon name="check-circle" size={18} />}
              </li>
            );
          })}
        </ol>
      </section>

      {/* Tools */}
      <nav className="pc-tools" aria-label="Tools" data-tour="tools">
        {toolsOn.map((t) => {
          const n = t.id === 'scope' ? null : left[t.id] ?? 0;
          return (
            <button key={t.id} type="button" data-tour={`tool-${t.id}`} className={`pc-tool ${tool === t.id ? 'is-on' : ''}`} onClick={() => runTool(t)} disabled={!plant || submitted || busy} aria-pressed={tool === t.id} data-own-sound>
              <span className="pc-tool__icon"><Icon name={t.icon} size={22} /></span>
              <span className="pc-tool__label">{t.short}</span>
              {n !== null && <span className={`pc-tool__left ${n === 0 ? 'is-out' : ''}`} aria-label={`${n} uses left`}>{n}</span>}
            </button>
          );
        })}
        <button type="button" className="pc-tool pc-tool--hint" onClick={askHint} disabled={busy || hintsLeft <= 0 || submitted || Boolean(tour)} data-own-sound data-tour="tool-hint">
          <span className="pc-tool__icon"><Icon name="lightbulb" size={22} /></span>
          <span className="pc-tool__label">Hint</span>
          <span className="pc-tool__left" aria-label={`${hintsLeft} hints left, each costs ${data.hintPenalty} points`}>{hintsLeft}</span>
        </button>
      </nav>

      {/* The examination table */}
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
              {tool === 'scope' && <ZoomScope plant={plant} marks={marks} onMarks={setMarks} onZoom={(z) => { zoomRef.current = z; }} disabled={submitted} />}
              {tool === 'underside' && clue && <UndersideView crop={plant.crop} visual={clue.visual} />}
              {tool === 'roots' && clue && <RootsView visual={clue.visual} />}
              {tool === 'microscope' && clue && <MicroscopeView visual={clue.visual} image={clue.image} />}
              {tool === 'compare' && clue && (
                <div className="pc-compare">
                  <figure><PottedPlant crop={plant.crop} look="healthy" /><figcaption>Healthy</figcaption></figure>
                  <figure><PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} /><figcaption>{plant.tag}</figcaption></figure>
                </div>
              )}
              {(!tool || tool === 'smell' || tool === 'touch' || (busy && tool !== 'scope')) && (
                <div className="pc-table__plant">
                  <PottedPlant crop={plant.crop} look={plant.art.look} spots={plant.art.spots} title={plant.tag} />
                  {tool === 'smell' && <span className="pc-fx pc-fx--sniff" aria-hidden="true"><i /><i /><i /></span>}
                  {tool === 'touch' && <span className="pc-fx pc-fx--touch" aria-hidden="true"><Icon name="hand" size={40} /></span>}
                </div>
              )}
            </div>
            <span className="pc-table__name">{plant.tag}</span>
          </div>
        )}
      </section>

      {/* The note card: what the last tool showed */}
      <section className="pc-note" aria-label="Observation note" data-tour="note">
        {error && <p className="pc-note__error" role="alert"><Icon name="alert" size={16} /> {error}</p>}
        {!error && !clue && <p className="pc-muted">{plant ? 'Choose a tool to examine this plant.' : 'Pick a plant first.'}</p>}
        {!error && clue && (
          <>
            <p className="pc-note__tool">{TOOLS.find((t) => t.id === clue.tool)?.label}</p>
            <p className={`pc-note__text ${clue.neutral ? 'is-neutral' : ''}`}>{clue.text}</p>
            {clue.tool === 'scope' && <p className="pc-muted">Tap the leaf to put a red circle on each symptom. Zoom in: some only show up close.</p>}
            <button type="button" className="pc-pin" onClick={pinClue} disabled={submitted || (pages[clue.plantId]?.clues ?? []).some((c) => c.tool === clue.tool)} data-own-sound>
              <Icon name="plus" size={16} /> {(pages[clue.plantId]?.clues ?? []).some((c) => c.tool === clue.tool) ? 'In the journal' : 'Add to journal'}
            </button>
          </>
        )}
      </section>

      {/* The journal (a bottom sheet on phones) */}
      <div className="pc-journal-wrap">
        <Journal
          data={data}
          plants={plants}
          pages={pages}
          order={order}
          current={current}
          onPage={flipTo}
          onChange={changePage}
          submitted={submitted}
          onSubmit={submit}
          canSubmit={requestsDone}
          missing={missing}
          flipKey={flipKey}
        />
      </div>
      {tour && (
        <CoachTour
          key={tour.key}
          steps={tour.steps}
          ctl={ctl}
          onClose={endTour}
          onFullTour={() => { setTour(null); window.setTimeout(() => startTour('full'), 0); }}
        />
      )}
      {slot && !submitted && createPortal(
        <button type="button" className="pc-tourbtn" onClick={() => (tour ? null : startTour('full'))} aria-label="Tutorial: how to play the Plant Clinic" title="Replay the tutorial">
          <Icon name="help" size={20} />
        </button>,
        slot,
      )}
      <button type="button" className="pc-sheetbtn" onClick={() => setSheet((s) => (s ? null : 'journal'))} aria-expanded={sheet === 'journal'}>
        <Icon name={sheet ? 'chevron-down' : 'book'} size={18} /> {sheet ? 'Close journal' : `Journal (${order.length})`}
      </button>
    </div>
  );
}
