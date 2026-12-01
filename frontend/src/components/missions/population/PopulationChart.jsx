/**
 * Pest density over the season, with the economic threshold (ET) and the
 * economic injury level (EIL) drawn across it.
 *
 * live    while playing: only the scouting estimates (the student never sees
 *         the true density), the sprays and today's position;
 * result  after the season: the true density curve as well, the days spent
 *         above the EIL shaded, and every action marked.
 *
 * Plain SVG, scaled to its box; the numbers are also given as text for
 * screen readers.
 */
const W = 340;
const H = 180;
const PAD = { left: 34, right: 10, top: 12, bottom: 24 };

export default function PopulationChart({ mode = 'live', days, et, eil, unit, day = 0, estimates = [], sprays = [], series = [], label }) {
  const values = [eil * 1.5, ...estimates.map((e) => e.estimate * 1.1), ...series.map((s) => s.density * 1.05)];
  const yMax = Math.max(...values);
  const x = (d) => PAD.left + (d / days) * (W - PAD.left - PAD.right);
  const y = (v) => H - PAD.bottom - (Math.min(v, yMax) / yMax) * (H - PAD.top - PAD.bottom);
  const ticks = [0, Math.round(days / 4), Math.round(days / 2), Math.round((3 * days) / 4), days];
  const yTicks = [0, et, eil].concat(yMax > eil * 1.6 ? [Math.round(yMax / 5) * 4] : []);
  const truePath = series.map((s, i) => `${i ? 'L' : 'M'}${x(s.day).toFixed(1)},${y(s.density).toFixed(1)}`).join(' ');
  const estPath = estimates.map((e, i) => `${i ? 'L' : 'M'}${x(e.day).toFixed(1)},${y(e.estimate).toFixed(1)}`).join(' ');
  const aboveEil = mode === 'result' ? series.filter((s) => s.day < days && s.density > eil) : [];
  const describe =
    label ??
    (mode === 'result'
      ? `Pest density over ${days} days. Peak ${Math.max(0, ...series.map((s) => s.density)).toFixed(1)} ${unit}. ET ${et}, EIL ${eil}. ${sprays.length} spray${sprays.length === 1 ? '' : 's'}${sprays.length ? ` on day ${sprays.map((s) => s.day).join(', ')}` : ''}.`
      : `Scouting estimates: ${estimates.length ? estimates.map((e) => `day ${e.day}: about ${e.estimate}`).join('; ') : 'none yet'}. ET ${et}, EIL ${eil} ${unit}. Day ${day} of ${days}.`);

  return (
    <figure className={`pop-chart is-${mode}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={describe} preserveAspectRatio="xMidYMid meet">
        {/* Zones: below the ET (safe), ET to EIL (act now), above the EIL (economic damage). */}
        <rect x={PAD.left} y={y(et)} width={W - PAD.left - PAD.right} height={y(0) - y(et)} className="pop-chart__zone is-safe" />
        <rect x={PAD.left} y={y(eil)} width={W - PAD.left - PAD.right} height={y(et) - y(eil)} className="pop-chart__zone is-act" />
        <rect x={PAD.left} y={PAD.top} width={W - PAD.left - PAD.right} height={y(eil) - PAD.top} className="pop-chart__zone is-damage" />
        {aboveEil.map((s) => (
          <rect key={s.day} x={x(s.day)} y={PAD.top} width={Math.max(1, x(1) - x(0))} height={H - PAD.top - PAD.bottom} className="pop-chart__over" />
        ))}
        {ticks.map((t) => (
          <g key={`x${t}`}>
            <line x1={x(t)} x2={x(t)} y1={H - PAD.bottom} y2={H - PAD.bottom + 3} className="pop-chart__tick" />
            <text x={x(t)} y={H - 8} textAnchor="middle" className="pop-chart__label">{t === 0 ? 'Day 0' : t}</text>
          </g>
        ))}
        {yTicks.map((t) => (
          <text key={`y${t}`} x={PAD.left - 5} y={y(t) + 3} textAnchor="end" className="pop-chart__label">{t}</text>
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(et)} y2={y(et)} className="pop-chart__line is-et" />
        <line x1={PAD.left} x2={W - PAD.right} y1={y(eil)} y2={y(eil)} className="pop-chart__line is-eil" />
        <text x={W - PAD.right - 2} y={y(et) - 3} textAnchor="end" className="pop-chart__tag is-et">ET {et}</text>
        <text x={W - PAD.right - 2} y={y(eil) - 3} textAnchor="end" className="pop-chart__tag is-eil">EIL {eil}</text>
        {mode === 'live' && day > 0 && <rect x={x(day)} y={PAD.top} width={Math.max(0, W - PAD.right - x(day))} height={H - PAD.top - PAD.bottom} className="pop-chart__future" />}
        {mode === 'live' && <line x1={x(day)} x2={x(day)} y1={PAD.top} y2={H - PAD.bottom} className="pop-chart__today" />}
        {sprays.map((s) => (
          <g key={`s${s.day}`} className="pop-chart__spray">
            <line x1={x(s.day)} x2={x(s.day)} y1={PAD.top} y2={H - PAD.bottom} />
            <text x={x(s.day)} y={PAD.top + 9} textAnchor="middle">S</text>
          </g>
        ))}
        {truePath && <path d={truePath} className="pop-chart__true" />}
        {estPath && <path d={estPath} className="pop-chart__est" />}
        {estimates.map((e) => (
          <circle key={`e${e.day}`} cx={x(e.day)} cy={y(e.estimate)} r={2.8} className="pop-chart__dot" />
        ))}
      </svg>
      <figcaption className="pop-chart__legend">
        {mode === 'result' && <span><i className="is-true" /> True density</span>}
        <span><i className="is-est" /> Your scouting</span>
        <span><i className="is-spray" /> Spray</span>
        <span className="pop-chart__unit">{unit}</span>
      </figcaption>
    </figure>
  );
}
