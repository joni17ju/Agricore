import { Link } from 'react-router-dom';
import Card from '../common/Card.jsx';
import Icon from '../common/Icon.jsx';
import { EmptyState, StatusPill } from '../common/Display.jsx';
import Tabs from '../common/Tabs.jsx';
import { PASSING_SCORE, XP_PER_LEVEL } from '../../constants/rules.js';
import '../settings/gameSettings.css';
import { portalBase } from '../../utils/portalBase.js';

/** Tab names inside Course Content ("rules" is Points and rules). */
export const COURSE_CONTENT_TABS = ['modules', 'lessons', 'rules'];

export const TAB_HELP = Object.freeze({
  rules: 'How points, bonuses and the pass mark work for every mission.',
});

/*
 * Lesson XP for the 4 A's steps. KEEP IN STEP with backend/utils/lessonXp.js
 * (LESSON_STEP_XP and LESSON_XP_CAP); backend/test/gameScreens.test.js checks they match.
 */
export const LESSON_STEP_XP = Object.freeze({ activity: 5, analysis: 10, abstraction: 5, application: 10, bonus: 10 });
export const LESSON_XP_CAP = 40;

export function CourseContentTabBar({ value, onChange, counts }) {
  return (
    <Tabs
      label="Course Content sections"
      value={value}
      onChange={onChange}
      tabs={[
        { value: 'modules', label: 'Modules', icon: 'folder', count: counts.modules },
        { value: 'lessons', label: 'Lessons', icon: 'file', count: counts.lessons },
        { value: 'rules', label: 'Points and rules', icon: 'settings' },
      ]}
    />
  );
}

/** Every lesson of every module in one list, each opening its editor. */
export function LessonsTab({ structure }) {
  const rows = structure.flatMap((entry) => entry.lessons.map((row) => ({ module: entry.module, ...row })));
  if (rows.length === 0) return <Card title="Lessons" icon="file"><EmptyState icon="file" title="No lessons yet" message="Open a module in the Modules tab to add the first lesson." /></Card>;
  return (
    <Card title="Lessons" icon="file">
      <ul className="archived-list" aria-label="All lessons">
        {rows.map(({ module, lesson }) => (
          <li key={lesson._id}>
            <span>
              <strong>{lesson.title}</strong>
              <span className="text-sm text-muted"> · Module {module.moduleNumber}: {module.title}</span>
            </span>
            <span className="row">
              <StatusPill tone={lesson.isPublished === false ? 'amber' : 'green'}>{lesson.isPublished === false ? 'Unpublished' : 'Published'}</StatusPill>
              <Link className="btn btn--secondary btn--sm touch-44" to={`${portalBase()}/course-content/${module._id}/lessons/${lesson._id}`}><Icon name="edit" size={14} /> Open</Link>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The rules of the whole game, in plain words. The numbers are fixed in the code, so they are read only here. */
export function RulesTab({ canEdit = false }) {
  const steps = `Activity ${LESSON_STEP_XP.activity}, Analysis ${LESSON_STEP_XP.analysis}, Abstraction ${LESSON_STEP_XP.abstraction}, Application ${LESSON_STEP_XP.application}`;
  const rules = [
    { key: 'lessonXp', title: 'Lesson XP', value: steps, what: "Students earn XP once for each of the 4 A's steps of a lesson." },
    { key: 'bonus', title: 'Lesson bonus', value: `${LESSON_STEP_XP.bonus} XP`, what: 'Extra XP when all four steps of a lesson are finished. It is paid once.' },
    { key: 'cap', title: 'Most XP per lesson', value: `${LESSON_XP_CAP} XP`, what: 'A lesson never pays more than this, however many times it is opened.' },
    { key: 'passMark', title: 'Pass mark', value: `${PASSING_SCORE}%`, what: canEdit ? 'The score a student needs to pass a mission level and open the next one. You can change it for one level and one section in the Mission tab of the module, Settings.' : 'The score a student needs to pass a mission level and open the next one.' },
    { key: 'missionXp', title: 'Mission XP', value: 'Best run counts', what: 'A passed mission gives XP for its score. Playing again only adds the XP above the best earlier pass, so replaying cannot farm XP.' },
    { key: 'speed', title: 'Bug Lab speed bonus', value: '80% to 100% of the XP', what: 'A fast run earns the full XP and a slow one 80%. Being slow never fails a student: the pass mark uses accuracy only. The matching game also gives a small bonus for time left on its clock.' },
    { key: 'tries', title: 'Tries and time', value: 'Set per level', what: canEdit ? 'Tries per photo and time per specimen are set for each level in the Mission tab of the module, Settings.' : 'Tries per photo and time per specimen are set for each level by the program head.' },
    { key: 'levels', title: 'Student level', value: `Every ${XP_PER_LEVEL} XP`, what: 'A student goes up one level for every 500 XP in total.' },
  ];
  return (
    <Card title="Points and rules" icon="settings" className="cc-rules">
      <p className="cc-tab__help">{TAB_HELP.rules}</p>
      {!canEdit && <p className="text-muted text-sm">Read only. The program head sets these rules.</p>}
      <dl className="cc-rules__list">
        {rules.map((rule) => (
          <div className="cc-rule" key={rule.key} data-rule={rule.key}>
            <dt className="cc-rule__title">{rule.title}</dt>
            <dd className="cc-rule__value">{rule.value}</dd>
            <dd className="cc-rule__what"><span className="cc-rule__label">What this does:</span> {rule.what}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
