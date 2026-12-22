import { useMemo } from 'react';
import Button from '../../../components/common/Button.jsx';
import Icon from '../../../components/common/Icon.jsx';
import { PASS_MARK, SCORE_BUCKETS, scoreBucketOf } from '../../../utils/studentStatus.js';
import { REMARK_TONES, dayText, score, students } from './reportsText.js';

const REMARKS = ['Passed', 'In progress', 'Needs help', 'Not started'];

/** A score chip: green at or above the pass mark, red below, gray without a score. */
export function ScoreChip({ value, label }) {
  if (value === null || value === undefined) return <span className="rp-chip rp-chip--none" aria-label={`${label}: no score yet`}>None</span>;
  const tone = value >= PASS_MARK ? 'pass' : 'fail';
  return <span className={`rp-chip rp-chip--${tone}`} aria-label={`${label}: ${score(value)}${tone === 'fail' ? ', below the pass mark' : ''}`}>{score(value)}</span>;
}

export function RemarksChip({ value }) {
  return <span className={`rp-remark rp-remark--${REMARK_TONES[value] ?? 'none'}`}>{value}</span>;
}

const valueOf = (row, key) => {
  if (key === 'name') return `${row.lastName}, ${row.firstName}`.toLowerCase();
  if (key === 'section') return `${row.section} ${row.lastName}`.toLowerCase();
  if (key.startsWith('m:')) return row.scores[key.slice(2)];
  if (key === 'lastActive') return row.lastActiveAt ? new Date(row.lastActiveAt).getTime() : null;
  return row[key];
};

/** Filters, search and sort, in that order. Blanks always go last. */
export function visibleGrades(rows, { q = '', remarks = '', bucket = '', sort = 'section', dir = 'asc' }) {
  const term = q.trim().toLowerCase();
  const list = rows.filter((r) => (!remarks || r.remarks === remarks)
    && (!bucket || scoreBucketOf(r.overall) === bucket)
    && (!term || `${r.firstName} ${r.lastName} ${r.lastName}, ${r.firstName} ${r.section}`.toLowerCase().includes(term)));
  const sign = dir === 'desc' ? -1 : 1;
  return list.sort((a, b) => {
    const x = valueOf(a, sort);
    const y = valueOf(b, sort);
    if (x === y) return a.no - b.no;
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return (typeof x === 'string' ? x.localeCompare(y, 'en', { numeric: true }) : x - y) * sign;
  });
}

function SortHead({ id, label, title, sort, dir, onSort, className = '' }) {
  const active = sort === id;
  return (
    <th scope="col" className={className} aria-sort={active ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className="rp-sort" onClick={() => onSort(id)} title={title}>
        {label}
        <Icon name={active && dir === 'desc' ? 'chevron-down' : 'chevron-up'} size={14} className={active ? '' : 'rp-sort__idle'} />
      </button>
    </th>
  );
}

/** The gradebook: search, remarks filter, sortable columns, sticky header and first column. */
export default function GradesTable({ gradebook, view, onView, onExport }) {
  const rows = useMemo(() => visibleGrades(gradebook.rows, view), [gradebook.rows, view]);
  const sort = view.sort ?? 'section';
  const dir = view.dir ?? 'asc';
  const onSort = (key) => onView({ sort: key, dir: sort === key && dir === 'asc' ? 'desc' : 'asc' });
  const bucket = SCORE_BUCKETS.find((b) => b.key === view.bucket);
  const head = (id, label, extra = {}) => <SortHead id={id} label={label} sort={sort} dir={dir} onSort={onSort} {...extra} />;

  return (
    <section className="card card--padded rp-card" aria-labelledby="rp-grades-title">
      <header className="rp-card__head">
        <div>
          <h2 className="cd-card__title" id="rp-grades-title">Gradebook</h2>
          <p className="cd-card__subtitle">One row per student. Scores are each student&apos;s best score on each level, averaged per module.</p>
        </div>
        {onExport}
      </header>
      <div className="rp-tools">
        <label className="rp-search">
          <Icon name="search" size={16} />
          <span className="sr-only">Search students</span>
          <input type="search" value={view.q ?? ''} placeholder="Search by name or section" onChange={(e) => onView({ q: e.target.value })} />
        </label>
        <label className="sr-only" htmlFor="rp-remarks">Remarks</label>
        <select id="rp-remarks" className="rp-select" value={view.remarks ?? ''} onChange={(e) => onView({ remarks: e.target.value })}>
          <option value="">All remarks</option>
          {REMARKS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        {bucket && <Button variant="ghost" size="sm" className="btn-touch" icon="x" onClick={() => onView({ bucket: '' })}>Average {bucket.label}</Button>}
        <span className="rp-count" aria-live="polite">Showing {students(rows.length)}</span>
      </div>
      {gradebook.rows.length === 0 ? (
        <p className="cd-empty"><Icon name="users" size={20} /> No students for these filters yet. Try another batch or section.</p>
      ) : rows.length === 0 ? (
        <p className="cd-empty"><Icon name="search" size={20} /> No student matches. Clear the search or the remarks filter.</p>
      ) : (
        <div className="rp-scroll" tabIndex={0} role="region" aria-label="Gradebook table, scroll sideways for more columns">
          <table className="rp-table">
            <thead>
              <tr>
                {head('name', 'Student', { className: 'rp-sticky' })}
                {head('section', 'Section')}
                {gradebook.modules.map((m) => <SortHead key={m.id} id={`m:${m.id}`} label={m.label} title={m.title} sort={sort} dir={dir} onSort={onSort} className="rp-num" />)}
                {head('missionsAverage', 'Missions avg.', { className: 'rp-num' })}
                {head('overall', 'Overall', { className: 'rp-num' })}
                {head('xp', 'XP', { className: 'rp-num' })}
                {head('completion', 'Done', { className: 'rp-num' })}
                {head('remarks', 'Remarks')}
                {head('lastActive', 'Last active')}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="rp-sticky"><span className="rp-name">{r.lastName}, {r.firstName}</span></th>
                  <td>{r.section}</td>
                  {gradebook.modules.map((m) => <td key={m.id} className="rp-num"><ScoreChip value={r.scores[m.id]} label={m.label} /></td>)}
                  <td className="rp-num"><ScoreChip value={r.missionsAverage} label="Missions average" /></td>
                  <td className="rp-num"><ScoreChip value={r.overall} label="Overall average" /></td>
                  <td className="rp-num">{(r.xp ?? 0).toLocaleString()}</td>
                  <td className="rp-num">{r.completion}%</td>
                  <td><RemarksChip value={r.remarks} /></td>
                  <td className="rp-nowrap">{dayText(r.lastActiveAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="rp-legend">
        <span className="rp-chip rp-chip--pass">{PASS_MARK}+</span> at or above the pass mark
        <span className="rp-chip rp-chip--fail">below</span> below {PASS_MARK}
        <span className="rp-chip rp-chip--none">None</span> no score yet
      </p>
    </section>
  );
}
