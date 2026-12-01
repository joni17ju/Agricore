import { useCallback, useEffect, useMemo, useState } from 'react';
import { CROPS, PESTS, TOOLS, TOOL_INFO } from '../../../utils/ipmFarm.js';
import { PASSING_SCORE } from '../../../constants/rules.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { useMissionSound } from '../sound/MissionSound.jsx';
import FarmMap from './FarmMap.jsx';
import FarmPanel, { SpriteIcon } from './FarmPanel.jsx';
import { nextHint, previewSeed, useIpmFarm } from './useIpmFarm.js';
import './ipmfarm.css';

const money = (c, v) => `${v < 0 ? '−' : ''}${c}${Math.abs(Math.round(v)).toLocaleString()}`;

const TUTORIAL = [
  { id: 'scout-tool', text: 'Welcome, farm manager! It is Week 1, Day 1 and the clock is paused. IPM starts with looking: press Scout in the toolbar.', target: 'tool-scout' },
  { id: 'scout-plot', text: 'Now tap a plot on the map (or pick it in the plot list under the map) to scout it. Each trip costs ₱50.', target: 'map' },
  { id: 'diagnose', text: 'The Scouting Report shows what you found. A pest you have not named shows only its symptoms and signs: name it from the feeding damage (Lesson 1). Counts appear once it is named.', target: 'panel' },
  { id: 'threshold', text: 'Compare each count with the action threshold (ET). Below the ET, do nothing: control would cost more than it saves. Scout the other plots too.', target: 'map' },
  { id: 'play', text: 'Press Play to let the days pass. Scout every plot each week. When a count reaches the ET, open Control Options and pick the least-toxic control that works. Stuck? Hint helps, for 2 points.', target: 'clock' },
];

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

/** The HUD along the top: time, money, crop, pests, beneficials, environment and the farm rating. */
function Hud({ game, onHint, tutorialTarget, onFinishEarly }) {
  const { farm, state: s, last, params: p, speed, setSpeed, step, pressure, rating, environment } = game;
  const week = Math.min(p.weeks, Math.floor(s.day / 7) + 1);
  const day = (s.day % 7) + 1;
  const outlook = farm.plots.reduce((sum, x) => sum + CROPS[x.crop].yield * CROPS[x.crop].price * x.health, 0);
  const pr = pressure.ratio;
  const level = pr === null ? { text: 'Unknown', tone: 'info', pct: 0 } : pr >= 1 ? { text: 'High', tone: 'bad', pct: Math.min(100, pr * 50) } : pr >= 0.6 ? { text: 'Medium', tone: 'warn', pct: pr * 50 } : { text: 'Low', tone: 'good', pct: pr * 50 };
  const health = Math.round(last.health * 100);
  return (
    <div className="ipm-hud" role="group" aria-label="Farm status">
      <div className={`ipm-box ipm-box--clock ${tutorialTarget === 'clock' ? 'is-highlight' : ''}`}>
        <span className="ipm-box__label">Week {week} of {p.weeks}</span>
        <strong className="ipm-box__value">Day {day}{game.farm.isRainy() ? ' · rain' : ''}</strong>
        <div className="ipm-speed" role="group" aria-label="Game speed">
          <button type="button" className={speed === 0 ? 'is-on' : ''} onClick={() => setSpeed(0)} aria-pressed={speed === 0} aria-label="Pause"><Icon name="pause" size={15} /></button>
          <button type="button" className={speed === 1 ? 'is-on' : ''} onClick={() => setSpeed(1)} aria-pressed={speed === 1} aria-label="Play at normal speed"><Icon name="play" size={14} /></button>
          <button type="button" className={speed === 2 ? 'is-on' : ''} onClick={() => setSpeed(2)} aria-pressed={speed === 2} aria-label="Play at double speed">2×</button>
          <button type="button" className={speed === 4 ? 'is-on' : ''} onClick={() => setSpeed(4)} aria-pressed={speed === 4} aria-label="Play at four times speed">4×</button>
          <button type="button" onClick={step} aria-label="Next day" title="Next day (N)"><Icon name="fast-forward" size={14} /></button>
        </div>
        <button type="button" className="ipm-linkbtn ipm-box__more" onClick={onFinishEarly}>Skip to harvest</button>
      </div>
      <div className="ipm-box">
        <span className="ipm-box__label"><Icon name="coins" size={13} /> Budget</span>
        <strong className={`ipm-box__value ${s.money < p.budget * 0.15 ? 'is-bad' : ''}`}>{money(p.currency, s.money)}</strong>
        <small>spent {money(p.currency, s.spent)}</small>
      </div>
      <div className="ipm-box">
        <span className="ipm-box__label"><Icon name="sprout" size={13} /> Crop health</span>
        <strong className={`ipm-box__value ${health < 85 ? 'is-bad' : ''}`}>{health}%</strong>
        <Meter value={health} tone={health >= 90 ? 'good' : health >= 75 ? 'warn' : 'bad'} />
        <small>harvest ≈ {money(p.currency, outlook)}</small>
      </div>
      <div className="ipm-box">
        <span className="ipm-box__label"><Icon name="bug" size={13} /> Pest pressure</span>
        <strong className={`ipm-box__value is-${level.tone}`}>{level.text}</strong>
        <Meter value={level.pct} tone={level.tone} />
        <small>{pressure.fresh}/{pressure.total} plots scouted this week</small>
      </div>
      <div className="ipm-box">
        <span className="ipm-box__label"><SpriteIcon name="ladybug" size={13} /> Beneficials</span>
        <strong className="ipm-box__value">{Math.round(last.enemies * 100)}%</strong>
        <Meter value={last.enemies * 100} tone={last.enemies >= 0.6 ? 'good' : last.enemies >= 0.35 ? 'warn' : 'bad'} />
        <small>natural enemies</small>
      </div>
      <div className="ipm-box">
        <span className="ipm-box__label"><Icon name="leaf" size={13} /> Environment</span>
        <strong className="ipm-box__value">{environment}</strong>
        <small className="ipm-env">water {Math.round(last.water)} · soil {Math.round(last.soil)} · bees {Math.round(last.pollinators)}</small>
      </div>
      <div className="ipm-box ipm-box--rating">
        <span className="ipm-box__label"><Icon name="award" size={13} /> Farm rating</span>
        <strong className="ipm-box__value">{rating}</strong>
        <Stars value={rating} />
      </div>
      <button type="button" className="ipm-box ipm-box--hint" onClick={onHint} disabled={s.hints >= 5}>
        <Icon name="lightbulb" size={18} />
        <span>Hint</span>
        <small>−2 points · {5 - s.hints} left</small>
      </button>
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
  const sound = useMissionSound();
  const [ownSeed] = useState(previewSeed);
  const [started, setStarted] = useState(Boolean(resume));
  const game = useIpmFarm({ scenarioData: data, seed: seed ?? ownSeed, resume, autosave, started });
  const { farm, params: p, state: s } = game;
  const [tool, setTool] = useState(null);
  const [plotId, setPlotId] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tab, setTab] = useState(p.seasonPlan && !s.started ? 'plan' : 'options');
  const [tutorial, setTutorial] = useState(p.tutorial && !game.resumed ? 0 : -1);
  const [hint, setHint] = useState(null);
  const [confirmHint, setConfirmHint] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [showEnd, setShowEnd] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // Open on wide screens; on phones it would cover the map, so it starts folded.
  const [checklistOpen, setChecklistOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 860);

  const step = TUTORIAL[tutorial] ?? null;
  const scouts = farm.log.filter((a) => a.action === 'scout').length;
  // The tutorial moves on when the student does what it asks.
  useEffect(() => {
    if (!step) return;
    const next = () => setTutorial((t) => t + 1);
    if (step.id === 'scout-tool' && tool === 'scout') next();
    else if (step.id === 'scout-plot' && scouts >= 1) next();
    else if (step.id === 'diagnose' && (s.identified.length >= 1 || s.misdiagnoses >= 1)) next();
    else if (step.id === 'threshold' && scouts >= p.plots.length) next();
    // Once the season is playing (from step 4 on), the tutorial has done its job.
    else if ((step.id === 'play' || step.id === 'threshold') && game.speed > 0) setTutorial(-1);
  }, [step, tool, scouts, s.identified.length, s.misdiagnoses, p.plots.length, game.speed]);

  const openPanel = useCallback((nextTab, id = plotId) => {
    setTab(nextTab);
    if (id !== undefined) setPlotId(id);
    setPanelOpen(true);
  }, [plotId]);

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
    if (next && next !== 'scout') openPanel('options');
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

  // Keyboard: 1–6 tools, Space pause/play, N next day, H hint, G guide, Escape closes the panel.
  useEffect(() => {
    if (!started) return undefined;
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

  const objectivesDone = game.objectives.filter((o) => o.done).length;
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
              <li>Pause or speed up the days (Space, or the clock buttons). The season ends at harvest; then submit it. Pass mark {PASSING_SCORE}%.</li>
            </ol>
          </section>
          <section>
            <h3><Icon name="target" size={16} /> Objectives</h3>
            <ul className="ipm-objectives">{game.objectives.map((o) => <li key={o.id}><Icon name="target" size={14} /> {o.text}</li>)}</ul>
            <p className="text-muted ipm-keys">Keyboard: 1–6 tools, arrows and Enter on the map, Space pause, N next day, G guide, H hint.</p>
          </section>
        </div>
        <Button size="lg" icon="play" onClick={() => { sound.click(); setStarted(true); if (p.seasonPlan) openPanel('plan', null); }}>Start the season</Button>
      </div>
    );
  }

  const highlight = step?.target;
  return (
    <div className={`ipm-game ${panelOpen ? 'has-panel' : ''}`}>
      <Hud game={game} onHint={() => setConfirmHint(true)} tutorialTarget={highlight} onFinishEarly={() => setConfirmFinish(true)} />

      <div className="ipm-stage">
        <div className={`ipm-field ${highlight === 'map' ? 'is-highlight' : ''}`}>
          <FarmMap game={game} selected={plotId} onPick={pick} label={mapLabel} highlightPlot={step?.id === 'scout-plot' ? p.plots[0]?.id : null} />

          <section className={`ipm-checklist ${checklistOpen ? '' : 'is-closed'}`} aria-label="Objectives">
            <button type="button" className="ipm-checklist__toggle" onClick={() => setChecklistOpen((v) => !v)} aria-expanded={checklistOpen}>
              <Icon name="target" size={14} /> Objectives {objectivesDone}/{game.objectives.length}
              <Icon name={checklistOpen ? 'chevron-up' : 'chevron-down'} size={14} />
            </button>
            {checklistOpen && (
              <ul>
                {game.objectives.map((o) => (
                  <li key={o.id} className={o.done ? 'is-done' : ''}>
                    <Icon name={o.done ? 'check-circle' : 'target'} size={14} />
                    <span>{o.text}<span className="visually-hidden">{o.done ? ' (done)' : ' (not yet)'}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="ipm-toolbar" role="toolbar" aria-label="Tools">
            {TOOLS.filter((t) => p.tools.includes(t)).map((t, i) => (
              <button
                key={t}
                type="button"
                className={`ipm-tool ${tool === t ? 'is-on' : ''} ${highlight === `tool-${t}` ? 'is-highlight' : ''} ipm-tool--${t}`}
                onClick={() => chooseTool(t)}
                aria-pressed={tool === t}
                disabled={game.ended}
              >
                <Icon name={TOOL_INFO[t].icon} size={22} />
                <span>{TOOL_INFO[t].label}</span>
                <kbd aria-hidden="true">{i + 1}</kbd>
              </button>
            ))}
            {p.seasonPlan && (
              <button type="button" className="ipm-tool ipm-tool--plan" onClick={() => openPanel('plan')}>
                <Icon name="list" size={22} />
                <span>Season Plan</span>
              </button>
            )}
            <button type="button" className="ipm-tool ipm-tool--guide" onClick={() => openPanel('guide')}>
              <Icon name="book" size={22} />
              <span>Guide</span>
            </button>
          </div>

          <div className="ipm-toasts" aria-live="polite">
            {game.toasts.map((t) => (
              <p key={t.id} className={`ipm-toast ipm-toast--${t.tone}`}>
                <Icon name={t.tone === 'error' ? 'alert' : t.tone === 'warn' ? 'alert' : t.tone === 'ok' ? 'check-circle' : 'info'} size={15} /> {t.text}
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

      {step && (
        <div className={`ipm-tutorial ipm-tutorial--${step.target}`} role="dialog" aria-label="Tutorial">
          <p><strong>Tutorial {tutorial + 1}/{TUTORIAL.length}.</strong> {step.text}</p>
          <div>
            <button type="button" className="ipm-linkbtn" onClick={() => setTutorial(-1)}>Skip tutorial</button>
            {step.id === 'threshold' && <Button size="sm" onClick={() => setTutorial((t) => t + 1)}>Next</Button>}
          </div>
        </div>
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
            <p className="text-muted">Submit the season: the server replays every action to check the score, then shows your season report.</p>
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
