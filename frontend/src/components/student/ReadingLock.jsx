import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';

/**
 * The mission lock: a module's mission opens only after every lesson of the
 * module is read. Shows how many lessons are read and a button to the next
 * unread lesson. The server checks the same rule when a level starts.
 *
 * @param {{ reading: { read: number, total: number, nextLessonId: string | null }, moduleNumber?: number, compact?: boolean }} props
 */
export default function ReadingLock({ reading, moduleNumber = null, compact = false }) {
  return (
    <div className={`reading-lock${compact ? ' is-compact' : ''}`} role="note">
      <span className="reading-lock__icon" aria-hidden="true"><Icon name="lock" size={compact ? 18 : 22} /></span>
      <div className="reading-lock__text">
        <strong>{moduleNumber ? `Finish all topics of Module ${moduleNumber} to unlock.` : 'Finish all topics of this module to unlock.'}</strong>
        <span>{reading.read} of {reading.total} topics done</span>
      </div>
      {reading.nextLessonId && (
        <Button size={compact ? 'md' : 'lg'} variant="secondary" icon="book" to={`/student/lessons/${reading.nextLessonId}`}>Continue reading</Button>
      )}
    </div>
  );
}
