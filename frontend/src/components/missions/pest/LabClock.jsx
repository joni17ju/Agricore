import { useEffect, useRef } from 'react';
import Icon from '../../common/Icon.jsx';
import { clockView, formatClock } from './clockRules.js';
import { FULL_BONUS_SHARE } from '../../../utils/speedBonus.js';

/** The clock pill in the Bug Lab header: clock icon, m:ss, a bar, and the speed bonus meter. */
export function ClockPill({ clock, calm }) {
  const view = clockView(clock.remaining, clock.limit);
  const label = clock.started
    ? `Time left ${view.text}. Speed bonus ${view.bonusPercent}%.`
    : `Clock ${formatClock(clock.limit)}. It starts when you press Start.`;
  return (
    <div className={`pid-clock is-${view.tone} ${clock.started ? '' : 'is-waiting'}`} data-tour="clock" role="timer" aria-label={label} title={label}>
      <span className="pid-clock__time">
        <span key={calm ? 'still' : clock.pulse?.key ?? 'still'} className={`pid-clock__icon ${clock.pulse ? 'is-pulse' : ''} ${clock.pulse?.urgent ? 'is-urgent' : ''}`}><Icon name="clock" size={16} /></span>
        <b>{view.text}</b>
      </span>
      <span className="pid-clock__bar" aria-hidden="true"><i style={{ width: `${view.barPercent}%` }} /></span>
      <span className="pid-clock__bonus" aria-hidden="true">
        <span className="pid-clock__bonus-label">Speed bonus</span>
        <span className="pid-clock__meter"><i style={{ width: `${view.bonusPercent}%` }} /></span>
        <b>{view.bonusPercent}%</b>
      </span>
    </div>
  );
}

/** "Ready? Start level": shown after the tutorial, before anything counts. */
export function StartPanel({ clock, onTutorial }) {
  const full = Math.round(clock.limit * FULL_BONUS_SHARE);
  const button = useRef(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);
  // It covers the lab only (not the mission bar), so Exit stays in reach.
  return (
    <div className="pid-start-wrap">
    <div className="pid-start" role="dialog" aria-modal="false" aria-labelledby="pid-start-title">
      <h2 id="pid-start-title"><Icon name="clock" size={22} /> Ready?</h2>
      <p>You have <b>{formatClock(clock.limit)}</b>. Finish within <b>{formatClock(full)}</b> for the full speed bonus. The bonus gets smaller after that.</p>
      <p className="pid-muted">When the time runs out you can still finish the level. Your score and pass do not depend on time.</p>
      {clock.error && <p className="pid-error" role="alert"><Icon name="alert" size={14} /> {clock.error}</p>}
      <div className="pid-start__actions">
        <button ref={button} type="button" className="pid-btn is-primary" onClick={clock.start} disabled={clock.starting || !clock.loaded}>
          <Icon name="play" size={18} /> Start level
        </button>
        <button type="button" className="pid-btn" onClick={onTutorial}><Icon name="help" size={18} /> Tutorial</button>
      </div>
    </div>
    </div>
  );
}

/** At zero: the bonus is over, nothing is cut off. */
export function TimeUpBanner({ onClose }) {
  return (
    <div className="pid-timeup" role="status">
      <Icon name="clock" size={18} />
      <p><b>Time&apos;s up!</b> The speed bonus is over, but you can keep playing.</p>
      <button type="button" className="pid-iconbtn" onClick={onClose} aria-label="Close the time's up message"><Icon name="x" size={16} /></button>
    </div>
  );
}
