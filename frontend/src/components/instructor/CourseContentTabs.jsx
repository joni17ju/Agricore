import { Link } from 'react-router-dom';
import Card from '../common/Card.jsx';
import Icon from '../common/Icon.jsx';
import { EmptyState, StatusPill } from '../common/Display.jsx';
import Tabs from '../common/Tabs.jsx';
import { portalBase } from '../../utils/portalBase.js';

/** Tab names inside Course Content. "rules" is for the administrator only. */
export const COURSE_CONTENT_TABS = ['modules', 'lessons', 'missions', 'rules'];

export function CourseContentTabBar({ value, onChange, adminRole, counts }) {
  return (
    <Tabs
      label="Course Content sections"
      value={value}
      onChange={onChange}
      tabs={[
        { value: 'modules', label: 'Modules', icon: 'folder', count: counts.modules },
        { value: 'lessons', label: 'Lessons', icon: 'file', count: counts.lessons },
        { value: 'missions', label: 'Missions', icon: 'target', count: counts.missions },
        adminRole && { value: 'rules', label: 'Game rules', icon: 'settings' },
      ].filter(Boolean)}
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

/** Every mission level, each opening its lesson on the Missions tab. */
export function MissionsTab({ structure }) {
  const rows = structure.flatMap((entry) => entry.lessons.flatMap(({ lesson, missions }) => missions.map((mission) => ({ module: entry.module, lesson, mission }))));
  if (rows.length === 0) return <Card title="Missions" icon="target"><EmptyState icon="target" title="No missions yet" message="Open a lesson and use its Missions tab to add a level." /></Card>;
  return (
    <Card title="Missions" icon="target">
      <ul className="archived-list" aria-label="All missions">
        {rows.map(({ module, lesson, mission }) => (
          <li key={mission._id}>
            <span>
              <strong>{mission.scenarioData?.title ?? `Level ${mission.levelNumber}`}</strong>
              <span className="text-sm text-muted"> · Level {mission.levelNumber} · {lesson.title}</span>
            </span>
            <Link className="btn btn--secondary btn--sm touch-44" to={`${portalBase()}/course-content/${module._id}/lessons/${lesson._id}?tab=missions`}><Icon name="edit" size={14} /> Open</Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Administrator only: where the XP values, pass mark and bonus caps live. */
export function RulesTab() {
  return (
    <Card title="Game rules" icon="settings">
      <p className="text-muted">XP values, the pass mark and the bonus caps are set by the administrator for the whole course.</p>
      <p><Link className="btn btn--primary touch-44" to="/admin/game-settings"><Icon name="settings" size={16} /> Open game rules</Link></p>
    </Card>
  );
}
