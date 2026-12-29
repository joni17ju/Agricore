import { useId } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../../common/Icon.jsx';
import { PLAY_AGAIN } from '../../../utils/playLabel.js';
import './levelActions.css';

/**
 * The buttons at the end of a level, for every game type (the result
 * screen, and the Module 4 labelling stage). What they offer comes from one
 * rule, levelEndActions() in utils/curriculum.js, sent with the result:
 *   - passed, another level follows: "Next level: <title>" (primary);
 *   - not passed: "Retry level" (primary); "Next level" disabled with the reason;
 *   - passed, last level: "Finish module", then "Continue to Module N" when the
 *     next module is open, or "Back to modules" with what is still needed;
 *   - always: "Play again" once the level is passed ("Retry level" before that), "See results" (when given) and "Back to module missions";
 *   - "Review my journal" first, when given (the Plant Clinic result panel).
 */
export default function LevelActions({ result, onRetry, isRetrying = false, onSeeResults = null, onReviewJournal = null, className = '' }) {
  const navigate = useNavigate();
  const reasonId = useId();
  const end = result?.levelEnd ?? null;
  if (!end) return null;
  const next = end.next;
  const reason = (!end.finish && next && !next.enabled && next.reason) || end.backToModules?.reason || null;
  return (
    <div className={`lab-actions ${className}`}>
      <div className="lab-actions__row">
        {onReviewJournal && (
          <button type="button" className="lab-act lab-act--review" onClick={onReviewJournal}>
            <Icon name="book" size={18} /> Review my journal
          </button>
        )}
        {end.continueModule && (
          <button type="button" className="lab-act lab-act--continue is-primary" onClick={() => navigate(end.continueModule.to)}>
            {end.continueModule.label} <Icon name="arrow-right" size={18} />
          </button>
        )}
        {end.finish && (
          <button type="button" className={`lab-act lab-act--finish ${end.continueModule ? '' : 'is-primary'}`} onClick={() => navigate(end.finish.to, { state: end.finish.state })}>
            <Icon name="trophy" size={18} /> {end.finish.label}
          </button>
        )}
        {end.backToModules && (
          <button type="button" className="lab-act lab-act--modules" onClick={() => navigate(end.backToModules.to)} aria-describedby={reasonId}>
            <Icon name="layers" size={18} /> {end.backToModules.label}
          </button>
        )}
        {!end.finish && next && (
          <button
            type="button"
            className={`lab-act lab-act--next ${end.primary === 'next' && next.enabled ? 'is-primary' : ''}`}
            onClick={() => next.enabled && navigate(next.to)}
            disabled={!next.enabled}
            aria-describedby={reason ? reasonId : undefined}
          >
            {next.label} <Icon name="arrow-right" size={18} />
          </button>
        )}
        <button type="button" className={`lab-act lab-act--retry ${end.primary === 'retry' ? 'is-primary' : ''}`} style={end.primary === 'retry' ? { order: -1 } : undefined} onClick={onRetry} disabled={isRetrying} aria-busy={isRetrying || undefined}>
          <Icon name="refresh" size={18} /> {isRetrying ? 'Starting…' : ((end.levelPassed ?? end.passed) ? PLAY_AGAIN : 'Retry level')}
        </button>
        {onSeeResults && (
          <button type="button" className="lab-act" onClick={onSeeResults}>
            <Icon name="chart" size={18} /> See results
          </button>
        )}
        <button type="button" className="lab-act lab-act--back" onClick={() => navigate(end.secondary.to)} aria-label={end.secondary.label}>
          <Icon name="arrow-left" size={18} /> <span className="lab-act__long">{end.secondary.label}</span><span className="lab-act__short" aria-hidden="true">Missions</span>
        </button>
      </div>
      {reason && <p id={reasonId} className="lab-actions__reason"><Icon name={end.backToModules ? 'info' : 'lock'} size={14} /> {reason}</p>}
    </div>
  );
}
