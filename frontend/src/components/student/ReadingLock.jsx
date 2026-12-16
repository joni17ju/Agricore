import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';

/**
 * The mission lock: a module's mission opens only after every lesson of the
 * module is read. Shows how many lessons are read and a button to the next
 * unread lesson. The server checks the same rule when a level starts.
 *
 * @param {{ reading: { read: number, total: number, nextLessonId: string | null }, compact?: boolean }} props
 */
export default function ReadingLock({ reading, compact = false }) {
  return (
    <div className={`reading-lock${compact ? ' is-compact' : ''}`} role="note">
      <span className="reading-lock__icon" aria-hidden="true"><Icon name="lock" size={compact ? 18 : 22} /></span>
      <div className="reading-lock__text">
        <strong>Read the whole module to unlock</strong>
        <span>{reading.read} of {reading.total} lessons read</span>
      </div>
      {reading.nextLessonId && (
        <Button size={compact ? 'md' : 'lg'} variant="secondary" icon="book" to={`/student/lessons/${reading.nextLessonId}`}>Continue reading</Button>
      )}
    </div>
  );
}
