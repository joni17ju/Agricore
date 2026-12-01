import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CROPS, PESTS, TOOLS, TOOL_INFO } from '../../../utils/ipmFarm.js';
import { PASSING_SCORE } from '../../../constants/rules.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import CoachTour from './CoachTour.jsx';
import FarmMap from './FarmMap.jsx';
import FarmPanel, { SpriteIcon } from './FarmPanel.jsx';
import { buildTourSteps, readTourMemory, rememberTour, tourPlot } from './ipmTour.js';
import { nextHint, previewSeed, useIpmFarm } from './useIpmFarm.js';
import './ipmfarm.css';

const money = (c, v) => `${v < 0 ? '−' : ''}${c}${Math.abs(Math.round(v)).toLocaleString()}`;
const SHORT_TOOL = { scout: 'Scout', practice: 'Practice', trap: 'Traps', bio: 'Bio', spray: 'Spray', clear: 'Clear' };

function Stars({ value }) {
  const stars = Math.max(0, Math.min(5, Math.round(value / 20)));
  return (
    <span className="ipm-stars" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => <Icon key={i} name="star" size={13} className={i < stars ? 'is-on' : ''} />)}
    </span>
  );
}

function Meter({ value, tone }) {
  return <span className="ipm-meter"><span className={`ipm-meter__fill ipm-meter__fill--${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>;
}

/** A label with a short form for phones (both are in the DOM; CSS shows one). */
const Label = ({ long, short }) => (
  <>
    <span className="ipm-long">{long}</span>
    <span className="ipm-short" aria-hidden="true">{short}</span>
  </>
);

/**
 * The HUD: time and speed, then budget, crop health, pest pressure and the
 * farm rating; beneficials and environment collapse into a Stats drawer on
 * phones. Hint and the tutorial button sit at the end.
 */
function Hud({ game, statsOpen, setStatsOpen, onHint, onTutorial, onFinishEarly }) {
  const { farm, state: s, last, params: p, speed, setSpeed, step, pressure, rating, environment } = game;
  const week = Math.min(p.weeks, Math.floor(s.day / 7) + 1);
  const day = (s.day % 7) + 1;
  const outlook = farm.plots.reduce((sum, x) => sum + CROPS[x.crop].yield * CROPS[x.crop].price * x.health, 0);
  const pr = pressure.ratio;
  const level = pr === null ? { text: 'Unknown', tone: 'info', pct: 0 } : pr >= 1 ? { text: 'High', tone: 'bad', pct: Math.min(100, pr * 50) } : pr >= 0.6 ? { text: 'Medium', tone: 'warn', pct: pr * 50 } : { text: 'Low', tone: 'good', pct: pr * 50 };
  const health = Math.round(last.health * 100);
  const nextSpeed = speed === 0 ? 1 : speed === 1 ? 2 : speed === 2 ? 4 : 1;
  const locked = game.isPractice || game.ended;
  return (
    <div className={`ipm-hud ${statsOpen ? 'is-stats-open' : ''}`} role="group" aria-label="Farm status">
      <div className="ipm-box ipm-box--clock" data-tour="clock">
        <span className="ipm-box__label"><Label long={`Week ${week} of ${p.weeks}`} short={`Wk ${week}/${p.weeks}`} /></span>
        <strong className="ipm-box__value">Day {day}{farm.isRainy() ? ' · rain' : ''}</strong>
        <div className="ipm-speed ipm-speed--full" role="group" aria-label="Game speed">
          <button type="button" className={speed === 0 ? 'is-on' : ''} onClick={() => setSpeed(0)} aria-pressed={speed === 0} aria-label="Pause" disabled={locked}><Icon name="pause" size={15} /></button>
          <button type="button" className={speed === 1 ? 'is-on' : ''} onClick={() => setSpeed(1)} aria-pressed={speed === 1} aria-label="Play at normal speed" disabled={locked}><Icon name="play" size={14} /></button>
          <button type="button" className={speed === 2 ? 'is-on' : ''} onClick={() => setSpeed(2)} aria-pressed={speed === 2} aria-label="Play at double speed" disabled={locked}>2×</button>
          <button type="button" className={speed === 4 ? 'is-on' : ''} onClick={() => setSpeed(4)} aria-pressed={speed === 4} aria-label="Play at four times speed" disabled={locked}>4×</button>
          <button type="button" onClick={step} aria-label="Next day" title="Next day (N)" disabled={locked}><Icon name="fast-forward" size={14} /></button>
        </div>
        <div className="ipm-speed ipm-speed--compact" role="group" aria-label="Game speed">
          <button type="button" className={speed > 0 ? 'is-on' : ''} onClick={() => setSpeed(speed === 0 ? 1 : 0)} aria-label={speed === 0 ? 'Play' : 'Pause'} disabled={locked}><Icon name={speed === 0 ? 'play' : 'pause'} size={16} /></button>
          <button type="button" onClick={() => setSpeed(nextSpeed)} aria-label={`Speed ${speed || 1}×, change to ${nextSpeed}×`} disabled={locked}>{speed || 1}×</button>
          <button type="button" onClick={step} aria-label="Next day" disabled={locked}><Icon name="fast-forward" size={15} /></button>
          <button type="button" className={statsOpen ? 'is-on' : ''} onClick={() => setStatsOpen(!statsOpen)} aria-expanded={statsOpen} aria-label="More farm stats"><Icon name="chart" size={16} /></button>
          <button type="button" onClick={onTutorial} aria-label="Tutorial"><Icon name="help" size={16} /></button>
        </div>
        <button type="button" className="ipm-linkbtn ipm-box__more ipm-long-only" onClick={onFinishEarly} disabled={locked}>Skip to harvest</button>
      </div>
      <div className="ipm-box" data-tour="budget">
        <span className="ipm-box__label"><Icon name="coins" size={13} /> Budget</span>
        <strong className={`ipm-box__value ${s.money < p.budget * 0.15 ? 'is-bad' : ''}`}>{money(p.currency, s.money)}</strong>
        <small>spent {money(p.currency, s.spent)}</small>
      </div>
      <div className="ipm-box" data-tour="health">
        <span className="ipm-box__label"><Icon name="sprout" size={13} /> <Label long="Crop health" short="Health" /></span>
        <strong className={`ipm-box__value ${health < 85 ? 'is-bad' : ''}`}>{health}%</strong>
        <Meter value={health} tone={health >= 90 ? 'good' : health >= 75 ? 'warn' : 'bad'} />
        <small>harvest ≈ {money(p.currency, outlook)}</small>
      </div>
      <div className="ipm-box" data-tour="pressure">
        <span className="ipm-box__label"><Icon name="bug" size={13} /> <Label long="Pest pressure" short="Pests" /></span>
        <strong className={`ipm-box__value is-${level.tone}`}>{level.text}</strong>
        <Meter value={level.pct} tone={level.tone} />
        <small>{pressure.fresh}/{pressure.total} plots scouted this week</small>
      </div>
      <div className="ipm-box ipm-box--extra" data-tour="beneficials">
        <span className="ipm-box__label"><SpriteIcon name="ladybug" size={13} /> Beneficials</span>
        <strong className="ipm-box__value">{Math.round(last.enemies * 100)}%</strong>
        <Meter value={last.enemies * 100} tone={last.enemies >= 0.6 ? 'good' : last.enemies >= 0.35 ? 'warn' : 'bad'} />
        <small>natural enemies</small>
      </div>
      <div className="ipm-box ipm-box--extra" data-tour="environment">
        <span className="ipm-box__label"><Icon name="leaf" size={13} /> Environment</span>
        <strong className="ipm-box__value">{environment}</strong>
        <small className="ipm-env">water {Math.round(last.water)} · soil {Math.round(last.soil)} · bees {Math.round(last.pollinators)}</small>
      </div>
      <div className="ipm-box ipm-box--rating" data-tour="rating">
        <span className="ipm-box__label"><Icon name="award" size={13} /> <Label long="Farm rating" short="Rating" /></span>
        <strong className="ipm-box__value">{rating}</strong>
        <Stars value={rating} />
      </div>
      <div className="ipm-box ipm-box--extra ipm-box--skip">
        <button type="button" className="ipm-linkbtn ipm-box__more" onClick={onFinishEarly} disabled={locked}>Skip to harvest</button>
      </div>
      <div className="ipm-hud__actions">
        <button type="button" className="ipm-box ipm-box--hint" onClick={onHint} disabled={s.hints >= 5 || game.isPractice} data-tour="hint">
          <Icon name="lightbulb" size={18} />
          <span>Hint</span>
          <small>−2 points · {5 - s.hints} left</small>
        </button>
        <button type="button" className="ipm-box ipm-box--tour" onClick={onTutorial} aria-label="Tutorial" title="Replay the tutorial">
          <Icon name="help" size={18} />
          <span>Tutorial</span>
        </button>
      </div>
    </div>
  );
}

/** Objectives and Challenges: two chips over the map that open their lists. */
function Chips({ game, open, setOpen }) {
  const done = game.objectives.filter((o) => o.done).length;
  const ch = game.challenges;
  const starsLive = ch.filter((c) => !c.failed).reduce((sum, c) => sum + c.stars, 0);
  return (
    <div className="ipm-chipsbar">
      <div className={`ipm-checklist ${open === 'objectives' ? '' : 'is-closed'}`} data-tour="objectives">
        <button type="button" className="ipm-checklist__toggle" onClick={() => setOpen(open === 'objectives' ? null : 'objectives')} aria-expanded={open === 'objectives'}>
          <Icon name="target" size={14} /> Objectives {done}/{game.objectives.length}
          <Icon name={open === 'objectives' ? 'chevron-up' : 'chevron-down'} size={14} />
        </button>
        {open === 'objectives' && (
          <ul>
            {game.objectives.map((o) => (
              <li key={o.id} className={o.done ? 'is-done' : ''}>
                <Icon name={o.done ? 'check-circle' : 'target'} size={14} />
                <span>{o.text}<span className="visually-hidden">{o.done ? ' (done)' : ' (not yet)'}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {ch.length > 0 && (
        <div className={`ipm-checklist ipm-checklist--challenges ${open === 'challenges' ? '' : 'is-closed'}`} data-tour="challenges">
          <button type="button" className="ipm-checklist__toggle" onClick={() => setOpen(open === 'challenges' ? null : 'challenges')} aria-expanded={open === 'challenges'}>
            <Icon name="star" size={14} /> Challenges <span className="ipm-chip-stars">★ {starsLive}</span>
            <Icon name={open === 'challenges' ? 'chevron-up' : 'chevron-down'} size={14} />
          </button>
          {open === 'challenges' && (
            <ul>
              {ch.map((c) => (
                <li key={c.id} className={c.done ? 'is-done' : c.failed ? 'is-failed' : ''}>
                  <Icon name={c.done ? 'check-circle' : c.failed ? 'x-circle' : c.icon} size={14} />
                  <span>
                    <strong>{c.name}</strong> {'★'.repeat(c.stars)}
                    <br />{c.text}
                    <em className="ipm-challenge-state">{c.done ? 'Done!' : c.failed ? 'Missed this season' : 'In progress: decided at harvest'}</em>
                  </span>
                </li>
              ))}
              <li className="ipm-challenge-note">Stars only: challenges never change your score.</li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * IPM Farm Manager: the Module 5 strategy game. A top-down farm run for a
 * season; every decision goes through the shared engine (utils/ipmFarm.js),
 * and at harvest only the action log is sent, for the server to replay.
 *
 * `seed` is the server's seed for this attempt; the instructor's preview,
 * which is never submitted, makes its own. `resume` (a saved log and day)
 * continues a run after a refresh; `autosave` says where to keep it.
 */
export default function IpmFarmGame({ mission, module, onComplete, seed, resume = null, autosave = null }) {
  const data = mission.scenarioData;
  const level = mission.levelNumber ?? 1;
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const sound = useMissionSound();
  const [ownSeed] = useState(previewSeed);
  const [started, setStarted] = useState(Boolean(resume));
  const [practice, setPractice] = useState(0);
  const game = useIpmFarm({ scenarioData: data, seed: seed ?? ownSeed, resume, autosave, started, practice });
  const { farm, params: p, state: s } = game;
  const [tool, setTool] = useState(null);
  const [plotId, setPlotId] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tab, setTab] = useState('options');
  const [tour, setTour] = useState(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [hint, setHint] = useState(null);
  const [confirmHint, setConfirmHint] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [showEnd, setShowEnd] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // Objectives open on wide screens; on phones they would cover the map, so they start folded.
  const [chipOpen, setChipOpen] = useState(() => (typeof window !== 'undefined' && window.innerWidth > 860 ? 'objectives' : null));
  const mapRef = useRef(null);
  const celebrated = useRef(false);

  const openPanel = useCallback((nextTab, id) => {
    setTab(nextTab);
    if (id !== undefined) setPlotId(id);
    setPanelOpen(true);
  }, []);

  const apply = useCallback((action) => game.act(action), [game]);

  /** A plot was tapped (or picked with Enter): use the selected tool on it. */
  const pick = useCallback((id) => {
    setPlotId(id);
    if (game.ended) return openPanel('report', id);
    if (tool === 'scout') {
      const r = game.act({ action: 'scout', plot: id });
      if (r.ok) openPanel('report', id);
      return undefined;
    }
    if (tool) return openPanel('options', id);
    const live = farm.plots.find((x) => x.id === id);
    return openPanel(live.lastScout < 0 ? 'report' : 'options', id);
  }, [game, tool, farm, openPanel]);

  const chooseTool = (t) => {
    sound.click();
    const next = tool === t ? null : t;
    setTool(next);
    if (next && next !== 'scout' && plotId) openPanel('options');
  };

  // ── The tutorial (on the practice farm; the real season waits, paused) ──
  const startTour = useCallback((mode) => {
    const steps = buildTourSteps({ level, params: p, mode });
    if (!steps.length) {
      rememberTour(userId, { full: false, level });
      return;
    }
    game.setSpeed(0);
    setPanelOpen(false);
    setTool(null);
    setHint(null);
    setPractice((n) => n + 1);
    setTour({ mode, steps, key: Date.now() });
  }, [level, p, userId, game]);

  const endTour = useCallback(() => {
    if (tour) rememberTour(userId, { full: tour.mode === 'full', level });
    setTour(null);
    setPractice(0);
    setPanelOpen(false);
    setTool(null);
    setPlotId(null);
    setStatsOpen(false);
  }, [tour, userId, level]);

  const plotForTour = tourPlot(p);
  const ctl = {
    ui: { plotId, tool, panelOpen, tab },
    farm,
    act: game.act,
    setTool,
    openPanel,
    closePanel: () => setPanelOpen(false),
    selectPlot: (id) => (id ? pick(id) : setPlotId(null)),
    pickPlot: (id) => pick(id),
    openStats: setStatsOpen,
    resetZoom: () => mapRef.current?.resetZoom(),
    plotRect: () => mapRef.current?.plotRect(plotForTour.id),
    // Bring the tutorial plot on screen (the map can be below the fold on short screens).
    revealPlot: () => {
      const r = mapRef.current?.plotRect(plotForTour.id);
      const vh = window.innerHeight;
      if (!r || r.top < 0 || r.bottom > vh) {
        const vp = document.querySelector('.ipm-map__viewport');
        if (vp) {
          const box = vp.getBoundingClientRect();
          const plotY = (plotForTour.rect[1] + plotForTour.rect[3] / 2) / 16;
          window.scrollBy({ top: box.top + box.height * plotY - vh / 2, behavior: 'instant' });
        }
      }
    },
  };

  const begin = () => {
    sound.click();
    setStarted(true);
    const seen = readTourMemory(userId);
    if (level === 1 && !seen.full) startTour('full');
    else if (level > 1 && !seen.levels.includes(level)) startTour('new');
    else if (p.seasonPlan) openPanel('plan', null);
  };

  const showHint = () => {
    const r = game.act({ action: 'hint' });
    if (r.ok) setHint(nextHint(farm));
    setConfirmHint(false);
  };

  const submit = () => {
    if (submitting) return;
    setSubmitting(true);
    onComplete(game.answers());
    // If the submission fails (offline, a server error), the page brings the game back: allow another try.
    // A second submission of the same attempt is still refused by the page and by the server.
    window.setTimeout(() => setSubmitting(false), 5000);
  };

  // Harvest: celebrate each challenge achieved (once), with the mission sounds.
  const achievedCount = game.preview?.breakdown.challenges.filter((c) => c.done).length ?? 0;
  useEffect(() => {
    if (!game.ended || !game.preview || celebrated.current) return undefined;
    celebrated.current = true;
    const timers = Array.from({ length: achievedCount }, (_, i) => window.setTimeout(() => sound.badge(), 700 + i * 550));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [game.ended, game.preview, achievedCount, sound]);

  // Keyboard: 1–6 tools, Space pause/play, N next day, H hint, G guide, Escape closes the panel (off during the tour).
  useEffect(() => {
    if (!started || tour) return undefined;
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      const n = Number(key);
      if (n >= 1 && n <= TOOLS.length && p.tools.includes(TOOLS[n - 1])) chooseTool(TOOLS[n - 1]);
      else if (key === ' ' && !(e.target instanceof HTMLButtonElement) && e.target?.getAttribute?.('role') !== 'application') {
        e.preventDefault();
        game.setSpeed(game.speed === 0 ? 1 : 0);
      } else if (key === 'n' && !game.ended) game.step();
      else if (key === 'g') openPanel('guide');
      else if (key === 'escape') setPanelOpen(false);
      else if (key === 'h' && !game.ended) setConfirmHint(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const mapLabel = useMemo(() => `Farm map, ${p.plots.length} plots. Selected tool: ${tool ? TOOL_INFO[tool].label : 'none'}.`, [p.plots.length, tool]);

  if (!started) {
    return (
      <div className="ipm-game ipm-intro">
        <header className="ipm-intro__head">
          <span className="m3d__kicker">Module {module.moduleNumber} · Farm Manager · {data.lesson}</span>
          <h2>{data.title}</h2>
          <p>{data.instructions}</p>
        </header>
        <div className="ipm-intro__grid">
          <section>
            <h3><Icon name="info" size={16} /> How it works</h3>
            <ol>
              <li>{p.weeks} weeks, {p.plots.length} plots ({[...new Set(p.plots.map((x) => CROPS[x.crop].name))].join(', ')}) and {money(p.currency, p.budget)} to spend.</li>
              <li><strong>Scout</strong> a plot to see its pests, then <strong>name</strong> each pest from its symptoms and signs.</li>
              <li>Act only when a count reaches the action threshold (ET). Use <strong>Practice</strong>, <strong>Traps</strong>, <strong>Bio Control</strong> or <strong>Move or Clear</strong> first; <strong>Spray</strong> is the last resort.</li>
              {p.seasonPlan && <li>Set the <strong>Season Plan</strong> (prevention) before the first day ends.</li>}
              <li>Pause or speed up the days. The season ends at harvest; then submit it. Pass mark {PASSING_SCORE}%.</li>
            </ol>
          </section>
          <section>
            <h3><Icon name="target" size={16} /> Objectives</h3>
            <ul className="ipm-objectives">{game.objectives.map((o) => <li key={o.id}><Icon name="target" size={14} /> {o.text}</li>)}</ul>
            {game.challenges.length > 0 && (
              <>
                <h3 className="ipm-intro__sub"><Icon name="star" size={16} /> Challenges (optional, for stars)</h3>
                <ul className="ipm-objectives">{game.challenges.map((c) => <li key={c.id}><Icon name={c.icon} size={14} /> <span><strong>{c.name}</strong> {'★'.repeat(c.stars)}: {c.text}</span></li>)}</ul>
              </>
            )}
            <p className="text-muted ipm-keys">Keyboard: 1–6 tools, arrows and Enter on the map, Space pause, N next day, G guide, H hint.</p>
          </section>
        </div>
        <Button size="lg" icon="play" onClick={begin}>Start the season</Button>
      </div>
    );
  }

  const toolList = TOOLS.filter((t) => p.tools.includes(t));
  return (
    <div className={`ipm-game ${panelOpen ? 'has-panel' : ''} ${tour ? 'is-touring' : ''}`}>
      {game.isPractice && (
        <p className="ipm-practice" role="status"><Icon name="info" size={14} /> Practice farm for the tutorial: nothing here counts. Your real season waits on day {game.realFarm.state.day + 1}.</p>
      )}
      <Hud
        game={game}
        statsOpen={statsOpen}
        setStatsOpen={setStatsOpen}
        onHint={() => setConfirmHint(true)}
        onTutorial={() => startTour('full')}
        onFinishEarly={() => setConfirmFinish(true)}
      />

      <div className="ipm-stage">
        <div className="ipm-field" onContextMenu={(e) => e.preventDefault()}>
          <FarmMap ref={mapRef} game={game} selected={plotId} onPick={pick} label={mapLabel} />
          <Chips game={game} open={chipOpen} setOpen={setChipOpen} />
          <div className="ipm-toasts" aria-live="polite">
            {game.toasts.map((t) => (
              <p key={t.id} className={`ipm-toast ipm-toast--${t.tone}`}>
                <Icon name={t.tone === 'error' || t.tone === 'warn' ? 'alert' : t.tone === 'ok' ? 'check-circle' : 'info'} size={15} /> {t.text}
              </p>
            ))}
          </div>
        </div>

        <FarmPanel
          game={game}
          open={panelOpen}
          tab={tab}
          setTab={setTab}
          plotId={plotId}
          tool={tool}
          setTool={setTool}
          onApply={apply}
          onSelectPlot={(id) => setPlotId(id)}
          onClose={() => setPanelOpen(false)}
          quietFocus={Boolean(tour)}
        />
      </div>

      <nav className="ipm-plots" aria-label="Plots">
        {p.plots.map((def) => {
          const live = farm.plots[def.index];
          const stale = s.day - live.lastScout > 7;
          return (
            <button key={def.id} type="button" className={`ipm-plotchip ${plotId === def.id ? 'is-on' : ''}`} onClick={() => pick(def.id)}>
              <strong>{def.name}</strong>
              <span>{CROPS[def.crop].name} · {Math.round(live.health * 100)}%</span>
              <span className={stale ? 'is-warn' : ''}>{live.lastScout < 0 ? 'not scouted' : `scouted day ${live.lastScout + 1}`}</span>
            </button>
          );
        })}
      </nav>

      <div className="ipm-toolbar" role="toolbar" aria-label="Tools" onContextMenu={(e) => e.preventDefault()}>
        {toolList.map((t, i) => (
          <button
            key={t}
            type="button"
            className={`ipm-tool ${tool === t ? 'is-on' : ''} ipm-tool--${t}`}
            onClick={() => chooseTool(t)}
            aria-pressed={tool === t}
            aria-label={TOOL_INFO[t].label}
            disabled={game.ended}
            data-tour={`tool-${t}`}
          >
            <Icon name={TOOL_INFO[t].icon} size={22} />
            <span aria-hidden="true"><Label long={TOOL_INFO[t].label} short={SHORT_TOOL[t]} /></span>
            <kbd aria-hidden="true">{i + 1}</kbd>
          </button>
        ))}
        {p.seasonPlan && (
          <button type="button" className="ipm-tool ipm-tool--plan" onClick={() => openPanel('plan')} aria-label="Season Plan" data-tour="tool-plan">
            <Icon name="list" size={22} />
            <span aria-hidden="true"><Label long="Season Plan" short="Plan" /></span>
          </button>
        )}
        <button type="button" className="ipm-tool ipm-tool--guide" onClick={() => openPanel('guide')} aria-label="Guide" data-tour="tool-guide">
          <Icon name="book" size={22} />
          <span aria-hidden="true">Guide</span>
        </button>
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

      {(confirmHint || hint) && (
        <div className="ipm-dialog" role="dialog" aria-modal="true" aria-labelledby="ipm-hint-title">
          <div className="ipm-dialog__card">
            <h3 id="ipm-hint-title"><Icon name="lightbulb" size={18} /> Hint</h3>
            {hint ? <p>{hint}</p> : <p>A hint costs 2 points from your final score ({5 - s.hints} left). Show one?</p>}
            <div className="ipm-dialog__actions">
              {hint ? (
                <Button onClick={() => setHint(null)}>Got it</Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => setConfirmHint(false)}>No, thanks</Button>
                  <Button icon="lightbulb" onClick={showHint}>Show hint (−2)</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmFinish && !game.ended && (
        <div className="ipm-dialog" role="dialog" aria-modal="true" aria-labelledby="ipm-finish-title">
          <div className="ipm-dialog__card">
            <h3 id="ipm-finish-title">Skip to harvest?</h3>
            <p>The rest of the season plays out with no more actions from you. Pests keep growing; your controls already in place keep working.</p>
            <div className="ipm-dialog__actions">
              <Button variant="secondary" onClick={() => setConfirmFinish(false)}>Keep managing</Button>
              <Button icon="fast-forward" onClick={() => { setConfirmFinish(false); game.finishSeason(); }}>Skip to harvest</Button>
            </div>
          </div>
        </div>
      )}

      {game.ended && game.preview && (showEnd ? (
        <div className="ipm-dialog" role="dialog" aria-modal="true" aria-labelledby="ipm-end-title">
          <div className="ipm-dialog__card ipm-end">
            <h3 id="ipm-end-title"><Icon name="basket" size={20} /> Harvest!</h3>
            <dl className="ipm-end__stats">
              <div><dt>Harvest value</dt><dd>{money(p.currency, game.preview.breakdown.stats.harvestValue)}</dd></div>
              <div><dt>Spent on pest management</dt><dd>{money(p.currency, game.preview.breakdown.stats.spent)}</dd></div>
              <div><dt>Profit</dt><dd>{money(p.currency, game.preview.breakdown.stats.profit)}</dd></div>
              <div><dt>Crop health</dt><dd>{Math.round(game.preview.breakdown.stats.health * 100)}%</dd></div>
              <div><dt>Objectives</dt><dd>{game.preview.breakdown.objectives.filter((o) => o.done).length}/{game.preview.breakdown.objectives.length}</dd></div>
              <div><dt>Expected score</dt><dd>{game.preview.score}%</dd></div>
            </dl>
            {game.preview.breakdown.challenges.length > 0 && (
              <div className="ipm-end__challenges">
                <p><strong>Challenges: ★ {game.preview.breakdown.stars} of {game.preview.breakdown.starsMax}</strong></p>
                <ul>
                  {game.preview.breakdown.challenges.map((c, i) => (
                    <li key={c.id} className={c.done ? 'is-done' : ''} style={{ '--i': i }}>
                      <Icon name={c.done ? 'star' : 'x'} size={15} /> {c.name} {c.done ? '★'.repeat(c.stars) : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-muted">Submit the season: the server replays every action to check the score and the challenges, then shows your season report.</p>
            <div className="ipm-dialog__actions">
              <Button variant="secondary" onClick={() => setShowEnd(false)}>Look at the farm</Button>
              <Button icon="check" onClick={submit} isLoading={submitting} disabled={submitting}>Submit season</Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="ipm-submitbar">
          <span>Season over · expected score {game.preview.score}%</span>
          <Button size="sm" icon="check" onClick={submit} isLoading={submitting} disabled={submitting}>Submit season</Button>
        </div>
      ))}

      <p className="visually-hidden" aria-live="polite">
        Week {Math.floor(s.day / 7) + 1}, day {(s.day % 7) + 1}. {game.speed === 0 ? 'Paused.' : `Playing at ${game.speed} times speed.`}
      </p>
      <p className="ipm-footnote text-muted">
        <Icon name="shield" size={12} /> Pests: {[...new Set(p.plots.flatMap((x) => x.pests.map((q) => q.id)))].length} kinds this season ·{' '}
        {s.identified.length ? `named: ${s.identified.map((id) => PESTS[id].name).join(', ')}` : 'none named yet'}
      </p>
    </div>
  );
}
