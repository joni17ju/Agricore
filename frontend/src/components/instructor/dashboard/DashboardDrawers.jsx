import Modal from '../../common/Modal.jsx';
import Icon from '../../common/Icon.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { getDashboardLesson, getDashboardStudent } from '../../../services/classDashboardService.js';
import { StatusChip } from './DashboardChrome.jsx';
import { basedOn, lastActiveText, shortDate, students } from './dashboardText.js';

function DrawerBody({ state, children }) {
  if (state.isLoading && !state.data) return <div className="cd-drawer__loading" aria-busy="true"><span className="cd-skel cd-skel--line" /><span className="cd-skel cd-skel--line" /><span className="cd-skel cd-skel--line" /></div>;
  if (state.error) return <p className="cd-empty"><Icon name="alert" size={20} /> {state.error.message}</p>;
  return state.data ? children(state.data) : null;
}

/** One student: why this status, module progress and recent attempts. */
export function StudentDrawer({ studentId, onClose }) {
  const state = useAsync(() => (studentId ? getDashboardStudent(studentId) : Promise.resolve(null)), [studentId]);
  const name = state.data?.student?.name ?? 'Student';
  return (
    <Modal isOpen={Boolean(studentId)} onClose={onClose} title={name} placement="drawer" label={`Details for ${name}`}>
      <DrawerBody state={state}>
        {(d) => (
          <div className="cd-drawer">
            <div className="cd-drawer__status">
              <StatusChip status={d.student.status} label={d.student.statusLabel} />
              <span>{d.student.section}</span>
            </div>
            <p className="cd-drawer__why"><strong>Why this status:</strong> {d.why}.</p>
            <dl className="cd-drawer__stats">
              <div><dt>Progress</dt><dd>{d.student.progressPercent}%</dd></div>
              <div><dt>Average score</dt><dd>{d.student.averageScore === null ? 'No score' : `${d.student.averageScore}%`}</dd></div>
              <div><dt>Missions passed</dt><dd>{d.student.missionsPassed} of {d.student.missionsTotal}</dd></div>
              <div><dt>Last active</dt><dd>{lastActiveText(d.student.daysInactive)}</dd></div>
            </dl>
            <h3>Module progress</h3>
            <ul className="cd-hbars cd-hbars--drawer">
              {d.modules.map((m) => (
                <li key={m.moduleId}>
                  <div className="cd-hbars__label"><strong>Module {m.moduleNumber}</strong> {m.title}</div>
                  <div className="cd-hbars__track" role="img" aria-label={`${m.completedLessons} of ${m.totalLessons} lessons done`}>
                    <span className="cd-hbars__fill" style={{ width: `${m.totalLessons ? Math.round((m.completedLessons / m.totalLessons) * 100) : 0}%` }} />
                  </div>
                  <div className="cd-hbars__value">
                    {m.completedLessons} of {m.totalLessons} lessons, {m.passedLevels} of {m.totalLevels} levels
                    {m.isCleared && <span className="cd-tag cd-tag--good"><Icon name="check" size={12} /> Cleared</span>}
                  </div>
                </li>
              ))}
            </ul>
            <h3>Recent attempts</h3>
            {d.recent.length === 0 ? <p className="text-muted">No attempts yet.</p> : (
              <ul className="cd-attempts">
                {d.recent.map((a) => (
                  <li key={a.id}>
                    <span className="cd-attempts__what">{a.lesson}{a.level ? `, level ${a.level}` : ''}</span>
                    <span className={`cd-attempts__score ${a.isPassed ? 'is-pass' : 'is-miss'}`}>
                      <Icon name={a.isPassed ? 'check' : 'x'} size={14} /> {a.score}% {a.isPassed ? 'passed' : 'not passed'}
                    </span>
                    <span className="cd-attempts__when">{shortDate(a.attemptedAt)}</span>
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
