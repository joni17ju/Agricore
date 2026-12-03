import Icon from '../../../common/Icon.jsx';
import PopulationChart from '../../population/PopulationChart.jsx';
import { FieldSketch } from '../../population/PopulationGame.jsx';
import { useDemo } from './liveHooks.js';
import '../../population/population.css';

/*
 * The field simulation (Module 1, "Spray or Wait"), in miniature, with the
 * game's own field sketch and pest chart: the days pass, scouting dots climb
 * toward the level's ET line, a spray is marked, and the count drops. The
 * numbers are a made-up demo season, not the level's hidden one.
 */
const DAYS = [0, 4, 8, 12, 16, 20, 24];
const DEMO = [0.15, 0.3, 0.55, 0.85, 1.05, 0.45, 0.3]; // as a share of the ET
const STEPS = [700, 700, 700, 700, 900, 1200, 1200];
const STILL = 4;

export default function PopulationLive({ picture, paused, still, run }) {
  const [step] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const { days, et, eil, unit, crop, pest } = picture;
  const scale = days / 30;
  const estimates = DAYS.slice(0, step + 1).map((d, i) => ({ day: Math.round(d * scale), estimate: Math.round(DEMO[i] * et * 10) / 10 }));
  const today = estimates[estimates.length - 1];
  const sprayed = step >= 5;
  const density = today.estimate;
  const game = {
    today: { day: today.day, density, enemies: 1, health: sprayed ? 0.96 : 1 - Math.min(0.2, density / (eil * 4)), rain: false },
    params: { enemies: { enabled: true } },
  };
  return (
    <div className="mi-pop">
      <div className="mi-pop__field">
        <FieldSketch game={game} />
        <span className={`mi-pop__spray ${step === 5 ? 'is-on' : ''}`}><Icon name="spray" size={30} /></span>
        <p className="pop-game__caption"><Icon name="bug" size={14} /> {crop} field · {pest}</p>
      </div>
      <div className="mi-pop__chart">
        <PopulationChart mode="live" days={days} et={et} eil={eil} unit={unit} day={today.day} estimates={estimates} sprays={sprayed ? [{ day: Math.round(DAYS[4] * scale) + 1 }] : []} label="" />
      </div>
    </div>
  );
}
