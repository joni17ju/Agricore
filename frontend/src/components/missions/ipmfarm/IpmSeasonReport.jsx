import Icon from '../../common/Icon.jsx';
import './ipmfarm.css';

const money = (c, v) => `${v < 0 ? '−' : ''}${c}${Math.abs(Math.round(v)).toLocaleString()}`;

/* Action kinds, in a fixed order (categorical slots 1–5 of the validated reference palette). */
const KINDS = [
  { key: 'monitoring', label: 'Scouting', color: '#257de0' },
  { key: 'cultural', label: 'Cultural', color: '#f47230' },
  { key: 'mechanical', label: 'Mechanical', color: '#00b894' },
  { key: 'biological', label: 'Biological', color: '#f2a600' },
  { key: 'chemical', label: 'Chemical', color: '#ee7fac' },
];

/**
 * Week by week: the pest pressure (highest count against the ET, averaged over
 * the plots) as one line with the ET reference, and below it, on the same
 * weeks, the actions taken, as stacked bars. Two charts, one shared week axis.
 */
function WeeklyChart({ weekly }) {
  // Drawn for the screen it is on, so its words stay readable on a phone.
  const W = typeof window !== 'undefined' && window.innerWidth < 620 ? 330 : 640;
  const left = 34;
  const right = 10;
  const n = weekly.length;
  const slot = (W - left - right) / n;
  const x = (i) => left + slot * i + slot / 2;
  const topH = 150;
  const maxP = Math.max(1.6, ...weekly.map((w) => w.pressure)) * 1.1;
  const yP = (v) => 12 + (topH - 12) * (1 - v / maxP);
  const maxA = Math.max(1, ...weekly.map((w) => KINDS.reduce((s, k) => s + w.acts[k.key], 0)));
  const barTop = topH + 34;
  const barH = 80;
  const yA = (v) => barTop + barH * (1 - v / maxA);
  const line = weekly.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${yP(w.pressure).toFixed(1)}`).join(' ');
  return (
    <figure className="ipm-chart">
      <svg viewBox={`0 0 ${W} ${barTop + barH + 22}`} role="img" aria-label="Pest pressure and actions, week by week">
        <text x={left} y={9} className="pop-chart__label">Pest pressure (× ET, plot average)</text>
        {weekly.map((w, i) => w.rain && <rect key={`r${i}`} x={left + slot * i} y={12} width={slot} height={topH - 12} fill="#e8eef5" />)}
        {[0, 1].map((v) => <line key={v} x1={left} x2={W - right} y1={yP(v)} y2={yP(v)} stroke={v === 1 ? '#c98a00' : '#d8d2c2'} strokeWidth={v === 1 ? 1.5 : 1} strokeDasharray={v === 1 ? '5 3' : undefined} />)}
        <text x={W - right} y={yP(1) - 4} textAnchor="end" className="pop-chart__label">ET (action threshold)</text>
        <text x={left - 4} y={yP(0) + 3} textAnchor="end" className="pop-chart__label">0</text>
        <text x={left - 4} y={yP(1) + 3} textAnchor="end" className="pop-chart__label">1</text>
        <path d={line} fill="none" stroke="#257de0" strokeWidth="2" strokeLinejoin="round" />
        {weekly.map((w, i) => (
          <g key={`p${i}`}>
            <circle cx={x(i)} cy={yP(w.pressure)} r="4" fill="#257de0" stroke="#fff" strokeWidth="2" />
            <rect x={left + slot * i} y={12} width={slot} height={topH - 12} fill="transparent">
              <title>{`Week ${w.week}: pressure ${w.pressure}× ET (worst plot ${w.worst}×), crop health ${Math.round(w.health * 100)}%${w.rain ? ', rainy' : ''}`}</title>
            </rect>
          </g>
        ))}
        <text x={left} y={barTop - 8} className="pop-chart__label">Actions taken</text>
        <line x1={left} x2={W - right} y1={barTop + barH} y2={barTop + barH} stroke="#d8d2c2" />
        {weekly.map((w, i) => {
          let acc = 0;
          const bw = Math.min(26, slot * 0.6);
          const total = KINDS.reduce((s, k) => s + w.acts[k.key], 0);
          return (
            <g key={`a${i}`}>
              {KINDS.map((k) => {
                const v = w.acts[k.key];
                if (!v) return null;
                const y1 = yA(acc + v);
                const h = yA(acc) - y1;
                acc += v;
                return <rect key={k.key} x={x(i) - bw / 2} y={y1 + 1} width={bw} height={Math.max(1, h - 2)} rx="2" fill={k.color} />;
              })}
              <rect x={left + slot * i} y={barTop} width={slot} height={barH} fill="transparent">
                <title>{`Week ${w.week}: ${total ? KINDS.filter((k) => w.acts[k.key]).map((k) => `${w.acts[k.key]} ${k.label.toLowerCase()}`).join(', ') : 'no actions'}`}</title>
              </rect>
              {(slot >= 34 || i % 2 === 0) && <text x={x(i)} y={barTop + barH + 16} textAnchor="middle" className="pop-chart__label">W{w.week}</text>}
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span className="ipm-chart__key"><i style={{ background: '#257de0' }} /> Pest pressure</span>
        <span className="ipm-chart__key"><i style={{ background: '#e8eef5' }} /> Rainy week</span>
        {KINDS.map((k) => <span key={k.key} className="ipm-chart__key"><i style={{ background: k.color }} /> {k.label}</span>)}
      </figcaption>
      <details>
        <summary className="text-sm">Show as a table</summary>
        <table className="ipm-table ipm-table--plain">
          <thead><tr><th scope="col">Week</th><th scope="col">Pressure (× ET)</th><th scope="col">Crop health</th>{KINDS.map((k) => <th key={k.key} scope="col">{k.label}</th>)}</tr></thead>
          <tbody>
            {weekly.map((w) => (
              <tr key={w.week}><th scope="row">{w.week}</th><td>{w.pressure}</td><td>{Math.round(w.health * 100)}%</td>{KINDS.map((k) => <td key={k.key}>{w.acts[k.key]}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A title for the share of challenge stars earned (stars never change the score). */
export function starTitle(stars, max) {
  if (!max || !stars) return null;
  const share = stars / max;
  if (share >= 1) return 'IPM Champion';
  if (share >= 0.7) return 'IPM Expert';
  if (share >= 0.4) return 'Field Scout';
  return 'Apprentice Grower';
}

/** Challenges decided by the server's replay: stars earned, a title, and each challenge. */
function ChallengeSummary({ breakdown: b }) {
  const title = starTitle(b.stars, b.starsMax);
  return (
    <section aria-labelledby="ipm-challenges-title">
      <h3 id="ipm-challenges-title" className="text-sm"><Icon name="star" size={16} /> Challenges</h3>
      <p className="ipm-stars-summary">
        <strong>★ {b.stars} of {b.starsMax} stars</strong>
        {title && <span className="ipm-title">{title}</span>}
        <span className="text-muted">Optional extras: they do not change your score or XP.</span>
      </p>
      <ul className="ipm-challenge-list">
        {b.challenges.map((c) => (
          <li key={c.id} className={c.done ? 'is-done' : ''}>
            <Icon name={c.done ? 'star' : 'x'} size={16} />
            <span><strong>{c.name}</strong> {'★'.repeat(c.stars)} {c.done ? '· earned' : '· not this time'}<br />{c.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The result screen's season report, from the server's replay. */
export default function IpmSeasonReport({ breakdown: b }) {
  if (!b?.weekly || !b?.stats) return null;
  const c = b.currency ?? '₱';
  const s = b.stats;
  const parts = [
    ['Yield and health', b.parts.yield, 25],
    ['Profit', b.parts.profit, 20],
    ['Environment', b.parts.environment, 20],
    ['IPM decisions', b.parts.decisions, 25],
    ['Records and planning', b.parts.records, 10],
  ];
  const good = b.report.filter((r) => r.ok);
  const bad = b.report.filter((r) => !r.ok);
  return (
    <section className="mission-result__feedback ipm-season" aria-labelledby="ipm-season-title">
      <h2 id="ipm-season-title"><Icon name="chart" size={20} /> Season report</h2>
      <dl className="ipm-season__parts">
        <div><dt>Harvest value</dt><dd>{money(c, s.harvestValue)}</dd></div>
        <div><dt>Spent</dt><dd>{money(c, s.spent)} <small>of {money(c, s.budget)}</small></dd></div>
        <div><dt>Profit</dt><dd>{money(c, s.profit)}</dd></div>
        <div><dt>Crop health</dt><dd>{Math.round(s.health * 100)}%</dd></div>
        <div><dt>Natural enemies</dt><dd>{Math.round(s.enemies * 100)}%</dd></div>
        <div><dt>Scouting trips</dt><dd>{s.scouts}</dd></div>
        <div><dt>Sprays</dt><dd>{s.sprays}</dd></div>
        <div><dt>Non-chemical actions</dt><dd>{s.nonChemical}</dd></div>
      </dl>
      <dl className="ipm-season__parts">
        {parts.map(([label, v, max]) => <div key={label}><dt>{label}</dt><dd>{v} <small>/ {max}</small></dd></div>)}
        {/* Seasons scored before version 2 may also hold a penalty for wrong pest names. */}
        {(b.parts.hintPenalty > 0 || b.parts.misdiagnosisPenalty > 0) && (
          <div><dt>{b.parts.misdiagnosisPenalty > 0 ? 'Hints and wrong names (older rules)' : 'Hints'}</dt><dd>−{(b.parts.hintPenalty ?? 0) + (b.parts.misdiagnosisPenalty ?? 0)}</dd></div>
        )}
      </dl>
      {Array.isArray(b.challenges) && b.challenges.length > 0 && <ChallengeSummary breakdown={b} />}
      <WeeklyChart weekly={b.weekly} />
      <div className="ipm-season__cols">
        <div>
          <h3><Icon name="check-circle" size={16} /> What went well</h3>
          <ul className="ipm-season__list">
            {good.length ? good.map((r) => <li key={r.key} className="is-ok"><Icon name="check" size={14} /> {r.text}</li>) : <li>Not much yet: see the tips.</li>}
          </ul>
        </div>
        <div>
          <h3><Icon name="alert" size={16} /> What to improve</h3>
          <ul className="ipm-season__list">
            {bad.length ? bad.map((r) => <li key={r.key} className="is-miss"><Icon name="x" size={14} /> {r.text}</li>) : <li className="is-ok"><Icon name="check" size={14} /> Nothing major: a model IPM season.</li>}
          </ul>
        </div>
      </div>
      <div>
        <h3 className="text-sm"><Icon name="lightbulb" size={16} /> Tips from the lessons</h3>
        <ol className="ipm-tips">{b.tips.map((t) => <li key={t.key}>{t.text}</li>)}</ol>
      </div>
    </section>
  );
}
