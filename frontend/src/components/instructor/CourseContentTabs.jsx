import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import Icon from '../common/Icon.jsx';
import { SelectInput } from '../common/Form.jsx';
import { EmptyState, ErrorState, LoadingState, StatusPill } from '../common/Display.jsx';
import Tabs from '../common/Tabs.jsx';
import { LevelSettingsForm } from '../settings/LevelSettingsForm.jsx';
import { formatDay, formatWhen } from './EditorLine.jsx';
import { CHANGES_NOTE } from '../../constants/gameSettings.js';
import { PASSING_SCORE, XP_PER_LEVEL } from '../../constants/rules.js';
import { getSectionSettings, listSettingSections } from '../../services/gameSettingsService.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import { portalBase } from '../../utils/portalBase.js';

/** Tab names inside Course Content ("rules" is Points and rules). */
export const COURSE_CONTENT_TABS = ['modules', 'lessons', 'missions', 'rules'];

export const TAB_HELP = Object.freeze({
  missions: 'The game levels students play.',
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
        { value: 'missions', label: 'Missions', icon: 'target', count: counts.missions },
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

/** The administrator's level settings for one section: the section list and the settings of every level. */
function useLevelSettings(enabled) {
  const [sections, setSections] = useState(null);
  const [sectionId, setSectionId] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    listSettingSections()
      .then((list) => { setSections(list); if (list[0]) setSectionId(String(list[0]._id)); })
      .catch(setError);
  }, [enabled]);
  const load = useCallback(async () => {
    if (!enabled || !sectionId) return;
    setError(null);
    try {
      setData(await getSectionSettings(sectionId));
    } catch (err) {
      setError(err);
    }
  }, [enabled, sectionId]);
  useEffect(() => { setData(null); load(); }, [load]);
  // Every level by its mission id, numbered across its module as before.
  const levels = useMemo(() => new Map((data?.modules ?? []).flatMap((m) => m.levels.map((l) => [String(l.missionId), l]))), [data]);
  return { sections, sectionId, setSectionId, data, levels, error, reload: load };
}

/**
 * Every mission level. Edit opens the level's content (the lesson's Missions tab). For the
 * administrator, each level also has its settings for one section (pass mark, time, tries,
 * show this level), moved here from the old Game settings page.
 */
export function MissionsTab({ structure, canEdit = false }) {
  const settings = useLevelSettings(canEdit);
  const [openId, setOpenId] = useState('');
  const rows = structure.flatMap((entry) => entry.lessons.flatMap(({ lesson, missions }) => missions.map((mission) => ({ module: entry.module, lesson, mission }))));
  const head = (
    <>
      <p className="cc-tab__help">{TAB_HELP.missions}</p>
    </>
  );
  if (rows.length === 0) return <Card title="Missions" icon="target">{head}<EmptyState icon="target" title="No missions yet" message="Open a lesson and use its Missions tab to add a level." /></Card>;
  return (
    <Card title="Missions" icon="target" className="cc-missions">
      {head}
      {canEdit && (
        <div className="cc-missions__settings">
          {settings.error && !settings.sections && <ErrorState error={settings.error} onRetry={settings.reload} />}
          {settings.sections && settings.sections.length === 0 && <p className="text-muted">Level settings are set per section. There is no section yet.</p>}
          {settings.sections && settings.sections.length > 0 && (
            <>
              <div className="cc-missions__section">
                <SelectInput
                  label="Level settings for section"
                  value={settings.sectionId}
                  onChange={(e) => { settings.setSectionId(e.target.value); setOpenId(''); }}
                  options={settings.sections.map((sec) => ({ value: String(sec._id), label: formatSectionLabel(sec) }))}
                />
              </div>
              <p className="gs-note" role="note"><Icon name="info" size={18} /> {CHANGES_NOTE}</p>
            </>
          )}
        </div>
      )}
      <ul className="cc-missions__list" aria-label="All missions">
        {rows.map(({ module, lesson, mission }) => {
          const id = String(mission._id);
          const level = settings.levels.get(id);
          const isOpen = openId === id && Boolean(level);
          return (
            <li key={id} className="cc-mission">
              <div className="cc-mission__row">
                <span className="cc-mission__text">
                  <strong>{mission.scenarioData?.title ?? `Level ${mission.levelNumber}`}</strong>
                  <span className="text-sm text-muted">Level {mission.levelNumber} · {lesson.title}</span>
                </span>
                {level && (
                  <span className="cc-mission__pills">
                    {level.values.published === false && <StatusPill tone="amber">Hidden</StatusPill>}
                    {Object.keys(level.overrides).length > 0 ? <StatusPill tone="blue">Changed</StatusPill> : <StatusPill tone="neutral">Default</StatusPill>}
                  </span>
                )}
                <span className="cc-mission__actions">
                  {level && (
                    <Button variant="secondary" size="sm" className="touch-44" icon="settings" aria-expanded={isOpen} aria-label={`Settings for ${mission.scenarioData?.title ?? `Level ${mission.levelNumber}`}`} onClick={() => setOpenId(isOpen ? '' : id)}>
                      Settings
                    </Button>
                  )}
                  <Link className="btn btn--secondary btn--sm touch-44" to={`${portalBase()}/course-content/${module._id}/lessons/${lesson._id}?tab=missions`}><Icon name="edit" size={14} /> Edit</Link>
                </span>
              </div>
              {level?.lastChange && (
                <p className="editor-line gs-last-change">
                  Last changed by <span className="editor-line__name" title={level.lastChange.name} tabIndex={0}>{level.lastChange.name}</span> on <time dateTime={level.lastChange.at} title={formatWhen(level.lastChange.at)}>{formatDay(level.lastChange.at)}</time>
                </p>
              )}
              {isOpen && <LevelSettingsForm level={level} sectionId={settings.sectionId} onSaved={settings.reload} />}
            </li>
          );
        })}
      </ul>
      {canEdit && settings.sectionId && !settings.data && !settings.error && <LoadingState compact label="Loading the level settings…" />}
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
    { key: 'passMark', title: 'Pass mark', value: `${PASSING_SCORE}%`, what: canEdit ? 'The score a student needs to pass a mission level and open the next one. You can change it for one level and one section in Missions, Settings.' : 'The score a student needs to pass a mission level and open the next one.' },
    { key: 'missionXp', title: 'Mission XP', value: 'Best run counts', what: 'A passed mission gives XP for its score. Playing again only adds the XP above the best earlier pass, so replaying cannot farm XP.' },
    { key: 'speed', title: 'Bug Lab speed bonus', value: '80% to 100% of the XP', what: 'A fast run earns the full XP and a slow one 80%. Being slow never fails a student: the pass mark uses accuracy only. The matching game also gives a small bonus for time left on its clock.' },
    { key: 'tries', title: 'Tries and time', value: 'Set per level', what: canEdit ? 'Tries per photo and time per specimen are set for each level in Missions, Settings.' : 'Tries per photo and time per specimen are set for each level by the program head.' },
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
