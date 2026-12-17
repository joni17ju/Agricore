import Modal from '../../common/Modal.jsx';
import Icon from '../../common/Icon.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { getDashboardLesson } from '../../../services/classDashboardService.js';
import { basedOn, students } from './dashboardText.js';

function DrawerBody({ state, children }) {
  if (state.isLoading && !state.data) return <div className="cd-drawer__loading" aria-busy="true"><span className="cd-skel cd-skel--line" /><span className="cd-skel cd-skel--line" /><span className="cd-skel cd-skel--line" /></div>;
  if (state.error) return <p className="cd-empty"><Icon name="alert" size={20} /> {state.error.message}</p>;
  return state.data ? children(state.data) : null;
}

/** One lesson: its levels, those missed most on the first try first. Numbers only, no answer keys. */
export function LessonDrawer({ lessonId, filters, onClose }) {
  const state = useAsync(() => (lessonId ? getDashboardLesson(lessonId, filters) : Promise.resolve(null)), [lessonId, filters.section, filters.range]);
  const title = state.data ? `Module ${state.data.lesson.moduleNumber}, Lesson ${state.data.lesson.lessonNumber}` : 'Lesson';
  return (
    <Modal isOpen={Boolean(lessonId)} onClose={onClose} title={title} placement="drawer" label={`Details for ${title}`}>
      <DrawerBody state={state}>
        {(d) => (
          <div className="cd-drawer">
            <p className="cd-drawer__lesson">{d.lesson.title}</p>
            <dl className="cd-drawer__stats">
              <div><dt>Class average</dt><dd>{d.averageScore === null ? 'No scores' : `${d.averageScore}%`}</dd></div>
              <div><dt>First try pass rate</dt><dd>{d.firstTryPassRate === null ? 'No tries' : `${d.firstTryPassRate}%`}</dd></div>
              <div><dt>Students</dt><dd>{d.students}</dd></div>
            </dl>
            <h3>Levels students missed most</h3>
            <p className="text-muted">The game keeps each student's score, not their answer to each question, so this lists the lesson's levels with the lowest first try pass rate first.</p>
            {d.levels.length === 0 ? <p className="text-muted">This lesson has no mission levels yet.</p> : (
              <ul className="cd-levels">
                {d.levels.map((l) => (
                  <li key={l.missionId}>
                    <strong>Level {l.levelNumber}</strong>
                    {l.students === 0 ? <span>No tries yet.</span> : (
                      <span>
                        {l.missedFirstTry} of {students(l.students)} missed it on the first try. Average {l.averageScore}%, {basedOn(l.students)}.
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DrawerBody>
    </Modal>
  );
}
