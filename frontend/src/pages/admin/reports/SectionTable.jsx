import { useMemo, useState } from 'react';
import BatchBadge from '../../../components/common/BatchBadge.jsx';
import Icon from '../../../components/common/Icon.jsx';
import Modal from '../../../components/common/Modal.jsx';
import { PASS_MARK } from '../../../utils/studentStatus.js';
import { RemarksChip, ScoreChip } from './GradesTable.jsx';
import { students } from './reportsText.js';

const COLUMNS = [
  ['section', 'Section'],
  ['students', 'Students'],
  ['averageScore', 'Average score'],
  ['totalXP', 'Total XP'],
  ['completion', 'Progress'],
  ['status', 'Status'],
];

function sorted(rows, sort, dir) {
  const sign = dir === 'desc' ? -1 : 1;
  const value = (r) => (sort === 'status' ? r.status.label : r[sort]);
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === y) return a.section.localeCompare(b.section, 'en', { numeric: true });
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return (typeof x === 'string' ? x.localeCompare(y, 'en', { numeric: true }) : x - y) * sign;
  });
}

/** The students of one section, in a side panel. */
function SectionPanel({ section, rows, onClose }) {
  const mine = rows.filter((r) => r.sectionId === section?.id);
  return (
    <Modal isOpen={Boolean(section)} onClose={onClose} placement="drawer" title={section?.section ?? ''} description={section ? `${students(section.students)} | ${section.batch || 'No batch'}` : ''} className="rp-panel">
      {mine.length === 0 ? <p className="cd-empty"><Icon name="users" size={20} /> No students in this section yet.</p> : (
        <ul className="rp-panel__list">
          {mine.map((r) => (
            <li key={r.id} className="rp-panel__row">
              <div className="rp-panel__who">
                <strong>{r.lastName}, {r.firstName}</strong>
                <span className="text-muted">{r.completion}% done | {(r.xp ?? 0).toLocaleString()} XP</span>
              </div>
              <ScoreChip value={r.overall} label="Overall average" />
              <RemarksChip value={r.remarks} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** The "Progress per section" tab: a sortable table with search and "Hide empty sections". */
export default function SectionTable({ sections, gradeRows }) {
  const [q, setQ] = useState('');
  const [hideEmpty, setHideEmpty] = useState(true);
  const [sort, setSort] = useState('section');
  const [dir, setDir] = useState('asc');
  const [open, setOpen] = useState(null);
  const rows = useMemo(() => sorted(sections.filter((s) => (!hideEmpty || s.students > 0) && s.section.toLowerCase().includes(q.trim().toLowerCase())), sort, dir), [sections, hideEmpty, q, sort, dir]);
  const empty = sections.filter((s) => s.students === 0).length;
  const onSort = (key) => { setDir(sort === key && dir === 'asc' ? 'desc' : 'asc'); setSort(key); };

  return (
    <section className="card card--padded rp-card" aria-labelledby="rp-sections-title">
      <header className="rp-card__head">
        <div>
          <h2 className="cd-card__title" id="rp-sections-title">Progress per section</h2>
          <p className="cd-card__subtitle">Open a section to see its students.</p>
        </div>
      </header>
      <div className="rp-tools">
        <label className="rp-search">
          <Icon name="search" size={16} />
          <span className="sr-only">Search sections</span>
          <input type="search" value={q} placeholder="Search sections" onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="rp-toggle">
          <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />
          <span>Hide empty sections{empty > 0 ? ` (${empty})` : ''}</span>
        </label>
        <span className="rp-count" aria-live="polite">{rows.length} {rows.length === 1 ? 'section' : 'sections'}</span>
      </div>
      {rows.length === 0 ? (
        <p className="cd-empty"><Icon name="layers" size={20} /> {sections.length === 0 ? 'No sections yet. Sections show here once they are made.' : 'No section matches. Clear the search or show empty sections.'}</p>
      ) : (
        <div className="rp-scroll" tabIndex={0} role="region" aria-label="Sections table, scroll sideways for more columns">
          <table className="rp-table rp-table--sections">
            <thead>
              <tr>
                {COLUMNS.map(([key, label]) => (
                  <th key={key} scope="col" className={key === 'section' ? 'rp-sticky' : key === 'status' ? '' : 'rp-num'} aria-sort={sort === key ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                    <button type="button" className="rp-sort" onClick={() => onSort(key)}>
                      {label}
                      <Icon name={sort === key && dir === 'desc' ? 'chevron-down' : 'chevron-up'} size={14} className={sort === key ? '' : 'rp-sort__idle'} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <th scope="row" className="rp-sticky">
                    <button type="button" className="rp-open" onClick={() => setOpen(s)} aria-label={`Open ${s.section}: ${students(s.students)}`}>
                      <BatchBadge section={s.section} batch={s.batch} />
                      <Icon name="chevron-right" size={16} />
                    </button>
                  </th>
                  <td className="rp-num">{students(s.students)}</td>
                  <td className="rp-num"><ScoreChip value={s.averageScore} label="Average score" /></td>
                  <td className="rp-num">{s.totalXP.toLocaleString()}</td>
                  <td className="rp-num">
                    <span className="rp-progress">
                      <span className="rp-progress__track" aria-hidden="true"><span className={`rp-progress__fill ${(s.completion ?? 0) < PASS_MARK ? 'is-low' : ''}`} style={{ width: `${s.completion ?? 0}%` }} /></span>
                      <span>{s.completion ?? 0}%</span>
                    </span>
                  </td>
                  <td><span className={`rp-status rp-status--${s.status.key}`}>{s.status.label}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <SectionPanel section={open} rows={gradeRows} onClose={() => setOpen(null)} />
    </section>
  );
}
