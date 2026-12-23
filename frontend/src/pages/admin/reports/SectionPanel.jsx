import { useMemo, useState } from 'react';
import BatchBadge from '../../../components/common/BatchBadge.jsx';
import Icon from '../../../components/common/Icon.jsx';
import Modal from '../../../components/common/Modal.jsx';
import StudentAvatar from '../../../components/common/StudentAvatar.jsx';
import { DownloadError, PREPARING, useDownload } from '../../../components/reports/exportParts.jsx';
import Button from '../../../components/common/Button.jsx';
import StudentDetailDrawer, { useStudentDrawer } from '../../../components/instructor/studentDetail/StudentDetailDrawer.jsx';
import { detailContext } from '../../../services/studentDetailService.js';
import { downloadAdminReport } from '../../../services/reportsService.js';
import { PASS_MARK } from '../../../utils/studentStatus.js';
import { timeAgo } from '../../../utils/timeAgo.js';
import { RemarksChip, ScoreChip } from './GradesTable.jsx';
import { students } from './reportsText.js';

const FILTERS = ['All', 'Passed', 'In progress', 'Needs help', 'Not started'];
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'score', label: 'Score' },
  { value: 'progress', label: 'Progress' },
  { value: 'active', label: 'Last active' },
];

const fullName = (r) => `${r.firstName} ${r.lastName}`.trim();
const avatarOf = (r) => ({ name: fullName(r), initials: r.initials, avatarColor: r.avatarColor, avatar: r.avatar });

/** Name A to Z; score, progress and last active from high to low (blanks last). */
export function sortPanelRows(rows, sort) {
  const num = (r) => (sort === 'score' ? r.overall : sort === 'progress' ? r.completion : sort === 'active' ? (r.lastActiveAt ? new Date(r.lastActiveAt).getTime() : null) : null);
  return [...rows].sort((a, b) => {
    if (sort === 'name') return fullName(a).localeCompare(fullName(b), 'en', { sensitivity: 'base' });
    const x = num(a);
    const y = num(b);
    if (x === y) return fullName(a).localeCompare(fullName(b), 'en', { sensitivity: 'base' });
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return y - x;
  });
}

/** Up to four profile circles and "+2" for the rest. */
function AvatarStack({ rows }) {
  const shown = rows.slice(0, 4);
  const more = rows.length - shown.length;
  if (!rows.length) return null;
  return (
    <div className="sp-stack" aria-label={`${students(rows.length)} in this section`}>
      {shown.map((r) => <StudentAvatar key={r.id} student={avatarOf(r)} size={36} className="sp-stack__item" />)}
      {more > 0 && <span className="sp-stack__more" aria-hidden="true">+{more}</span>}
    </div>
  );
}

function StatTile({ label, value }) {
  return (
    <div className="sp-stat">
      <span className="sp-stat__label">{label}</span>
      <strong className="sp-stat__value">{value}</strong>
    </div>
  );
}

/** A small seedling for the empty state (drawn here, no text inside). */
function Sprout() {
  return (
    <svg className="sp-empty__art" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="20" ry="5" fill="var(--earth-soft, #e8dcc8)" />
      <path d="M32 54V30" stroke="var(--green-700)" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 36c-10 0-15-6-15-14 9 0 15 5 15 14z" fill="var(--green-500)" />
      <path d="M32 31c0-9 6-15 16-15 0 9-6 15-16 15z" fill="var(--green-700)" />
    </svg>
  );
}

function StudentRow({ row, onOpen }) {
  const done = row.completion ?? 0;
  return (
    <li>
      <button type="button" className="sp-row" onClick={(e) => onOpen(row.id, e.currentTarget)} aria-label={`Open details for ${fullName(row)}`}>
        <StudentAvatar student={avatarOf(row)} size={40} className="sp-row__avatar" />
        <span className="sp-row__who">
          <strong className="sp-row__name">{fullName(row)}</strong>
          {row.email && <span className="sp-row__email">{row.email}</span>}
        </span>
        <span className="sp-row__progress">
          <span className="sp-row__track" aria-hidden="true"><span className={`sp-row__fill ${done < PASS_MARK ? 'is-low' : ''}`} style={{ width: `${done}%` }} /></span>
          <span className="sp-row__done">{done}% done</span>
        </span>
        <span className="sp-row__chips">
          <ScoreChip value={row.overall} label="Overall average" />
          <RemarksChip value={row.remarks} />
        </span>
        <span className="sp-row__meta">
          <span>{(row.xp ?? 0).toLocaleString()} XP</span>
          <span>{row.lastActiveAt ? timeAgo(row.lastActiveAt) : 'Never active'}</span>
        </span>
        <Icon name="chevron-right" size={18} className="sp-row__go" />
      </button>
    </li>
  );
}

/**
 * The students of one section, like the roster: profile circles, search, sort and status chips.
 * A row opens the same student drawer as Student Performance.
 */
export default function SectionPanel({ section, rows, filters, loading = false, onClose }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('name');
  const [status, setStatus] = useState('All');
  const drawer = useStudentDrawer();
  const mine = useMemo(() => rows.filter((r) => r.sectionId === section?.id), [rows, section]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f, f === 'All' ? mine.length : mine.filter((r) => r.remarks === f).length])), [mine]);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return sortPanelRows(mine.filter((r) => (status === 'All' || r.remarks === status)
      && (!term || `${fullName(r)} ${r.lastName}, ${r.firstName} ${r.email ?? ''}`.toLowerCase().includes(term))), sort);
  }, [mine, q, sort, status]);
  const download = useDownload((format) => downloadAdminReport({ type: 'gradebook', format, filters: { ...filters, section: section.id } }));

  return (
    <>
      <Modal isOpen={Boolean(section)} onClose={onClose} placement="drawer" bare label={section ? `Students in ${section.section}` : 'Section'} className="sp-panel">
        {section && (
          <>
            <header className="sp-head">
              <div className="sp-head__top">
                <div className="sp-head__text">
                  <h2 className="sp-head__title"><BatchBadge section={section.section} batch={section.batch} /></h2>
                  <p className="sp-head__line">{students(section.students)}{section.batch ? ` | ${section.batch}` : ''}</p>
                </div>
                <button type="button" className="sp-close" onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button>
              </div>
              <AvatarStack rows={mine} />
              <div className="sp-stats">
                <StatTile label="Students" value={section.students} />
                <StatTile label="Average score" value={section.averageScore === null ? 'None' : section.averageScore} />
                <StatTile label="Completion" value={`${section.completion ?? 0}%`} />
              </div>
              <div className="sp-head__actions">
                <Button variant="secondary" className="btn-touch" icon="file" isLoading={download.busy === 'csv'} disabled={Boolean(download.busy) || !section.students} onClick={() => download.start('csv')}>
                  {download.busy ? PREPARING : 'Download CSV'}
                </Button>
                <DownloadError error={download.error} onRetry={download.start} />
              </div>
            </header>

            <div className="sp-tools">
              <label className="rp-search sp-search">
                <Icon name="search" size={16} />
                <span className="sr-only">Search students</span>
                <input type="search" value={q} placeholder="Search by name or email" onChange={(e) => setQ(e.target.value)} />
              </label>
              <label className="sr-only" htmlFor="sp-sort">Sort by</label>
              <select id="sp-sort" className="rp-select sp-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((s) => <option key={s.value} value={s.value}>Sort: {s.label}</option>)}
              </select>
              <div className="sp-chips" role="group" aria-label="Show students by status">
                {FILTERS.map((f) => (
                  <button key={f} type="button" className="sp-chip" aria-pressed={status === f} onClick={() => setStatus(f)}>
                    {f} <span className="sp-chip__count">{counts[f]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="sp-body">
              {loading ? (
                <ul className="sp-list" aria-busy="true" aria-label="Loading students">
                  {Array.from({ length: 4 }, (_, i) => <li key={i}><span className="sp-skel" /></li>)}
                </ul>
              ) : mine.length === 0 ? (
                <div className="sp-empty"><Sprout /><p>No students in this section yet.</p></div>
              ) : shown.length === 0 ? (
                <div className="sp-empty"><Icon name="search" size={28} /><p>No student matches. Clear the search or pick another status.</p></div>
              ) : (
                <ul className="sp-list" aria-label="Students">
                  {shown.map((r) => <StudentRow key={r.id} row={r} onOpen={(id) => drawer.open(id)} />)}
                </ul>
              )}
            </div>
          </>
        )}
      </Modal>
      <StudentDetailDrawer studentId={drawer.studentId} context={detailContext('performance', { section: section?.id })} onClose={drawer.close} onNavigate={drawer.open} />
    </>
  );
}
