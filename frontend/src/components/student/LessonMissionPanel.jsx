import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../common/Icon.jsx';

const STORAGE_KEY = 'agricore.lesson-mission-panel';

/** Storage can throw (private window, blocked site data); the panel then simply starts open. */
function readClosed() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'closed';
  } catch {
    return false;
  }
}
function writeClosed(closed) {
  try {
    window.localStorage.setItem(STORAGE_KEY, closed ? 'closed' : 'open');
  } catch {
    // The choice still applies for this visit.
  }
}

/** The mission panel's open/closed choice, remembered between visits. */
export function useMissionPanelState() {
  const [closed, setClosed] = useState(readClosed);
  const toggle = () => setClosed((value) => {
    writeClosed(!value);
    return !value;
  });
  return [closed, toggle];
}

/** not started → in progress → cleared, from the student's attempts on the mission's levels. */
export function missionStatus(levels) {
  if (levels.length > 0 && levels.every((level) => level.isPassed)) return 'cleared';
  if (levels.some((level) => level.isPassed || level.bestScore !== null)) return 'in-progress';
  return 'not-started';
}

const STATUS_TEXT = { 'not-started': 'Not started', 'in-progress': 'In progress', cleared: 'Cleared' };

function StatusDot({ status }) {
  return <span className={`status-dot status-dot--${status}`} aria-hidden="true" />;
}

/**
 * "Practice: Mission" side panel: the module's one mission (missions are per
 * module). Locked until every topic of the module is finished; then it shows
 * the levels passed and leads to the level map. The chevron closes it to a
 * slim tab that keeps the status dot visible; the tab reopens it. On narrow
 * layouts the panel always shows in full below the lesson (CSS).
 */
export default function LessonMissionPanel({ module, mission, lessonsLeft, closed, onToggle }) {
  const panelId = useId();
  const levels = mission?.levels ?? [];
  const status = missionStatus(levels);
  const passed = levels.filter((level) => level.isPassed).length;
  const next = levels.find((level) => !level.isPassed && level.state !== 'locked');
  const tabRef = useRef(null);
  const toggleRef = useRef(null);
  const userToggled = useRef(false);

  // After the reader opens or closes the panel, keep keyboard focus on the control that is now visible.
  useEffect(() => {
    if (!userToggled.current) return;
    userToggled.current = false;
    (closed ? tabRef.current : toggleRef.current)?.focus();
  }, [closed]);

  const toggle = () => {
    userToggled.current = true;
    onToggle();
  };
  const mapPath = `/student/modules/${module._id}/mission`;

  return (
    <div className={`mission-dock ${closed ? 'is-closed' : 'is-open'}`}>
      <button
        ref={tabRef}
        type="button"
        className="mission-dock__tab"
        aria-expanded={false}
        aria-controls={panelId}
        aria-label={`Show mission panel. Status: ${STATUS_TEXT[status]}`}
        onClick={toggle}
      >
        <Icon name="chevron-left" size={16} />
        <StatusDot status={status} />
        <span className="mission-dock__tab-text">Mission</span>
      </button>

      <section id={panelId} className="mission-panel" aria-labelledby={`${panelId}-title`}>
        <header className="mission-panel__head">
          <div>
            <p className="mission-panel__kicker">Practice · {mission?.gameLabel} game</p>
            <h2 id={`${panelId}-title`} className="mission-panel__title">{mission?.title ?? 'Mission'}</h2>
          </div>
          <button
            ref={toggleRef}
            type="button"
            className="mission-panel__toggle"
            aria-expanded={true}
            aria-controls={panelId}
            aria-label="Hide mission panel"
            onClick={toggle}
          >
            <Icon name="chevron-right" size={16} />
          </button>
        </header>

        <p className="mission-panel__status">
          <StatusDot status={status} />
          <span>{STATUS_TEXT[status]}</span>
          {levels.length > 0 && <span className="mission-panel__count">{passed} of {levels.length} levels passed</span>}
        </p>

        {levels.length === 0 ? (
          <p className="mission-panel__empty">This module has no mission levels yet.</p>
        ) : !mission.isUnlocked ? (
          <p className="mission-panel__empty"><Icon name="lock" size={14} /> The mission unlocks when you finish every topic of this module ({lessonsLeft} {lessonsLeft === 1 ? 'topic' : 'topics'} left).</p>
        ) : (
          <>
            {next && (
              <Link to={`/student/missions/${next.mission._id}/play`} className="btn btn--primary btn--sm btn--block mission-panel__start">
                {passed ? 'Continue' : 'Start'}: Level {next.position}
              </Link>
            )}
            <Link to={mapPath} className="btn btn--secondary btn--sm btn--block mission-panel__start">Open the level map</Link>
          </>
        )}
      </section>
    </div>
  );
}
