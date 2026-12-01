import { useEffect, useRef, useState } from 'react';
import { BENEFICIALS, CROPS, DOSES, OPTIONS, PESTS, PPE_COST, PRODUCTS, TOOL_INFO, controlOptions } from '../../../utils/ipmFarm.js';
import Icon from '../../common/Icon.jsx';
import { sprite } from './farmArt.js';
import { CATEGORY_LABEL, FEEDING_NOTES, IPM_RULES, PEST_LIST, controlsFor, diagnosisChoices } from './ipmGuide.js';
import { visibleCounts } from './useIpmFarm.js';

const money = (c, v) => `${c}${Math.round(v).toLocaleString()}`;

/** A pixel-art sprite as a small crisp image. */
export function SpriteIcon({ name, size = 28, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const img = sprite(name);
    const c = ref.current;
    if (!img || !c) return;
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
  }, [name]);
  return <canvas ref={ref} className="ipm-sprite" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'} />;
}

const harmLabel = (row) => {
  if (row.kind === 'product') {
    const k = row.product.enemyKill;
    return k >= 0.5 ? { text: 'Kills most', tone: 'bad' } : k >= 0.1 ? { text: 'Some harm', tone: 'warn' } : { text: 'Spares them', tone: 'good' };
  }
  const o = row.option;
  if (o.enemies || o.wasps || o.habitat || o.ducks) return { text: 'Adds or helps', tone: 'good' };
  if (o.enemyLoss) return { text: 'Slight harm', tone: 'warn' };
  return { text: 'Safe', tone: 'good' };
};

function resistanceLabel(farm, row) {
  if (row.kind !== 'product') return { text: 'None', tone: 'good' };
  const pr = row.product;
  const s = farm.state;
  if (row.targets.some((t) => s.resistance[`${t}:${pr.moa}`])) return { text: 'Resistant now', tone: 'bad' };
  if (row.targets.some((t) => s.chemStreak[t]?.moa === pr.moa)) return { text: `High: group ${pr.moa} again`, tone: 'bad' };
  return { text: pr.selective ? `Low (group ${pr.moa})` : `Medium (group ${pr.moa})`, tone: pr.selective ? 'good' : 'warn' };
}

function effectText(row) {
  if (row.kind === 'product') {
    const p = row.product;
    return `Kills about ${Math.round(p.kill * 100)}% of its target pests now${p.selective ? '; selective' : '; broad-spectrum'}. Pre-harvest interval ${p.phi} days. Hazard: ${p.hazard}.`;
  }
  return row.option.text;
}

/** Control Options: one row per option for the selected plot and tool, with a green Apply button. */
function ControlOptions({ game, plotId, tool, setTool, onApply }) {
  const { farm } = game;
  const [dose, setDose] = useState('label');
  const [ppe, setPpe] = useState(true);
  const plot = farm.plots.find((x) => x.id === plotId);
  const def = plotId ? farm.plotDef(plotId) : null;
  const tools = ['practice', 'trap', 'bio', 'spray', 'clear'].filter((t) => farm.params.tools.includes(t));
  const shown = tools.includes(tool) ? [tool] : tools;
  const c = farm.params.currency;
  const pestName = (id) => (farm.state.identified.includes(id) ? PESTS[id].name : 'Unknown pest (name it first)');
  // The tutorial points at the first row and its button.
  let firstRow = true;

  return (
    <div className="ipm-options">
      <div className="ipm-chips" role="group" aria-label="Kind of control">
        <button type="button" className={`ipm-chip ${shown.length > 1 ? 'is-on' : ''}`} onClick={() => setTool(null)} aria-pressed={shown.length > 1}>All</button>
        {tools.map((t) => (
          <button key={t} type="button" className={`ipm-chip ${shown.length === 1 && shown[0] === t ? 'is-on' : ''}`} onClick={() => setTool(t)} aria-pressed={shown.length === 1 && shown[0] === t}>
            <Icon name={TOOL_INFO[t].icon} size={14} /> {TOOL_INFO[t].label}
          </button>
        ))}
      </div>
      {!plotId && <p className="ipm-note"><Icon name="info" size={14} /> Choose a plot on the map (or in the list) to see what applies to it.</p>}
      {shown.includes('spray') && (
        <div className="ipm-spray-settings">
          <fieldset>
            <legend>Dose</legend>
            {Object.entries(DOSES).map(([id, d]) => (
              <label key={id} className={`ipm-seg ${dose === id ? 'is-on' : ''}`}>
                <input type="radio" name="ipm-dose" value={id} checked={dose === id} onChange={() => setDose(id)} />
                {d.label}
              </label>
            ))}
          </fieldset>
          <label className="ipm-check">
            <input type="checkbox" checked={ppe} onChange={(e) => setPpe(e.target.checked)} />
            Wear full PPE (+{money(c, PPE_COST)})
          </label>
          <p className="ipm-note ipm-note--warn"><Icon name="alert" size={14} /> Chemicals are the last resort: try a cultural, mechanical or biological control first.</p>
        </div>
      )}
      {shown.map((t) => {
        const rows = controlOptions(farm, plotId, t);
        if (!rows.length) return null;
        return (
          <section key={t} className="ipm-table-wrap" aria-label={TOOL_INFO[t].label}>
            {shown.length > 1 && <h4 className="ipm-table-title"><Icon name={TOOL_INFO[t].icon} size={15} /> {TOOL_INFO[t].label}</h4>}
            <table className="ipm-table">
              <thead>
                <tr><th scope="col">Option</th><th scope="col">Targets</th><th scope="col">Cost</th><th scope="col">Expected effect</th><th scope="col">Beneficials</th><th scope="col">Resistance risk</th><th scope="col"><span className="visually-hidden">Apply</span></th></tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const scope = row.kind === 'option' && row.option.scope === 'farm' ? 'farm' : plotId;
                  const action = row.kind === 'product'
                    ? { action: 'spray', plot: plotId, option: row.id, dose, ppe }
                    : { action: row.option.tool, plot: scope, option: row.id };
                  const reason = !scope ? 'Choose a plot first.' : farm.whyNot(action);
                  const cost = row.kind === 'product' ? farm.sprayCost(row.id, dose, ppe) : row.cost;
                  const harm = harmLabel(row);
                  const risk = resistanceLabel(farm, row);
                  const targets = row.kind === 'option' && row.option.scope === 'farm'
                    ? (row.option.targets.length ? row.option.targets.map((x) => PESTS[x].name).join(', ') : 'Whole farm')
                    : row.targets.length ? row.targets.map(pestName).join(', ') : `None on this ${def ? CROPS[def.crop].name.toLowerCase() : 'plot'}`;
                  const tour = firstRow;
                  firstRow = false;
                  return (
                    <tr key={row.id} className={reason ? 'is-off' : ''} data-tour={tour ? 'option-row' : undefined}>
                      <th scope="row">
                        <span className={`ipm-cat ipm-cat--${row.kind === 'product' ? 'chemical' : row.option.category}`}>{CATEGORY_LABEL[row.kind === 'product' ? 'chemical' : row.option.category]}</span>
                        {row.name}
                      </th>
                      <td data-label="Targets">{targets}</td>
                      <td data-label="Cost">{money(c, cost ?? 0)}</td>
                      <td data-label="Effect" className="ipm-effect">{effectText(row)}</td>
                      <td data-label="Beneficials"><span className={`ipm-tag ipm-tag--${harm.tone}`}>{harm.text}</span></td>
                      <td data-label="Resistance"><span className={`ipm-tag ipm-tag--${risk.tone}`}>{risk.text}</span></td>
                      <td className="ipm-apply-cell">
                        <button
                          type="button"
                          className="ipm-apply"
                          data-tour={tour ? 'apply' : undefined}
                          disabled={Boolean(reason)}
                          onClick={() => onApply(action)}
                          aria-describedby={reason ? `why-${row.id}` : undefined}
                        >
                          {row.kind === 'product' ? 'Spray' : 'Apply'}
                        </button>
                        {reason && <small id={`why-${row.id}`} className="ipm-why">{reason}</small>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
      {plot && plot.effects.some((e) => e.until >= farm.state.day) && (
        <p className="ipm-note"><Icon name="check" size={14} /> Working on this plot now: {[...new Set(plot.effects.filter((e) => e.until >= farm.state.day).map((e) => OPTIONS[e.source]?.name))].join(', ')}.</p>
      )}
    </div>
  );
}

function CountBar({ ratio, et, eil, unit, count }) {
  const max = Math.max(2.2, ratio * 1.1);
  const eilAt = eil / et;
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;
  const status = ratio >= eilAt ? { text: 'Above the EIL: losing money', tone: 'bad' } : ratio >= 1 ? { text: 'At the ET: act now', tone: 'warn' } : ratio >= 0.6 ? { text: 'Rising: scout again soon', tone: 'info' } : { text: 'Below the ET: no action', tone: 'good' };
  return (
    <div className="ipm-count">
      <div className="ipm-count__line">
        <strong>{count}</strong> {unit} <span className={`ipm-tag ipm-tag--${status.tone}`}>{status.text}</span>
      </div>
      <div className="ipm-count__bar" role="img" aria-label={`${count} ${unit}; ET ${et}, EIL ${eil}.`}>
        <span className={`ipm-count__fill ipm-count__fill--${status.tone}`} style={{ width: pct(ratio) }} />
        <span className="ipm-count__mark" style={{ left: pct(1) }} title={`ET ${et}`}><em>ET {et}</em></span>
        <span className="ipm-count__mark ipm-count__mark--eil" style={{ left: pct(eilAt) }} title={`EIL ${eil}`}><em>EIL {eil}</em></span>
      </div>
    </div>
  );
}

function Diagnose({ game, plotId, pestId, onApply }) {
  const def = game.farm.plotDef(plotId);
  const pest = PESTS[pestId];
  const [choice, setChoice] = useState('');
  return (
    <div className="ipm-unknown" data-tour="diagnose">
      <p><strong>Unknown pest found.</strong> Feeding: {FEEDING_NOTES[pest.feeding] ?? pest.feeding}</p>
      <p><span className="ipm-label">Symptoms</span> {pest.symptoms}</p>
      <p><span className="ipm-label">Signs</span> {pest.signs}</p>
      <div className="ipm-diagnose">
        <label>
          <span className="visually-hidden">Name the pest</span>
          <select value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Name the pest…</option>
            {diagnosisChoices(def.crop).filter((x) => !game.state.identified.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        <button type="button" className="ipm-apply" disabled={!choice} onClick={() => onApply({ action: 'diagnose', plot: plotId, option: choice })}>Name it</button>
      </div>
      <small className="text-muted">A wrong name costs 2 points. Counts appear once the pest is named.</small>
    </div>
  );
}

/** Scouting Report: counts per plot against the ET and EIL, and naming unknown pests. */
function ScoutingReport({ game, plotId, onSelectPlot, onApply }) {
  const { farm } = game;
  const day = farm.state.day;
  const plots = farm.params.plots;
  const focus = plotId ? farm.plots.find((x) => x.id === plotId) : null;
  const seen = focus ? visibleCounts(farm, focus) : null;
  return (
    <div className="ipm-report">
      {focus && (
        <section className="ipm-report__focus" data-tour="report">
          {!seen ? (
            <p className="ipm-note"><Icon name="search" size={14} /> Not scouted yet. Choose <strong>Scout</strong> and tap this plot (₱50).</p>
          ) : (
            <>
              <p className="ipm-report__meta">
                Scouted day {seen.day + 1}{day - seen.day > 7 ? <span className="ipm-tag ipm-tag--warn">Old: scout again</span> : null} ·
                crop health {Math.round(seen.health * 100)}% · natural enemies about {seen.enemies}
              </p>
              {seen.pests.filter((x) => x.count > 0 || x.named).length === 0 && <p className="ipm-note"><Icon name="check" size={14} /> No pests found.</p>}
              {seen.pests.map((x) => {
                const pest = PESTS[x.id];
                if (!x.named) return x.count > 0 ? <Diagnose key={x.id} game={game} plotId={plotId} pestId={x.id} onApply={onApply} /> : null;
                return (
                  <div key={x.id} className="ipm-pest-row">
                    <SpriteIcon name={pest.sprite} />
                    <div>
                      <strong>{pest.name}</strong> <em className="text-muted">{pest.sci}</em>
                      <CountBar ratio={x.ratio} et={pest.et} eil={pest.eil} unit={pest.unit} count={x.count} />
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}
      <table className="ipm-table ipm-table--compact">
        <caption className="visually-hidden">Every plot</caption>
        <thead><tr><th scope="col">Plot</th><th scope="col">Last scouted</th><th scope="col">Highest count / ET</th></tr></thead>
        <tbody>
          {plots.map((def) => {
            const live = farm.plots[def.index];
            const v = visibleCounts(farm, live);
            const named = v?.pests.filter((x) => x.named) ?? [];
            const worst = named.sort((a, b) => b.ratio - a.ratio)[0];
            const unknown = v?.pests.some((x) => !x.named && x.count > 0);
            return (
              <tr key={def.id} className={def.id === plotId ? 'is-selected' : ''}>
                <th scope="row"><button type="button" className="ipm-linkbtn" onClick={() => onSelectPlot(def.id)}>{def.name}</button></th>
                <td data-label="Last scouted">{v ? `Day ${v.day + 1}${day - v.day > 7 ? ' (old)' : ''}` : 'Never'}</td>
                <td data-label="Highest / ET">
                  {worst ? <span className={`ipm-tag ipm-tag--${worst.ratio >= PESTS[worst.id].eil / PESTS[worst.id].et ? 'bad' : worst.ratio >= 1 ? 'warn' : 'good'}`}>{PESTS[worst.id].name}: {Math.round(worst.ratio * 100)}%</span> : v ? '—' : ''}
                  {unknown && <span className="ipm-tag ipm-tag--info">Unknown pest</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Season Plan: preventive practices, set before the first day ends. */
function SeasonPlan({ game, onApply }) {
  const { farm } = game;
  const s = farm.state;
  const c = farm.params.currency;
  const options = farm.params.options.filter((id) => OPTIONS[id].tool === 'plan');
  const locked = s.started;
  return (
    <div className="ipm-plan">
      <p className="ipm-note">
        <Icon name="shield" size={14} /> Prevention first (Lesson 3).{' '}
        {locked ? 'The plan was locked when the season started.' : 'Add practices now: the plan locks at the end of day 1.'}
      </p>
      {options.map((id) => {
        const o = OPTIONS[id];
        const targets = o.scope === 'farm' ? [{ id: 'farm', name: 'Whole farm' }] : farm.params.plots.filter((x) => !o.crops || o.crops.includes(x.crop));
        return (
          <article key={id} className="ipm-plan__item">
            <header>
              <span className={`ipm-cat ipm-cat--${o.category}`}>{CATEGORY_LABEL[o.category]}</span>
              <strong>{o.name}</strong> <span className="text-muted">{money(c, o.cost)}{o.scope === 'plot' ? ' per plot' : ''}</span>
            </header>
            <p>{o.text}</p>
            <div className="ipm-plan__targets">
              {targets.map((x) => {
                const key = `${id}:${x.id}`;
                const done = s.planned.includes(key);
                const action = { action: 'plan', plot: x.id, option: id };
                const reason = done ? null : farm.whyNot(action);
                return (
                  <button key={x.id} type="button" className={`ipm-plan__btn ${done ? 'is-done' : ''}`} disabled={done || Boolean(reason)} onClick={() => onApply(action)} title={reason ?? undefined}>
                    <Icon name={done ? 'check' : 'plus'} size={14} /> {x.name}
                  </button>
                );
              })}
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** The in-game encyclopedia, from the lessons. */
function Guide() {
  return (
    <div className="ipm-guide">
      <section>
        <h4>IPM rules in this game</h4>
        <ul className="ipm-rules">{IPM_RULES.map((r) => <li key={r.title}><strong>{r.title}.</strong> {r.text}</li>)}</ul>
      </section>
      <section>
        <h4>Pests</h4>
        {PEST_LIST.map((p) => {
          const ctl = controlsFor(p.id);
          return (
            <details key={p.id} className="ipm-guide__item">
              <summary><SpriteIcon name={p.sprite} /> <strong>{p.name}</strong> <em className="text-muted">{p.sci}</em></summary>
              <p><span className="ipm-label">Crops</span> {p.crops.map((x) => CROPS[x].name).join(', ')} · <span className="ipm-label">Feeding</span> {p.feeding}</p>
              <p><span className="ipm-label">Symptoms</span> {p.symptoms}</p>
              <p><span className="ipm-label">Signs</span> {p.signs}</p>
              <p><span className="ipm-label">Thresholds</span> ET {p.et}, EIL {p.eil} {p.unit} (teaching values: real thresholds come from local recommendations).</p>
              <p><span className="ipm-label">Non-chemical</span> {ctl.options.map((o) => o.name).join('; ')}.</p>
              <p><span className="ipm-label">Pesticides</span> {ctl.products.map((o) => `${o.name}${o.selective ? ' (selective)' : ' (broad-spectrum)'}`).join('; ')}.</p>
            </details>
          );
        })}
      </section>
      <section>
        <h4>Beneficials</h4>
        {Object.entries(BENEFICIALS).map(([id, b]) => (
          <p key={id} className="ipm-guide__friend">
            <SpriteIcon name={{ spiders: 'spider', wasps: 'wasp', ducks: 'duck', frogs: 'frog', pollinators: 'bee' }[id]} />
            <span><strong>{b.name}.</strong> {b.role}</span>
          </p>
        ))}
      </section>
      <section>
        <h4>Pesticides and modes of action</h4>
        <ul className="ipm-rules">
          {Object.values(PRODUCTS).map((p) => (
            <li key={p.name}><strong>{p.name}</strong>: {p.group}, IRAC group {p.moa}; {p.selective ? 'selective' : 'broad-spectrum'}; hazard {p.hazard}; PHI {p.phi} days.</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export const PANEL_TABS = [
  { id: 'options', label: 'Control Options', icon: 'layers' },
  { id: 'report', label: 'Scouting Report', icon: 'clipboard' },
  { id: 'plan', label: 'Season Plan', icon: 'list' },
  { id: 'guide', label: 'Guide', icon: 'book' },
];

/**
 * The management panel: beside the map on wide screens, a bottom sheet on
 * phones (half or full height: drag the handle, or tap it), and a side sheet
 * in phone landscape. The header and the tab row never shrink: only the body
 * scrolls, so the tabs are always fully visible.
 */
export default function FarmPanel({ game, open, tab, setTab, plotId, tool, setTool, onApply, onSelectPlot, onClose, quietFocus = false }) {
  const { farm } = game;
  const def = plotId ? farm.plotDef(plotId) : null;
  const live = plotId ? farm.plots.find((x) => x.id === plotId) : null;
  const tabs = PANEL_TABS.filter((t) => t.id !== 'plan' || farm.params.seasonPlan);
  const headingRef = useRef(null);
  const [sheet, setSheet] = useState('half');
  const [dragY, setDragY] = useState(0);
  const drag = useRef(null);
  useEffect(() => {
    if (open && !quietFocus) headingRef.current?.focus({ preventScroll: true });
  }, [open, plotId, tab, quietFocus]);
  if (!open) return null;

  // The sheet handle: drag up for full height, down for half (or to close from half); a tap toggles.
  const onDown = (e) => {
    drag.current = { y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    if (Math.abs(dy) > 6) drag.current.moved = true;
    setDragY(dy);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    const dy = dragY;
    setDragY(0);
    if (!d) return;
    if (!d.moved) setSheet((v) => (v === 'full' ? 'half' : 'full'));
    else if (dy < -60) setSheet('full');
    else if (dy > 60) {
      if (sheet === 'full') setSheet('half');
      else onClose();
    }
  };

  return (
    <aside className={`ipm-panel is-${sheet}`} aria-label="Farm management panel" style={dragY ? { transform: `translateY(${Math.max(-200, dragY)}px)`, transition: 'none' } : undefined}>
      <button
        type="button"
        className="ipm-panel__grip"
        aria-label={sheet === 'full' ? 'Make the panel smaller' : 'Make the panel full height'}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { drag.current = null; setDragY(0); }}
      >
        <span aria-hidden="true" />
      </button>
      <header className="ipm-panel__head">
        <div className="ipm-panel__title">
          <h3 ref={headingRef} tabIndex={-1}>{def ? def.name : 'The farm'}</h3>
          {def && <p>{CROPS[def.crop].name} · health {Math.round(live.health * 100)}% · {live.lastScout >= 0 ? `scouted day ${live.lastScout + 1}` : 'not scouted'}</p>}
        </div>
        <button type="button" className="ipm-icon-btn" onClick={onClose} aria-label="Close the panel"><Icon name="x" size={18} /></button>
      </header>
      <div className="ipm-tabs" role="tablist" aria-label="Panel" data-tour="tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`ipm-tab-${t.id}`}
            data-tour={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="ipm-tabpanel"
            className={`ipm-tab ${tab === t.id ? 'is-on' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <Icon name={t.icon} size={15} /> <span>{t.label}</span>
          </button>
        ))}
      </div>
      <div className="ipm-panel__body" role="tabpanel" id="ipm-tabpanel" aria-labelledby={`ipm-tab-${tab}`}>
        {tab === 'options' && <ControlOptions game={game} plotId={plotId} tool={tool} setTool={setTool} onApply={onApply} />}
        {tab === 'report' && <ScoutingReport game={game} plotId={plotId} onSelectPlot={onSelectPlot} onApply={onApply} />}
        {tab === 'plan' && <SeasonPlan game={game} onApply={onApply} />}
        {tab === 'guide' && <Guide />}
      </div>
    </aside>
  );
}
