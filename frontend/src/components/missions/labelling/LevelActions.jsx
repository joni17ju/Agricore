import { useNavigate } from 'react-router-dom';
import { PASSING_SCORE } from '../../../constants/rules.js';
import Icon from '../../common/Icon.jsx';

/**
 * What to do after a Module 4 level (both labelling games, on the game stage
 * and on the result screen):
 *   - passed and another level follows: "Next level" (primary), opened only
 *     if the level map's own unlock rules allow it;
 *   - passed and it is the module's last level: "Finish module", back to the
 *     module's level map with a celebration;
 *   - not passed: "Next level" disabled with the reason, "Retry level" primary;
 *   - always: "Retry level" (a fresh attempt with a new shuffle; the best
 *     score is kept), "See results" (when given) and "Back to module missions".
 */
export default function LevelActions({ result, onRetry, isRetrying = false, onSeeResults = null, className = '' }) {
  const navigate = useNavigate();
  const nav = result?.levelNav ?? null;
  const passed = Boolean(result?.isPassed);
  const finish = passed && nav?.isLast;
  const next = nav?.next ?? null;
  const nextOpen = passed && next?.isUnlocked;
  const reason = !next || finish
    ? null
    : !passed
      ? `Score ${PASSING_SCORE} or more to unlock the next level.`
      : !next.isUnlocked
        ? `Pass the earlier levels first to open level ${next.position}.`
        : null;
  const reasonId = 'lab-next-reason';

  return (
    <div className={`lab-actions ${className}`}>
      <div className="lab-actions__row">
        {finish && (
          <button type="button" className="lab-act is-primary" onClick={() => navigate(nav.mapPath, { state: { moduleFinished: true, moduleCleared: nav.moduleCleared } })}>
            <Icon name="trophy" size={18} /> Finish module
          </button>
        )}
        {!finish && next && (
          <button
            type="button"
            className={`lab-act ${nextOpen ? 'is-primary' : ''}`}
            onClick={() => nextOpen && navigate(next.to)}
            disabled={!nextOpen}
            aria-describedby={reason ? reasonId : undefined}
          >
            Next level <Icon name="arrow-right" size={18} />
          </button>
        )}
        <button type="button" className={`lab-act ${passed ? '' : 'is-primary'}`} onClick={onRetry} disabled={isRetrying} aria-busy={isRetrying || undefined}>
          <Icon name="refresh" size={18} /> {isRetrying ? 'Starting…' : 'Retry level'}
        </button>
        {onSeeResults && (
          <button type="button" className="lab-act" onClick={onSeeResults}>
            <Icon name="chart" size={18} /> See results
          </button>
        )}
        <button type="button" className="lab-act" onClick={() => navigate(nav?.mapPath ?? '/student/missions')} aria-label="Back to module missions">
          <Icon name="arrow-left" size={18} /> <span className="lab-act__long">Back to module missions</span><span className="lab-act__short" aria-hidden="true">Missions</span>
        </button>
      </div>
      {reason && <p id={reasonId} className="lab-actions__reason"><Icon name="lock" size={14} /> {reason}</p>}
    </div>
  );
}
