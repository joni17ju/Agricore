import { useEffect, useState } from 'react';
import StudentAvatar from '../../common/StudentAvatar.jsx';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { StatusChip } from './DashboardChrome.jsx';
import { STATUS_ICONS, STATUS_OPTIONS, bucketLabel, lastActiveText, pageText, statusLabel } from './dashboardText.js';

const pct = (value) => (value === null || value === undefined ? 'No tries' : `${value}%`);

/** The columns of each table: the Class Dashboard's student details, and Student Performance. */
const VARIANTS = {
  dashboard: {
    title: 'Student details',
    subtitle: 'Every counted student. Needs help comes first. Tap a student for details.',
    columns: [
      { key: 'name', label: 'Student' },
      { key: 'section', label: 'Section' },
      { key: 'progress', label: 'Progress %', cell: (row) => <span className="cd-progress"><span className="cd-progress__bar"><span style={{ width: `${row.progressPercent}%` }} /></span>{row.progressPercent}%</span> },
      { key: 'score', label: 'Average score', cell: (row) => scoreText(row) },
      { key: 'passed', label: 'Mission levels passed', cell: (row) => `${row.missionsPassed} of ${row.missionsTotal}` },
      { key: 'lastActive', label: 'Last active', cell: (row) => lastActiveText(row.daysInactive) },
      { key: 'status', label: 'Status' },
    ],
    card: (row) => [['Progress', `${row.progressPercent}%`], ['Score', scoreText(row)], ['Passed', `${row.missionsPassed} of ${row.missionsTotal}`], ['Last active', lastActiveText(row.daysInactive)]],
  },
  performance: {
    title: 'Students',
    subtitle: 'Scores and missions of each student. Needs help comes first. Tap a student for details.',
    columns: [
      { key: 'name', label: 'Student' },
      { key: 'section', label: 'Section' },
      { key: 'score', label: 'Average score', cell: (row) => scoreText(row) },
      { key: 'firstTry', label: 'First try pass rate', cell: (row) => pct(row.firstTryPassRate) },
      { key: 'passed', label: 'Mission levels passed', cell: (row) => `${row.missionsPassed} of ${row.missionsTotal}` },
      { key: 'attempts', label: 'Attempts', cell: (row) => row.attempts },
      { key: 'xp', label: 'XP', cell: (row) => (row.xp ?? 0).toLocaleString() },
      { key: 'lastActive', label: 'Last active', cell: (row) => lastActiveText(row.daysInactive) },
      { key: 'status', label: 'Status' },
    ],
    card: (row) => [['Score', scoreText(row)], ['First try', pct(row.firstTryPassRate)], ['Levels passed', `${row.missionsPassed} of ${row.missionsTotal}`], ['Attempts', row.attempts], ['XP', (row.xp ?? 0).toLocaleString()], ['Last active', lastActiveText(row.daysInactive)]],
  },
};

function SortHeader({ column, filters, onSort }) {
  const active = filters.sort === column.key;
  const dir = active ? filters.dir : null;
  return (
    <th scope="col" aria-sort={active ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className="cd-sort" onClick={() => onSort(column.key)}>
        {column.label}
        <Icon name={active ? (dir === 'desc' ? 'arrow-down' : 'arrow-up') : 'chevron-down'} size={14} />
        <span className="sr-only">{active ? `, sorted ${dir === 'desc' ? 'high to low' : 'low to high'}` : ', sort'}</span>
      </button>
    </th>
  );
}

const scoreText = (row) => (row.averageScore === null ? 'No score' : `${row.averageScore}%`);

/** Student details: sortable, searchable, filterable by status, 10 per page. Cards on phones. */
export default function StudentTable({ table, filters, statusCounts, onChange, onOpen, onExport, isBusy, variant = 'dashboard', note = null }) {
  const { title, subtitle, columns, card } = VARIANTS[variant];
  const [search, setSearch] = useState(filters.q);
  useEffect(() => { setSearch(filters.q); }, [filters.q]);
  useEffect(() => {
    if (search === filters.q) return undefined;
    const timer = setTimeout(() => onChange({ q: search }), 350);
    return () => clearTimeout(timer);
  }, [search, filters.q, onChange]);

  const onSort = (key) => {
    const same = filters.sort === key;
    onChange({ sort: key, dir: same && filters.dir === 'asc' ? 'desc' : 'asc' });
  };
  const total = Object.values(statusCounts ?? {}).reduce((a, b) => a + b, 0);
  const chips = STATUS_OPTIONS.map((o) => ({ ...o, count: o.value === '' ? total : o.value === 'inactive' ? null : statusCounts?.[o.value] ?? 0 }));

  return (
    <section className="card card--padded cd-card cd-card--table anim-fade-up" aria-labelledby="cd-table-title" id="cd-students" aria-busy={isBusy || undefined}>
      <header className="cd-card__head">
        <div>
          <h2 className="cd-card__title" id="cd-table-title">{title}</h2>
          <p className="cd-card__subtitle">{subtitle}</p>
        </div>
        {onExport && <Button variant="secondary" size="sm" className="btn-touch" icon="file" onClick={onExport} disabled={!table.total}>Export CSV</Button>}
      </header>

      <div className="cd-table__tools">
        <label className="cd-search">
          <Icon name="search" size={16} />
          <span className="sr-only">Search students by name</span>
          <input type="search" placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <div className="cd-chips" role="group" aria-label="Filter by status">
          {chips.map((chip) => (
            <button key={chip.value || 'all'} type="button" className={`cd-key ${chip.value ? `cd-key--${chip.value}` : ''}`} aria-pressed={filters.status === chip.value} onClick={() => onChange({ status: chip.value })}>
              {chip.value && <Icon name={STATUS_ICONS[chip.value]} size={14} />} {chip.label}{chip.count !== null && <strong>{chip.count}</strong>}
            </button>
          ))}
        </div>
      </div>

      {note && (
        <p className="cd-active-filter">
          {note.text}
          <button type="button" className="cd-linkbtn" onClick={note.onClear}>{note.clearLabel}</button>
        </p>
      )}

      {filters.bucket && (
        <p className="cd-active-filter">
          Showing average scores {bucketLabel(filters.bucket)}.
          <button type="button" className="cd-linkbtn" onClick={() => onChange({ bucket: '' })}>Show all scores</button>
        </p>
      )}

      {table.total === 0 ? (
        <p className="cd-empty"><Icon name="search" size={20} /> {filters.q ? `No students match "${filters.q}".` : filters.status || filters.bucket ? `No students in "${filters.status ? statusLabel(filters.status) : bucketLabel(filters.bucket)}" for these filters.` : 'No students to show yet.'}</p>
      ) : (
        <>
          <div className="cd-tablewrap cd-table--wide">
            <table className="cd-table">
              <caption className="sr-only">{title}, {pageText(table)}</caption>
              <thead>
                <tr>{columns.map((c) => <SortHeader key={c.key} column={c} filters={filters} onSort={onSort} />)}</tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.id} className={row.status === 'needs-help' ? 'is-risk' : ''} onClick={() => onOpen(row.id)}>
                    <th scope="row"><button type="button" className="cd-namebtn" onClick={(event) => { event.stopPropagation(); onOpen(row.id); }}><StudentAvatar student={row} size={32} />{row.name}</button></th>
                    <td>{row.section}</td>
                    {columns.filter((c) => c.cell).map((c) => <td key={c.key}>{c.cell(row)}</td>)}
                    <td><StatusChip status={row.status} label={row.statusLabel} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="cd-cards" aria-label="Students">
            {table.rows.map((row) => (
              <li key={row.id}>
                <button type="button" className={`cd-studentcard ${row.status === 'needs-help' ? 'is-risk' : ''}`} onClick={() => onOpen(row.id)}>
                  <span className="cd-studentcard__top"><span className="cd-studentcard__who"><StudentAvatar student={row} size={36} /><strong>{row.name}</strong></span><StatusChip status={row.status} label={row.statusLabel} /></span>
                  <span className="cd-studentcard__section">{row.section}</span>
                  <span className="cd-studentcard__why">{row.reason}</span>
                  <span className="cd-studentcard__stats">
                    {card(row).map(([label, value]) => <span key={label}>{label} <strong>{value}</strong></span>)}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <nav className="cd-pager" aria-label="Pages">
            <span aria-live="polite">{pageText(table)}</span>
            <div>
              <Button variant="secondary" size="sm" className="btn-touch" icon="chevron-left" disabled={table.page <= 1} onClick={() => onChange({ page: table.page - 1 }, { keepPage: true })}>Previous</Button>
              <Button variant="secondary" size="sm" className="btn-touch" iconRight="chevron-right" disabled={table.page >= table.pages} onClick={() => onChange({ page: table.page + 1 }, { keepPage: true })}>Next</Button>
            </div>
          </nav>
        </>
      )}
    </section>
  );
}
