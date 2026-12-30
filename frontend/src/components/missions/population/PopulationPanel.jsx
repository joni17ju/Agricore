import { PASSING_SCORE } from '../../../constants/rules.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { useEditMarks } from '../edit/editMode.js';
import PopulationChart from './PopulationChart.jsx';
import { SPEEDS } from './usePopulationGame.js';
import './population.css';

const money = (currency, value) => `${value < 0 ? '−' : ''}${currency}${Math.abs(Math.round(value)).toLocaleString()}`;

/** Day, money, sprays and health: the live numbers above the chart. */
export function PopulationStats({ game }) {
  const { params: p, today, state } = game;
  const maxSprays = p.spray.maxSprays;
  return (
    <dl className="pop-stats">
      <div><dt><Icon name="clock" size={14} /> Day</dt><dd>{Math.min(state.day, p.days)} <small>/ {p.days}</small></dd></div>
      <div><dt><Icon name="coins" size={14} /> Money</dt><dd>{money(p.crop.currency, today.money)}</dd></div>
      <div><dt><Icon name="spray" size={14} /> Sprays</dt><dd>{state.sprays}{maxSprays ? <small> / {maxSprays}</small> : null}</dd></div>
      <div><dt><Icon name="sprout" size={14} /> Health</dt><dd className={today.health < 0.85 ? 'is-bad' : today.health < 0.97 ? 'is-warn' : ''}>{Math.round(today.health * 100)}%</dd></div>
    </dl>
  );
}

/** The latest scouting estimate: never the exact density. */
function ScoutCard({ game }) {
  const { lastScout, params: p, state } = game;
  if (!lastScout) {
    return (
      <p className="pop-scout is-empty">
        <Icon name="search" size={16} />
        <span className="pop-scout__plain">You cannot see the exact number of pests. <strong>Scout</strong> to estimate them.</span>
      </p>
    );
  }
  const age = state.day - lastScout.day;
  const zone = lastScout.estimate >= p.eil ? 'is-damage' : lastScout.estimate >= p.et ? 'is-act' : 'is-safe';
  return (
    <p className={`pop-scout ${zone}`} aria-live="polite">
      <Icon name="search" size={16} />
      <span className="pop-scout__text">
        <strong>About {lastScout.estimate}</strong> {p.unit}
        <small>{age === 0 ? 'scouted today' : `scouted ${age} day${age === 1 ? '' : 's'} ago`} · estimates can be off by about {Math.round(p.scout.noise * 100)}%</small>
      </span>
    </p>
  );
}

/** Scout, Spray, Wait and the speed control. */
function Controls({ game, locked }) {
  const { params: p, speed, setSpeed } = game;
  const off = locked || Boolean(game.ended);
  return (
    <div className="pop-controls">
      <div className="pop-controls__main">
        <Button variant="secondary" icon="search" onClick={game.scout} disabled={off || !game.canScout} aria-keyshortcuts="S" title={`Scout (S): estimate the pests for ${p.crop.currency}${p.scout.cost.toLocaleString()}`}>
          Scout <span className="pop-cost">{p.crop.currency}{p.scout.cost.toLocaleString()}</span>
        </Button>
        <Button icon="spray" onClick={game.spray} disabled={off || !game.canSpray} aria-keyshortcuts="X" title={`Spray (X): ${p.crop.currency}${p.spray.cost.toLocaleString()}`}>
          Spray <span className="pop-cost">{p.crop.currency}{p.spray.cost.toLocaleString()}</span>
        </Button>
        <Button variant="soft" icon="arrow-right" onClick={game.wait} disabled={off} aria-keyshortcuts="W ArrowRight" title="Wait (W or →): go to the next day">
          Wait a day
        </Button>
      </div>
      <div className="pop-speed" role="radiogroup" aria-label="Season speed">
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={speed === value}
            className={`pop-speed__btn ${speed === value ? 'is-on' : ''}`}
            onClick={() => setSpeed(value)}
            disabled={off}
            aria-keyshortcuts={value === 0 ? 'Space' : String(value)}
            title={value === 0 ? 'Pause (Space)' : `${value} day${value === 1 ? '' : 's'} per second (${value})`}
          >
            {value === 0 ? <><span className="pop-speed__pause" aria-hidden="true"><i /><i /></span><span className="visually-hidden">Pause</span></> : `${value}×`}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The end of the season: the harvest, then on to the result. */
function Harvest({ game, finishing }) {
  const { preview, params: p, ended } = game;
  const b = preview?.breakdown;
  const passed = (preview?.score ?? 0) >= PASSING_SCORE;
  return (
    <div className={`pop-harvest ${passed ? 'is-good' : 'is-bad'}`} role="status">
      <Icon name={passed ? 'basket' : 'alert'} size={26} />
      <div>
        <strong>{ended.quit ? `You stopped on day ${ended.day}: the season ran to harvest without you.` : 'Harvest day!'}</strong>
        {b && (
          <span>
            Yield saved {b.yieldSavedPercent}% · profit {money(p.crop.currency, b.profit)} · {b.sprayCount} spray{b.sprayCount === 1 ? '' : 's'}
          </span>
        )}
      </div>
      <Button size="lg" iconRight="chevron-right" onClick={game.finish} disabled={finishing}>See the result</Button>
    </div>
  );
}

export default function PopulationPanel({ game, locked = false, finishing = false, goal, hint }) {
  const { params: p, state, message } = game;
  const ed = useEditMarks();
  return (
    <div className="pop-panel">
      {goal && <p className="m3d-panel__prompt" {...ed('goal')}>{goal}</p>}
      <PopulationStats game={game} />
      <ScoutCard game={game} />
      {message && !game.ended && (
        <p key={message.at} className={`m3d-message is-${message.tone === 'info' ? 'info' : message.tone} pop-message`} role="status">
          <Icon name={message.tone === 'ok' ? 'check' : message.tone === 'info' ? 'info' : 'alert'} size={15} /> {message.text}
        </p>
      )}
      {game.ended ? (
        <Harvest game={game} finishing={finishing} />
      ) : (
        <Controls game={game} locked={locked} />
      )}
      <PopulationChart mode="live" days={p.days} et={p.et} eil={p.eil} unit={p.unit} day={state.day} estimates={game.scouts} sprays={game.sprays} />
      {hint && !game.ended && <p className="m3d-hint"><Icon name="info" size={14} /> <span {...ed('hint')}>{hint}</span> ET {p.et}, EIL {p.eil} {p.unit}.{p.spray.delayDays ? ` A spray takes ${p.spray.delayDays} days to work.` : ''}</p>}
      {!game.ended && (
        <div className="pop-quit">
          <button type="button" className="link-button" onClick={game.quit} disabled={locked}>End the season now</button>
          <span className="pop-keys">Keys: S scout · X spray · W next day · Space pause · 1 2 4 speed</span>
        </div>
      )}
    </div>
  );
}
