import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../../components/common/Icon.jsx';
import { Avatar, AVATAR_TONES } from '../../../components/common/Display.jsx';
import { timeAgo } from '../../../utils/timeAgo.js';
import { FarmScene, SproutArt } from './OverviewArt.jsx';

export const BATCHES_PATH = '/admin/batches';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function Empty({ children, action }) {
  return (
    <div className="ao-empty">
      <SproutArt />
      <p>{children}</p>
      {action}
    </div>
  );
}

export function WelcomeBanner({ firstName, batch, onBatch, batches, current, children }) {
  return (
    <section className="ao-banner" aria-label="Welcome">
      <div className="ao-banner__text">
        <h1 className="ao-banner__title">Welcome back{firstName ? `, ${firstName}` : ''}</h1>
        <p className="ao-banner__line">Here is how AgriCore is doing today.</p>
        <div className="ao-banner__chips">
          {current && <span className="ao-chip ao-chip--solid"><Icon name="layers" size={16} /> {current}</span>}
          <label className="ao-select">
            <span className="visually-hidden">Show numbers for</span>
            <Icon name="filter" size={16} />
            <select value={batch} onChange={(e) => onBatch(e.target.value)}>
              <option value="all">All batches</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.label}{b.isCurrent ? ' (current)' : ''}</option>)}
            </select>
          </label>
          {children}
        </div>
      </div>
      <div className="ao-banner__art" aria-hidden="true"><FarmScene /></div>
    </section>
  );
}

const TILES = (k) => [
  { key: 'students', label: 'Active students', value: k.activeStudents, icon: 'users', tone: 'green', note: k.newStudentsThisWeek ? `${k.newStudentsThisWeek} new this week` : 'None new this week' },
  { key: 'instructors', label: 'Instructors', value: k.instructors, icon: 'user-check', tone: 'blue', note: k.instructors === 1 ? 'Teaching now' : 'Teaching now' },
  { key: 'sections', label: 'Sections', value: k.sections, icon: 'layers', tone: 'amber', note: 'In this view' },
  { key: 'score', label: 'Average score', value: k.averageScore === null ? 'None yet' : `${k.averageScore}%`, icon: 'target', tone: 'teal', note: k.scoredStudents ? `From ${plural(k.scoredStudents, 'student', 'students')}` : 'No scores yet' },
  { key: 'completion', label: 'Completion rate', value: k.completionRate === null ? 'None yet' : `${k.completionRate}%`, icon: 'trend-up', tone: 'olive', note: 'Lessons finished' },
];

export function KpiRow({ kpis }) {
  const pending = kpis.pendingApprovals;
  return (
    <section className="ao-kpis" aria-label="Key numbers">
      {TILES(kpis).map((t) => (
        <div className={`ao-kpi ao-kpi--${t.tone}`} key={t.key}>
          <span className="ao-kpi__icon" aria-hidden="true"><Icon name={t.icon} size={22} /></span>
          <div className="ao-kpi__body">
            <strong className="ao-kpi__value">{t.value}</strong>
            <span className="ao-kpi__label">{t.label}</span>
            <span className="ao-kpi__note">{t.note}</span>
          </div>
        </div>
      ))}
      <Link to="/admin/instructors" className={`ao-kpi ao-kpi--link ${pending ? 'ao-kpi--alert' : 'ao-kpi--rose'}`} aria-label={`Pending approvals: ${pending}. Open Manage instructors.`}>
        <span className="ao-kpi__icon" aria-hidden="true"><Icon name="user-plus" size={22} /></span>
        <span className="ao-kpi__go" aria-hidden="true"><Icon name="arrow-right" size={18} /></span>
        <div className="ao-kpi__body">
          <strong className="ao-kpi__value">{pending}</strong>
          <span className="ao-kpi__label">Pending approvals</span>
          <span className={`ao-badge ${pending ? 'ao-badge--alert' : ''}`}>{pending ? `${pending} waiting` : 'All caught up'}</span>
        </div>
      </Link>
    </section>
  );
}

export function OverviewCard({ overview, modules }) {
  const tiles = [
    ['Active students', overview.activeStudents, 'users'],
    ['Finished all modules', overview.finishedAll, 'award'],
    ['Average XP', overview.averageXp ?? 'None yet', 'star'],
    ['Need help', overview.needHelp, 'alert'],
  ];
  const summary = modules.length
    ? `Module completion: ${modules.map((m) => `Module ${m.moduleNumber} ${m.title}, ${m.completionRate} percent`).join('; ')}.`
    : 'There are no published modules yet.';
  return (
    <section className="card card--padded ao-card ao-card--overview" aria-labelledby="ao-overview-t">
      <h2 className="ao-card__title" id="ao-overview-t"><Icon name="dashboard" size={18} /> Overview</h2>
      <div className="ao-bigs">
        {tiles.map(([label, value, icon]) => (
          <div className="ao-big" key={label}>
            <Icon name={icon} size={18} />
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <h3 className="ao-sub" id="ao-modules-t">Module completion</h3>
      <p className="ao-hint">How many students finished every level of each module.</p>
      {modules.length === 0 ? (
        <Empty action={<Link className="ao-link" to="/admin/course-content">Open Course Content</Link>}>No published modules yet. Publish a lesson to see progress here.</Empty>
      ) : (
        <>
          <ul className="ao-bars" aria-labelledby="ao-modules-t">
            {modules.map((m) => (
              <li className="ao-bar" key={m.moduleId} title={`${m.cleared} of ${m.students} students finished`}>
                <span className="ao-bar__label"><span className="ao-bar__num">Module {m.moduleNumber}</span> {m.title}</span>
                <span className="ao-bar__track" aria-hidden="true"><span className="ao-bar__fill" style={{ width: `${m.completionRate}%` }} /></span>
                <span className="ao-bar__pct">{m.completionRate}%</span>
              </li>
            ))}
          </ul>
          <p className="visually-hidden">{summary}</p>
        </>
      )}
    </section>
  );
}

const ACTIONS = (batchesPath) => [
  ['Create batch', 'plus', batchesPath],
  ['Manage instructors', 'user-check', '/admin/instructors'],
  ['Manage students', 'id', '/admin/students'],
  ['Course Content', 'folder', '/admin/course-content'],
  ['Manage sections', 'users', '/admin/sections'],
  ['Reports', 'chart', '/admin/reports'],
  ['System settings', 'settings', '/admin/settings'],
  ['Activity log', 'clock', '/admin/activity'],
];

export function QuickActions({ batchesPath = BATCHES_PATH }) {
  return (
    <section className="card card--padded ao-card ao-card--actions" aria-labelledby="ao-actions-t">
      <h2 className="ao-card__title" id="ao-actions-t"><Icon name="sparkles" size={18} /> Quick actions</h2>
      <div className="ao-actions">
        {ACTIONS(batchesPath).map(([label, icon, to]) => (
          <Link className="ao-action" to={to} key={label}>
            <span className="ao-action__icon" aria-hidden="true"><Icon name={icon} size={22} /></span>
            <span className="ao-action__label">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const SLICE_COLORS = ['#0f7a3a', '#c46f05', '#3f6fb5', '#8a5a3c', '#2a9d8f', '#7a8f2a', '#a8456b', '#5b5fc7', '#6b7280'];

export function SectionDonut({ data }) {
  const [picked, setPicked] = useState(null);
  const { total, slices } = data;
  const chosen = slices.find((s) => s.id === picked) ?? null;
  let offset = 0;
  return (
    <section className="card card--padded ao-card" aria-labelledby="ao-donut-t">
      <h2 className="ao-card__title" id="ao-donut-t"><Icon name="layers" size={18} /> Students by section</h2>
      {total === 0 ? (
        <Empty action={<Link className="ao-link" to="/admin/sections">Open Manage sections</Link>}>No students in a section yet. Students show here once they join one.</Empty>
      ) : (
        <div className="ao-donut">
          <div className="ao-donut__chart">
            <svg viewBox="0 0 42 42" role="img" aria-label={`Students by section. ${total} students in total. ${slices.map((s) => `${s.label}: ${s.count}`).join('; ')}.`}>
              <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--gray-150)" strokeWidth="6" />
              {slices.map((s, i) => {
                const share = (s.count / total) * 100;
                const el = (
                  <circle key={s.id} cx="21" cy="21" r="15.915" fill="none" stroke={SLICE_COLORS[i % SLICE_COLORS.length]} strokeWidth={chosen?.id === s.id ? 7.5 : 6}
                    strokeDasharray={`${Math.max(0, share - 0.6)} ${100 - Math.max(0, share - 0.6)}`} strokeDashoffset={25 - offset}
                    opacity={chosen && chosen.id !== s.id ? 0.4 : 1} onClick={() => setPicked(picked === s.id ? null : s.id)}>
                    <title>{`${s.label}: ${plural(s.count, 'student', 'students')}`}</title>
                  </circle>
                );
                offset += share;
                return el;
              })}
            </svg>
            <div className="ao-donut__center" aria-hidden="true">
              <strong>{chosen ? chosen.count : total}</strong>
              <span>{chosen ? 'in this section' : total === 1 ? 'student' : 'students'}</span>
            </div>
          </div>
          <ul className="ao-legend">
            {slices.map((s, i) => (
              <li key={s.id}>
                <button type="button" className={`ao-legend__row ${chosen?.id === s.id ? 'is-on' : ''}`} aria-pressed={chosen?.id === s.id} onClick={() => setPicked(picked === s.id ? null : s.id)}>
                  <span className="ao-dot" style={{ background: SLICE_COLORS[i % SLICE_COLORS.length] }} aria-hidden="true" />
                  <span className="ao-legend__name">{s.label}</span>
                  <strong>{s.count}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function NeedsAttention({ data, rule }) {
  return (
    <section className="card card--padded ao-card" aria-labelledby="ao-attn-t">
      <h2 className="ao-card__title" id="ao-attn-t"><Icon name="alert" size={18} /> Needs attention</h2>
      <p className="ao-hint">Students with an average below {rule.passMark}, or no activity for {rule.inactiveDays} days.</p>
      {data.total === 0 ? (
        <Empty>Nobody needs attention right now. Good work.</Empty>
      ) : (
        <>
          <p className="ao-attn__count"><strong>{data.total}</strong> {data.total === 1 ? 'student needs' : 'students need'} a check</p>
          <ul className="ao-people">
            {data.top.map((p) => (
              <li className="ao-person" key={p.id}>
                <Avatar firstName={p.name.split(' ')[0]} lastName={p.name.split(' ').slice(1).join(' ')} size={40} />
                <div className="ao-person__text">
                  <strong>{p.name}</strong>
                  <span>{p.reason || p.section}</span>
                </div>
              </li>
            ))}
          </ul>
          <Link className="ao-link" to="/admin/performance">View all <Icon name="arrow-right" size={16} /></Link>
        </>
      )}
    </section>
  );
}

const STATUS_TEXT = { active: 'Active', pending: 'Waiting for approval' };

export function InstructorList({ list }) {
  return (
    <section className="card card--padded ao-card" aria-labelledby="ao-inst-t">
      <h2 className="ao-card__title" id="ao-inst-t"><Icon name="user-check" size={18} /> Instructors</h2>
      {list.length === 0 ? (
        <Empty action={<Link className="ao-link" to="/admin/instructors">Open Manage instructors</Link>}>No instructors yet. Approve an instructor request to begin.</Empty>
      ) : (
        <ul className="ao-people ao-people--scroll">
          {list.map((p) => (
            <li className="ao-person" key={p.id}>
              <span className={`avatar avatar--${AVATAR_TONES[p.tone] ?? 'green'} ao-initials`} aria-hidden="true">{p.initials}</span>
              <div className="ao-person__text">
                <strong>{p.name}</strong>
                <span>{plural(p.sections, 'section', 'sections')} | {plural(p.students, 'student', 'students')}</span>
              </div>
              <span className={`ao-status ao-status--${p.status}`}>{STATUS_TEXT[p.status] ?? p.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const DOT = { lesson: 'green', module: 'green', user: 'blue', section: 'amber', setting: 'rose' };

export function Timeline({ rows, now }) {
  return (
    <section className="card card--padded ao-card" aria-labelledby="ao-recent-t">
      <h2 className="ao-card__title" id="ao-recent-t"><Icon name="clock" size={18} /> Recent activity</h2>
      {rows.length === 0 ? (
        <Empty>Nothing yet. Changes to the course and to accounts will show here.</Empty>
      ) : (
        <ul className="ao-timeline" tabIndex={0} aria-label="Recent activity, scrolls">
          {rows.map((r) => (
            <li key={r._id} className="ao-tl">
              <span className={`ao-tl__dot ao-tl__dot--${DOT[r.entityType] ?? 'green'}`} aria-hidden="true" />
              <div>
                <p>{r.summary || `${r.actorName} ${r.action} ${r.entityTitle}`}</p>
                <time dateTime={r.at}>{timeAgo(r.at, now)}</time>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link className="ao-link" to="/admin/activity">View activity log <Icon name="arrow-right" size={16} /></Link>
    </section>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="ao-skeleton" aria-busy="true" aria-label="Loading the overview">
      <span className="cd-skel ao-skel ao-skel--banner" />
      <div className="ao-skel-row">{Array.from({ length: 6 }, (_, i) => <span key={i} className="cd-skel ao-skel ao-skel--tile" />)}</div>
      <div className="ao-skel-cols"><span className="cd-skel ao-skel ao-skel--card" /><span className="cd-skel ao-skel ao-skel--card" /></div>
    </div>
  );
}

