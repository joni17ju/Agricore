import Icon from '../../../components/common/Icon.jsx';
import { DownloadButtons, PrivacyNote, SHEETS_HELP, useDownload } from '../../../components/reports/exportParts.jsx';
import { downloadAdminReport } from '../../../services/reportsService.js';
import { students } from './reportsText.js';

export const FORMATS_LINE = 'Excel is the formatted file for reading and printing. CSV is plain data for importing into other programs.';

const CARDS = [
  { type: 'gradebook', icon: 'table', title: 'Gradebook', badge: 'Recommended', line: 'Every student with module scores, averages, XP, completion and remarks.' },
  { type: 'progress', icon: 'layers', title: 'Progress summary per section', line: 'One row per section: students, average score, completion, passed and needs help.' },
  { type: 'students', icon: 'users', title: 'Student list', line: 'Names, emails, sections, completion, XP and last active date.' },
];

function ExportCard({ card, filters, disabled }) {
  const download = useDownload((format) => downloadAdminReport({ type: card.type, format, filters }));
  return (
    <article className={`card card--padded rp-export ${card.badge ? 'is-recommended' : ''}`} data-export={card.type}>
      <div className="rp-export__head">
        <span className="rp-export__icon" aria-hidden="true"><Icon name={card.icon} size={24} /></span>
        <div>
          <h3 className="rp-export__title">{card.title} {card.badge && <span className="rp-export__badge">{card.badge}</span>}</h3>
          <p className="rp-export__line">{card.line}</p>
        </div>
      </div>
      <DownloadButtons download={download} disabled={disabled} />
    </article>
  );
}

/** The Exports tab: one card per file, the privacy note and how to open the file in Google Sheets. */
export default function ExportCenter({ filters, count, scopeText }) {
  return (
    <section className="rp-exports" aria-labelledby="rp-exports-title">
      <header className="rp-exports__head">
        <h2 className="cd-card__title" id="rp-exports-title">Export center</h2>
        <p className="cd-card__subtitle">Files follow the filters above: {scopeText}, {students(count)}.</p>
        <PrivacyNote />
      </header>
      <div className="rp-exports__grid">
        {CARDS.map((card) => <ExportCard key={card.type} card={card} filters={filters} />)}
      </div>
      <p className="rp-exports__formats"><Icon name="info" size={16} /> {FORMATS_LINE}</p>
      <aside className="card card--padded rp-help">
        <Icon name="help" size={20} />
        <p>{SHEETS_HELP}</p>
      </aside>
    </section>
  );
}
