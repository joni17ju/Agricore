/**
 * Instructor analytics widgets (Proposal Figs 24, 27).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PERFORMANCE_RULES, PERFORMANCE_STATUS, PERFORMANCE_STATUS_LABELS } from '../../constants/rules.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import { Avatar, EmptyState, StatusPill } from '../common/Display.jsx';
import { SelectInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import { ProgressBar } from '../common/Progress.jsx';

// Red is only for "Needs help". Finished and On track are never red.
const STATUS_TONES = {
  [PERFORMANCE_STATUS.NEEDS_HELP]: 'red',
  [PERFORMANCE_STATUS.NOT_STARTED]: 'neutral',
  [PERFORMANCE_STATUS.ON_TRACK]: 'green',
  [PERFORMANCE_STATUS.FINISHED]: 'green',
};
const STATUS_ICONS = {
  [PERFORMANCE_STATUS.NEEDS_HELP]: 'alert',
  [PERFORMANCE_STATUS.NOT_STARTED]: 'clock',
  [PERFORMANCE_STATUS.ON_TRACK]: 'check',
  [PERFORMANCE_STATUS.FINISHED]: 'award',
};

export function PerformancePill({ status }) {
  return (
    <StatusPill tone={STATUS_TONES[status]} icon={STATUS_ICONS[status]}>
      {PERFORMANCE_STATUS_LABELS[status]}
    </StatusPill>
  );
}

export const progressTone = (status) =>
  status === PERFORMANCE_STATUS.NEEDS_HELP ? 'red' : status === PERFORMANCE_STATUS.NOT_STARTED ? 'amber' : 'dark';

export function SectionFilter({ sections, value, onChange, allLabel = 'All Sections' }) {
  return (
    <div className="inline-select">
      <SelectInput
        aria-label="Filter by section"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        options={[{ value: '', label: allLabel }, ...sections.map((section) => ({ value: section._id, label: formatSectionLabel(section) }))]}
      />
    </div>
  );
}

const plural = (n, one, many) => (n === 1 ? one : many);

export function SyllabusAnalytics({ summary, moduleCompletionRates }) {
  /*
   * Where the class actually stalls: the largest fall between two consecutive modules
   * (the last modules sit at 0% only because nobody has reached them yet).
   * Only real, published modules are in this list.
   */
  const dropOff = moduleCompletionRates.reduce((worst, entry, index) => {
    if (index === 0) return worst;
    const previous = moduleCompletionRates[index - 1];
    const fall = previous.completionRate - entry.completionRate;
    return fall > (worst?.fall ?? 0) ? { previous, entry, fall } : worst;
  }, null);
  const mark = summary.passMark ?? PERFORMANCE_RULES.passMark;
  const score = summary.averageAssessmentScore;
  const cleared = summary.averageModuleCompletion;
  const students = summary.totalStudents;
  const clearedStudents = Math.round((cleared / 100) * students);
  return (
    <div className="syllabus-analytics">
      <div className="score-block">
        <h3>Average score</h3>
        <p className="score-block__value"><strong>{score}%</strong> <span>pass mark {mark}%</span></p>
        <div className="pass-marker" role="img" aria-label={`Average score ${score} percent. The pass mark is ${mark} percent.`}>
          <div className="pass-marker__fill" style={{ width: `${Math.min(100, score)}%` }} />
          <div className="pass-marker__mark" style={{ left: `${mark}%` }} />
        </div>
        <p className="panel-note panel-note--sub">
          {score >= mark ? 'The class is above the pass mark on average.' : 'The class is below the pass mark on average.'} The line marks the pass mark.
        </p>
      </div>
      <div className="score-block">
        <h3>Module completion</h3>
        <p className="score-block__value"><strong>{cleared}%</strong> <span>{clearedStudents} of {students} {plural(students, 'student', 'students')} on average</span></p>
      </div>
      <div className="module-completion">
        {dropOff && (
          <p className="panel-note panel-note--sub">
            Biggest drop-off: {dropOff.previous.completionRate}% cleared Module {dropOff.previous.moduleNumber},
            but only {dropOff.entry.completionRate}% cleared Module {dropOff.entry.moduleNumber}.
          </p>
        )}
        {moduleCompletionRates.map((module) => (
          <div key={module.moduleId} className="module-completion__row">
            <ProgressBar value={module.completionRate} size="sm" tone="dark" label={`Module ${module.moduleNumber}: ${module.title}`} showValue />
            <span className="module-completion__count">{module.clearedCount} of {module.studentCount} {plural(module.studentCount, 'student', 'students')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One lesson row of "Lessons to reteach". Tap it to see the levels students missed most (numbers only). */
function ReteachRow({ spot, index }) {
  const [open, setOpen] = useState(false);
  const few = spot.studentsAttempted < PERFORMANCE_RULES.fewStudents;
  const hardest = [...(spot.levels ?? [])].filter((level) => level.students > 0).sort((a, b) => (a.firstTryPassRate ?? 101) - (b.firstTryPassRate ?? 101));
  return (
    <li className="anim-fade-up" style={{ '--i': index }}>
      <button type="button" className="reteach__row" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="blindspots__rank">{index + 1}</span>
        <span className="reteach__text">
          <strong>Lesson {spot.module.moduleNumber}.{spot.lessonNumber}: {spot.title}</strong>
          <small>
            based on {spot.studentsAttempted} {plural(spot.studentsAttempted, 'student', 'students')} · first try pass rate {spot.firstAttemptPassRate ?? 0}%
            {few && <> · <StatusPill tone="amber">Few students</StatusPill></>}
          </small>
        </span>
        <StatusPill tone={spot.averageScore < PERFORMANCE_RULES.passMark ? 'red' : 'amber'}>{spot.averageScore}%</StatusPill>
      </button>
      {open && (
        <ul className="reteach__levels">
          {hardest.length === 0 && <li>No level results yet.</li>}
          {hardest.map((level) => (
            <li key={level.missionId}>
              Level {level.levelNumber}: first try pass rate {level.firstTryPassRate ?? 0}%, average {level.averageScore ?? 0}% ({level.students} {plural(level.students, 'student', 'students')})
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function LessonsToReteach({ reteach, watchList }) {
  if (reteach.length === 0 && watchList.length === 0) {
    return <EmptyState icon="check-circle" title="No lesson results yet" message="Results appear once students attempt missions." />;
  }
  return (
    <>
      <p className="panel-note panel-note--sub">The lowest scoring lessons across your students</p>
      {reteach.length > 0 ? (
        <ol className="reteach">{reteach.map((spot, index) => <ReteachRow key={spot.lessonId} spot={spot} index={index} />)}</ol>
      ) : (
        <>
          <p className="panel-note"><Icon name="check-circle" size={16} /> No blind spots: every lesson is above the pass mark.</p>
          <h4 className="reteach__watch">Watch list</h4>
          <ol className="reteach">{watchList.map((spot, index) => <ReteachRow key={spot.lessonId} spot={spot} index={index} />)}</ol>
        </>
      )}
    </>
  );
}

const FILTERS = {
  all: () => true,
  'needs-help': (row) => row.status === PERFORMANCE_STATUS.NEEDS_HELP,
  inactive: (row) => row.inactive,
  'not-started': (row) => row.status === PERFORMANCE_STATUS.NOT_STARTED,
  finished: (row) => row.status === PERFORMANCE_STATUS.FINISHED,
};
export const FILTER_LABELS = { all: 'All students', 'needs-help': 'Students who need help', inactive: 'Students with no activity for 7 days or more', 'not-started': 'Students who have not started', finished: 'Students who finished' };
export const applyStudentFilter = (rows, filter) => rows.filter(FILTERS[filter] ?? FILTERS.all);

const lastActive = (row) => (row.metrics.lastActiveAt ? new Date(row.metrics.lastActiveAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Never');

export function StudentsFirstList({ rows, filter = 'all', onClearFilter, limit = 5 }) {
  const shown = applyStudentFilter(rows, filter);
  return (
    <>
      <p className="panel-note">Students who need help come first, then the rest, so you know who to talk to today.</p>
      {filter !== 'all' && (
        <div className="students-first__filter">
          <StatusPill tone="neutral" icon="filter">{FILTER_LABELS[filter]}: {shown.length}</StatusPill>
          <button type="button" className="btn btn--ghost btn--sm btn-touch" onClick={onClearFilter}>Show everyone</button>
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyState icon="users" title={rows.length === 0 ? 'No students yet' : 'Nobody here'} message={rows.length === 0 ? 'Share the section with your students.' : 'No student matches this filter.'} />
      ) : (
        <ul className="student-progress">
          {shown.slice(0, limit).map((row, index) => (
            <li key={row.student._id} className="anim-fade-up" style={{ '--i': index }}>
              <Avatar firstName={row.student.firstName} lastName={row.student.lastName} size={42} src={row.student.avatarUrl} />
              <div className="student-progress__main">
                <div className="student-progress__top">
                  <strong>{row.student.firstName} {row.student.lastName}</strong>
                  <span>{row.metrics.progressPercent}%</span>
                </div>
                <PerformancePill status={row.status} />
                <p className="student-progress__reason">{row.reason}</p>
                <span className="student-progress__meta">Last active: {lastActive(row)}</span>
                <ProgressBar value={row.metrics.progressPercent} size="sm" tone={progressTone(row.status)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link to="/instructor/roster" className="student-progress__more btn-touch">View full roster <Icon name="arrow-right" size={14} /></Link>
    </>
  );
}

/** Topic mastery heatmap: one cell per lesson, grouped by module. */
export function MasteryHeatmap({ lessonMastery }) {
  const modules = [];
  for (const entry of lessonMastery) {
    let group = modules.find((m) => m.module._id === entry.moduleId);
    if (!group) {
      group = { module: entry.module, lessons: [] };
      modules.push(group);
    }
    group.lessons.push(entry);
  }
  return (
    <div className="heatmap">
      <div className="heatmap__legend">
        {[['mastered', 'Mastered ≥85%'], ['proficient', 'Proficient ≥70%'], ['developing', 'Developing ≥55%'], ['struggling', 'Struggling'], ['none', 'No attempts']].map(([key, label]) => (
          <span key={key}><i className={`heat heat--${key}`} /> {label}</span>
        ))}
      </div>
      {modules.map((group) => (
        <div key={group.module._id} className="heatmap__row">
          <span className="heatmap__module">M{group.module.moduleNumber}</span>
          <div className="heatmap__cells">
            {group.lessons.map((lesson, index) => (
              <div
                key={lesson.lessonId}
                className={`heatmap__cell heat--${lesson.band?.key ?? 'none'} anim-scale-in`}
                style={{ '--i': index }}
                title={`${lesson.title}: ${lesson.averageScore !== null ? `${lesson.averageScore}% average` : 'no attempts yet'} · ${lesson.studentsAttempted} students`}
              >
                <strong>Lesson {group.module.moduleNumber}.{lesson.lessonNumber}</strong>
                <span>{lesson.title}</span>
                <em>{lesson.averageScore !== null ? `${lesson.averageScore}%` : 'None'}</em>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** "School year" filter (the current one is marked). value '' means every school year. */
export function SchoolYearFilter({ years, value, onChange }) {
  if (!years.length) return null;
  return (
    <div className="inline-select">
      <SelectInput
        aria-label="Filter by school year"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        options={[{ value: '', label: 'All school years' }, ...years.map((y) => ({ value: y._id, label: y.isCurrent ? `${y.name} (current)` : y.name }))]}
      />
    </div>
  );
}
