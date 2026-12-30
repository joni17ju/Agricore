import { useEffect, useRef, useState } from 'react';
import { CROPS, DOSES, OPTIONS, PESTS, PPE_COST, PRODUCTS, SCOUT_COST, controlOptions } from '../../../utils/ipmFarm.js';
import { pestWords } from '../../../utils/ipmFarmText.js';
import Icon from '../../common/Icon.jsx';
import { useEditMarks } from '../edit/editMode.js';
import { sprite } from './farmArt.js';
import { PEST_LIST, controlsFor } from './ipmGuide.js';
import PixelIcon from './PixelIcon.jsx';
import { CONTROL_TEXT, EASY_RULES, HEADINGS, HELPER_TEXT, KIND, PEST_TEXT, SAFETY, TOOL_TEXT, controlInfo } from './ipmText.js';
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

/** The kind of control as a coloured badge with an icon and a word (never colour alone). */
export function KindBadge({ kind }) {
  const k = KIND[kind] ?? KIND.prevent;
  return <span className={`ipm-kind ipm-kind--${kind}`}><PixelIcon name={k.icon} size={14} /> {k.label}</span>;
}

/** Good, Careful or Risky for helpful insects and the environment: an icon, a word and a colour. */
export function SafetyBadge({ safety, long = false }) {
  const v = SAFETY[safety] ?? SAFETY.good;
  return (
    <span className={`ipm-safety ipm-safety--${safety}`} title={v.long}>
      <PixelIcon name={safety === 'good' ? 'leaf' : safety === 'careful' ? 'careful' : 'risky'} size={14} /> {long ? `${v.label}: ${v.long}` : v.label}
    </span>
  );
}

/** The words of a control in this level: the usual ones, with the changes made in the mission content editor. */
const withWords = (info, data, id) => ({ ...info, ...data?.farm?.words?.controls?.[id] });

/** The three easy lines of a control: what it does, good for, watch out. */
export function ThreeLines({ info, id }) {
  const ed = useEditMarks();
  const at = `farm.words.controls.${id}`;
  return (
    <dl className="ipm-three">
      <div><dt>What it does</dt><dd {...ed(`${at}.does`)}>{info.does}</dd></div>
      {info.goodFor && <div><dt>Good for</dt><dd {...ed(`${at}.goodFor`)}>{info.goodFor}</dd></div>}
      {info.watch && <div><dt>Watch out</dt><dd {...ed(`${at}.watch`)}>{info.watch}</dd></div>}
    </dl>
  );
}

function resistanceLabel(farm, row) {
  if (row.kind !== 'product') return { text: 'No', tone: 'good' };
  const pr = row.product;
  const s = farm.state;
  if (row.targets.some((t) => s.resistance[`${t}:${pr.moa}`])) return { text: 'Yes: pests resist it now', tone: 'bad' };
  if (row.targets.some((t) => s.chemStreak[t]?.moa === pr.moa)) return { text: `High: type ${pr.moa} again`, tone: 'bad' };
  return { text: pr.selective ? `Low (type ${pr.moa})` : `Medium (type ${pr.moa})`, tone: pr.selective ? 'good' : 'warn' };
}

/** Control Options: one card or row per option for the selected plot and tool, with an Apply button. */
function ControlOptions({ game, data, plotId, tool, setTool, onApply }) {
  const { farm } = game;
  const [dose, setDose] = useState('label');
  const [ppe, setPpe] = useState(true);
  const plot = farm.plots.find((x) => x.id === plotId);
  const def = plotId ? farm.plotDef(plotId) : null;
  const tools = ['practice', 'trap', 'bio', 'spray', 'clear'].filter((t) => farm.params.tools.includes(t));
  const shown = tools.includes(tool) ? [tool] : tools;
  const c = farm.params.currency;
  // The tutorial points at the first row and its button.
  let firstRow = true;

  return (
    <div className="ipm-options">
      <div className="ipm-chips" role="group" aria-label="Kind of control">
        <button type="button" className={`ipm-chip ${shown.length > 1 ? 'is-on' : ''}`} onClick={() => setTool(null)} aria-pressed={shown.length > 1}>All</button>
        {tools.map((t) => (
          <button key={t} type="button" className={`ipm-chip ${shown.length === 1 && shown[0] === t ? 'is-on' : ''}`} onClick={() => setTool(t)} aria-pressed={shown.length === 1 && shown[0] === t} title={TOOL_TEXT[t].tip}>
            <PixelIcon name={TOOL_TEXT[t].icon} size={18} /> {TOOL_TEXT[t].label}
          </button>
        ))}
      </div>
      {!plotId && <p className="ipm-note"><Icon name="info" size={14} /> Choose a plot on the map (or in the list) to see what works on it.</p>}
      {shown.includes('spray') && (
        <div className="ipm-spray-settings">
          <fieldset>
            <legend>Dose</legend>
            {Object.entries(DOSES).map(([id, d]) => (
              <label key={id} className={`ipm-seg ${dose === id ? 'is-on' : ''}`}>
                <input type="radio" name="ipm-dose" value={id} checked={dose === id} onChange={() => setDose(id)} />
                {{ low: 'Less than the label', label: 'Label dose (right)', high: 'More than the label' }[id] ?? d.label}
              </label>
            ))}
          </fieldset>
          <label className="ipm-check">
            <input type="checkbox" checked={ppe} onChange={(e) => setPpe(e.target.checked)} />
            <PixelIcon name="ppe" size={20} /> Wear full protective gear (PPE) (+{money(c, PPE_COST)})
          </label>
          <p className="ipm-note ipm-note--warn"><Icon name="alert" size={14} /> Spray last. Try a practice, trap or helper first.</p>
        </div>
      )}
      {shown.map((t) => {
        const rows = controlOptions(farm, plotId, t);
        if (!rows.length) return null;
        return (
          <section key={t} className="ipm-table-wrap" aria-label={TOOL_TEXT[t].label}>
            {shown.length > 1 && <h4 className="ipm-table-title"><PixelIcon name={TOOL_TEXT[t].icon} size={18} /> {TOOL_TEXT[t].label}</h4>}
            <table className="ipm-table ipm-table--options">
              <thead>
                <tr>
                  <th scope="col">{HEADINGS.option}</th>
                  <th scope="col">Details</th>
                  <th scope="col">{HEADINGS.helpers}</th>
                  <th scope="col">{HEADINGS.resistance}</th>
                  <th scope="col"><span className="visually-hidden">Apply</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const info = withWords(controlInfo(row), data, row.id);
                  const scope = row.kind === 'option' && row.option.scope === 'farm' ? 'farm' : plotId;
                  const action = row.kind === 'product'
                    ? { action: 'spray', plot: plotId, option: row.id, dose, ppe }
                    : { action: row.option.tool, plot: scope, option: row.id };
                  const reason = !scope ? 'Choose a plot first.' : farm.whyNot(action);
                  const cost = row.kind === 'product' ? farm.sprayCost(row.id, dose, ppe) : row.cost;
                  const risk = resistanceLabel(farm, row);
                  const targets = row.kind === 'option' && row.option.scope === 'farm'
                    ? (row.option.targets.length ? row.option.targets.map((x) => PESTS[x].name).join(', ') : 'Whole farm')
                    : row.targets.length ? row.targets.map((x) => PESTS[x].name).join(', ') : `No pest of this ${def ? CROPS[def.crop].name.toLowerCase() : 'plot'}`;
                  const tour = firstRow;
                  firstRow = false;
                  return (
                    <tr key={row.id} className={reason ? 'is-off' : ''} data-tour={tour ? 'option-row' : undefined}>
                      <th scope="row">
                        <span className="ipm-opt">
                          <PixelIcon name={info.icon} size={32} className="ipm-opt__icon" />
                          <span className="ipm-opt__text">
                            <KindBadge kind={info.kind} />
                            <strong>{info.name}</strong>
                            <small>{money(c, cost ?? 0)} · {HEADINGS.targets}: {targets}</small>
                            {info.group && <small>{info.group}</small>}
                          </span>
                        </span>
                      </th>
                      <td data-label={HEADINGS.what} className="ipm-effect"><ThreeLines info={info} id={row.id} /></td>
                      <td data-label={HEADINGS.helpers}><SafetyBadge safety={info.safety} /></td>
                      <td data-label={HEADINGS.resistance}><span className={`ipm-tag ipm-tag--${risk.tone}`}>{risk.text}</span></td>
                      <td className="ipm-apply-cell">
                        <button
                          type="button"
                          className="ipm-apply"
                          data-tour={tour ? 'apply' : undefined}
                          disabled={Boolean(reason)}
                          onClick={() => onApply(action)}
                          aria-describedby={reason ? `why-${row.id}` : undefined}
                          aria-label={`${row.kind === 'product' ? 'Spray' : 'Apply'} ${info.name}`}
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
        <p className="ipm-note"><Icon name="check" size={14} /> Working on this plot now: {[...new Set(plot.effects.filter((e) => e.until >= farm.state.day).map((e) => CONTROL_TEXT[e.source]?.name ?? OPTIONS[e.source]?.name))].join(', ')}.</p>
      )}
    </div>
  );
}

function CountBar({ ratio, et, eil, unit, count }) {
  const max = Math.max(2.2, ratio * 1.1);
  const eilAt = eil / et;
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;
  const status = ratio >= eilAt ? { text: 'Past the money-loss line: losing money', tone: 'bad' } : ratio >= 1 ? { text: 'At the action line: act now', tone: 'warn' } : ratio >= 0.6 ? { text: 'Rising: scout again soon', tone: 'info' } : { text: 'Below the action line: no need to act', tone: 'good' };
  return (
    <div className="ipm-count">
      <div className="ipm-count__line">
        <strong>{count}</strong> {unit} <span className={`ipm-tag ipm-tag--${status.tone}`}>{status.text}</span>
      </div>
      <div className="ipm-count__bar" role="img" aria-label={`${count} ${unit}; action line (ET) ${et}, money-loss line (EIL) ${eil}.`}>
        <span className={`ipm-count__fill ipm-count__fill--${status.tone}`} style={{ width: pct(ratio) }} />
        <span className="ipm-count__mark" style={{ left: pct(1) }} title={`Action line (ET) ${et}`}><em>ET {et}</em></span>
        <span className="ipm-count__mark ipm-count__mark--eil" style={{ left: pct(eilAt) }} title={`Money-loss line (EIL) ${eil}`}><em>EIL {eil}</em></span>
      </div>
    </div>
  );
}

/** One pest found by scouting: its picture, name, count against the lines, and what to look for. */
function PestFound({ id, count, ratio, data }) {
  const pest = PESTS[id];
  const t = PEST_TEXT[id] ? pestWords(data, id) : null;
  return (
    <div className="ipm-pest-row">
      <SpriteIcon name={pest.sprite} size={34} label={pest.name} />
      <div>
        <strong>{pest.name}</strong> <em className="text-muted">{pest.sci}</em>
        <CountBar ratio={ratio} et={pest.et} eil={pest.eil} unit={pest.unit} count={count} />
        {t && (
          <dl className="ipm-three ipm-three--pest">
            <div><dt>What it is</dt><dd>{t.what}</dd></div>
            <div><dt>What it eats</dt><dd>{t.eats}</dd></div>
            <div><dt>Signs</dt><dd>{t.signs}</dd></div>
          </dl>
        )}
      </div>
    </div>
  );
}

/** Scouting Report: every pest found on a plot, with its count against the action line (ET). */
function ScoutingReport({ game, data, plotId, onSelectPlot }) {
  const { farm } = game;
  const day = farm.state.day;
  const plots = farm.params.plots;
  const focus = plotId ? farm.plots.find((x) => x.id === plotId) : null;
  const seen = focus ? visibleCounts(farm, focus) : null;
  const c = farm.params.currency;
  const left = farm.plots.filter((x) => x.lastScout !== day).length;
  return (
    <div className="ipm-report">
      {!game.ended && (
        <button type="button" className="ipm-apply ipm-scoutall" onClick={() => game.scoutAll()} disabled={left === 0}>
          <PixelIcon name="scout" size={18} /> Scout all plots ({c}{SCOUT_COST} each){left === 0 ? ': done today' : ''}
        </button>
      )}
      {focus && (
        <section className="ipm-report__focus" data-tour="report">
          {!seen ? (
            <p className="ipm-note"><Icon name="search" size={14} /> <span>Not scouted yet. Choose <strong>Scout</strong> and tap this plot ({c}{SCOUT_COST}).</span></p>
          ) : (
            <>
              <p className="ipm-report__meta">
                Scouted day {seen.day + 1}{day - seen.day > 7 ? <span className="ipm-tag ipm-tag--warn">Old: scout again</span> : null} ·
                crop health {Math.round(seen.health * 100)}% · helpful insects about {seen.enemies}
              </p>
              {seen.pests.filter((x) => x.count > 0).length === 0 && <p className="ipm-note"><Icon name="check" size={14} /> No pests found.</p>}
              {seen.pests.filter((x) => x.count > 0).map((x) => <PestFound key={x.id} {...x} data={data} />)}
            </>
          )}
        </section>
      )}
      <table className="ipm-table ipm-table--compact">
        <caption className="visually-hidden">Every plot</caption>
        <thead><tr><th scope="col">Plot</th><th scope="col">Last scouted</th><th scope="col">Highest count / action line</th></tr></thead>
        <tbody>
          {plots.map((d) => {
            const live = farm.plots[d.index];
            const v = visibleCounts(farm, live);
            const worst = (v?.pests ?? []).filter((x) => x.count > 0).sort((p1, p2) => p2.ratio - p1.ratio)[0];
            return (
              <tr key={d.id} className={d.id === plotId ? 'is-selected' : ''}>
                <th scope="row"><button type="button" className="ipm-linkbtn" onClick={() => onSelectPlot(d.id)}>{d.name}</button></th>
                <td data-label="Last scouted">{v ? `Day ${v.day + 1}${day - v.day > 7 ? ' (old)' : ''}` : 'Never'}</td>
                <td data-label="Highest / line">
                  {worst ? <span className={`ipm-tag ipm-tag--${worst.ratio >= PESTS[worst.id].eil / PESTS[worst.id].et ? 'bad' : worst.ratio >= 1 ? 'warn' : 'good'}`}>{PESTS[worst.id].name}: {Math.round(worst.ratio * 100)}%</span> : v ? 'No pests' : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Season Plan: prevention, set before the first day ends. */
function SeasonPlan({ game, data, onApply }) {
  const { farm } = game;
  const s = farm.state;
  const c = farm.params.currency;
  const options = farm.params.options.filter((id) => OPTIONS[id].tool === 'plan');
  const locked = s.started;
  return (
    <div className="ipm-plan">
      <p className="ipm-note">
        <PixelIcon name="plan" size={18} /> Prevention first (Lesson 3).{' '}
        {locked ? 'The plan was locked when the season started.' : 'Add practices now. The plan locks at the end of day 1.'}
      </p>
      {options.map((id) => {
        const o = OPTIONS[id];
        const info = withWords(CONTROL_TEXT[id] ?? { icon: 'practice', kind: 'prevent', safety: 'good', name: o.name, does: o.text }, data, id);
        const targets = o.scope === 'farm' ? [{ id: 'farm', name: 'Whole farm' }] : farm.params.plots.filter((x) => !o.crops || o.crops.includes(x.crop));
        return (
          <article key={id} className="ipm-plan__item">
            <header>
              <PixelIcon name={info.icon} size={32} className="ipm-opt__icon" />
              <span className="ipm-opt__text">
                <span className="ipm-badges"><KindBadge kind={info.kind} /> <SafetyBadge safety={info.safety} /></span>
                <strong>{info.name}</strong> <span className="text-muted">{money(c, o.cost)}{o.scope === 'plot' ? ' per plot' : ''}</span>
              </span>
            </header>
            <ThreeLines info={info} id={id} />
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

/**
 * The in-game guide, in easy words: the rules, the tools, every control, the
 * pests and the helpers. `only` ('controls' or 'pests') is the mission content
 * editor: that part alone, with only the lines of this level, open.
 */
function Guide({ data, only = null }) {
  const ed = useEditMarks();
  const opened = only ? { open: true } : {};
  const shown = (key) => !only || Boolean(ed(key));
  return (
    <div className="ipm-guide">
      {!only && <><section>
        <h4>The IPM rules in this game</h4>
        <ul className="ipm-easyrules">{EASY_RULES.map((r) => <li key={r.title}><PixelIcon name={r.icon} size={22} /> <span><strong>{r.title}.</strong> {r.text}</span></li>)}</ul>
      </section>
      <section>
        <h4>Tools</h4>
        <ul className="ipm-easyrules">
          {['scout', 'practice', 'trap', 'bio', 'spray', 'clear', 'plan'].map((t) => <li key={t}><PixelIcon name={TOOL_TEXT[t].icon} size={22} /> <span><strong>{TOOL_TEXT[t].label}.</strong> {TOOL_TEXT[t].tip}</span></li>)}
        </ul>
      </section>
      <section>
        <h4>Badges</h4>
        <p className="ipm-guide__badges">
          <KindBadge kind="prevent" /> <KindBadge kind="trap" /> <KindBadge kind="helpers" /> <KindBadge kind="chemical" />
        </p>
        <ul className="ipm-easyrules">
          <li><SafetyBadge safety="good" long /></li>
          <li><SafetyBadge safety="careful" long /></li>
          <li><SafetyBadge safety="risky" long /></li>
        </ul>
      </section></>}
      {only !== 'pests' && <section>
        <h4>Every control</h4>
        {[...Object.keys(CONTROL_TEXT).map((id) => ({ id, kind: 'option', option: OPTIONS[id] })), ...Object.keys(PRODUCTS).map((id) => ({ id, kind: 'product', product: PRODUCTS[id] }))].filter((row) => shown(`farm.words.controls.${row.id}.does`)).map((row) => {
          const info = withWords(controlInfo(row), data, row.id);
          return (
            <details key={row.id} className="ipm-guide__item" {...opened}>
              <summary><PixelIcon name={info.icon} size={24} /> <strong>{info.name}</strong> <KindBadge kind={info.kind} /> <SafetyBadge safety={info.safety} /></summary>
              <ThreeLines info={info} id={row.id} />
            </details>
          );
        })}
      </section>}
      {only !== 'controls' && <section>
        <h4>Pests</h4>
        {PEST_LIST.filter((p) => shown(`farm.words.pests.${p.id}.what`)).map((p) => {
          const ctl = controlsFor(p.id);
          const t = PEST_TEXT[p.id] ? pestWords(data, p.id) : null;
          const at = `farm.words.pests.${p.id}`;
          return (
            <details key={p.id} className="ipm-guide__item" {...opened}>
              <summary><SpriteIcon name={p.sprite} /> <strong>{p.name}</strong> <em className="text-muted">{p.sci}</em></summary>
              <p><span className="ipm-label">Crops</span> {p.crops.map((x) => CROPS[x].name).join(', ')}</p>
              {t && <p><span className="ipm-label">What it is</span> <span {...ed(`${at}.what`)}>{t.what}</span></p>}
              {t && <p><span className="ipm-label">What it eats</span> <span {...ed(`${at}.eats`)}>{t.eats}</span></p>}
              {t && <p><span className="ipm-label">Signs</span> <span {...ed(`${at}.signs`)}>{t.signs}</span></p>}
              <p><span className="ipm-label">Action line (ET)</span> {p.et} {p.unit}. <span className="ipm-label">Money-loss line (EIL)</span> {p.eil}. (Teaching numbers: real ones come from local advice.)</p>
              <p><span className="ipm-label">Non-chemical</span> {ctl.options.map((o) => CONTROL_TEXT[o.id]?.name ?? o.name).join('; ')}.</p>
              <p><span className="ipm-label">Sprays</span> {ctl.products.map((o) => `${PRODUCTS[o.id].name}${o.selective ? ' (gentle)' : ' (strong)'}`).join('; ')}.</p>
            </details>
          );
        })}
      </section>}
      {!only && <section>
        <h4>Helpers (beneficials)</h4>
        {Object.entries(HELPER_TEXT).map(([id, b]) => (
          <p key={id} className="ipm-guide__friend">
            <SpriteIcon name={b.sprite} />
            <span><strong>{b.name}.</strong> {b.text}</span>
          </p>
        ))}
      </section>}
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
export default function FarmPanel({ game, data, guideOnly = null, open, tab, setTab, plotId, tool, setTool, onApply, onSelectPlot, onClose, quietFocus = false }) {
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
        {tab === 'options' && <ControlOptions game={game} data={data} plotId={plotId} tool={tool} setTool={setTool} onApply={onApply} />}
        {tab === 'report' && <ScoutingReport game={game} data={data} plotId={plotId} onSelectPlot={onSelectPlot} />}
        {tab === 'plan' && <SeasonPlan game={game} data={data} onApply={onApply} />}
        {tab === 'guide' && <Guide data={data} only={guideOnly} />}
      </div>
    </aside>
  );
}
