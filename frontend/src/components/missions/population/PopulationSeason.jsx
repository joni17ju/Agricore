import Icon from '../../common/Icon.jsx';
import PopulationChart from './PopulationChart.jsx';
import './population.css';

const money = (currency, value) => `${value < 0 ? '−' : ''}${currency}${Math.abs(Math.round(value)).toLocaleString()}`;

/**
 * The result screen's view of the whole season, from the server's replay:
 * profit, yield saved, sprays and scouting, and the true pest curve with every
 * action marked against the ET and EIL lines.
 */
export default function PopulationSeason({ breakdown: b }) {
  if (!b?.series) return null;
  const c = b.currency ?? '₱';
  return (
    <section className="mission-result__feedback pop-season" aria-labelledby="pop-season-title">
      <h2 id="pop-season-title"><Icon name="chart" size={20} /> Your season</h2>
      <dl className="pop-season__stats">
        <div><dt>Profit</dt><dd>{money(c, b.profit)}</dd></div>
        <div><dt>Yield saved</dt><dd>{b.yieldSavedPercent}%</dd></div>
        <div><dt>Sprays</dt><dd>{b.sprayCount}</dd></div>
        <div><dt>Scouting trips</dt><dd>{b.scoutCount}</dd></div>
        <div><dt>Costs</dt><dd>{money(c, b.costs)}</dd></div>
      </dl>
      <PopulationChart mode="result" days={b.days} et={b.et} eil={b.eil} unit={b.unit} series={b.series} estimates={b.scouts ?? []} sprays={b.sprays ?? []} />
    </section>
  );
}
