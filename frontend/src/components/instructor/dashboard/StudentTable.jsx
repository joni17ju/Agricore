import { useEffect, useState } from 'react';
import StudentAvatar from '../../common/StudentAvatar.jsx';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { StatusChip } from './DashboardChrome.jsx';
import { STATUS_ICONS, STATUS_OPTIONS, bucketLabel, lastActiveText, pageText, statusLabel } from './dashboardText.js';

const COLUMNS = [
  { key: 'name', label: 'Student' },
  { key: 'section', label: 'Section' },
  { key: 'progress', label: 'Progress %' },
  { key: 'score', label: 'Average score' },
  { key: 'passed', label: 'Missions passed' },
  { key: 'lastActive', label: 'Last active' },
  { key: 'status', label: 'Status' },
];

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
export default function StudentTable({ table, filters, statusCounts, onChange, onOpen, onExport, isBusy }) {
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
          <h2 className="cd-card__title" id="cd-table-title">Student details</h2>
          <p className="cd-card__subtitle">Every counted student. Needs help comes first. Tap a student for details.</p>
        </div>
        <Button variant="secondary" size="sm" className="btn-touch" icon="file" onClick={onExport} disabled={!table.total}>Export CSV</Button>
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
              <caption className="sr-only">Student details, {pageText(table)}</caption>
              <thead>
                <tr>{COLUMNS.map((c) => <SortHeader key={c.key} column={c} filters={filters} onSort={onSort} />)}</tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.id} className={row.status === 'needs-help' ? 'is-risk' : ''} onClick={() => onOpen(row.id)}>
                    <th scope="row"><button type="button" className="cd-namebtn" onClick={(event) => { event.stopPropagation(); onOpen(row.id); }}><StudentAvatar student={row} size={32} />{row.name}</button></th>
                    <td>{row.section}</td>
                    <td><span className="cd-progress"><span className="cd-progress__bar"><span style={{ width: `${row.progressPercent}%` }} /></span>{row.progressPercent}%</span></td>
                    <td>{scoreText(row)}</td>
                    <td>{row.missionsPassed} of {row.missionsTotal}</td>
                    <td>{lastActiveText(row.daysInactive)}</td>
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
                    <span>Progress <strong>{row.progressPercent}%</strong></span>
                    <span>Score <strong>{scoreText(row)}</strong></span>
                    <span>Passed <strong>{row.missionsPassed} of {row.missionsTotal}</strong></span>
                    <span>Last active <strong>{lastActiveText(row.daysInactive)}</strong></span>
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
