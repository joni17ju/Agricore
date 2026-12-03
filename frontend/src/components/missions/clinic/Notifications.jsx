import { useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';

const STATUS = { open: 'Open', diagnosing: 'Diagnosing', answered: 'Answered' };

/** One client request as a notification card: avatar, name, status chip, the message, and (opened) the field history and "Diagnose this". */
export function RequestCard({ q, status, expanded, onToggle, onDiagnose, clamp = true, index = 0 }) {
  return (
    <li className={`pc-note-card is-${status} ${expanded ? 'is-expanded' : ''} ${clamp ? 'is-clamped' : ''}`} style={{ '--i': index }}>
      <button type="button" className="pc-note-card__main" onClick={onToggle} aria-expanded={expanded}>
        <CharacterBadge id={q.avatar || 'ramon'} expression={status === 'answered' ? 'happy' : 'thinking'} />
        <span className="pc-note-card__body">
          <span className="pc-note-card__who"><strong>{q.from}</strong><span className={`pc-chip is-${status}`}>{STATUS[status]}</span></span>
          <span className="pc-note-card__msg">{q.text}</span>
        </span>
      </button>
      {expanded && (
        <div className="pc-note-card__more">
          {q.role && <p className="pc-muted">{q.role}</p>}
          {q.history && <p><strong>Field history:</strong> {q.history}</p>}
          <button type="button" className="pc-diagnose" onClick={() => onDiagnose(q)}>
            <Icon name="book" size={16} /> Diagnose this
          </button>
        </div>
      )}
    </li>
  );
}

/** Every request, each card opening to its full text (inside the popover or the sheet, which do the scrolling). */
export function RequestList({ requests, statusOf, onDiagnose, initial = null }) {
  const [expanded, setExpanded] = useState(initial);
  return (
    <ol className="pc-notes__list">
      {requests.map((q, i) => (
        <RequestCard key={q.id} q={q} index={i} status={statusOf(q.id)} expanded={expanded === q.id} clamp={expanded !== q.id}
          onToggle={() => setExpanded((e) => (e === q.id ? null : q.id))} onDiagnose={onDiagnose} />
      ))}
    </ol>
  );
}

/**
 * The requests region of the side column: a compact bar (the bell with the
 * number of open requests, "Requests" and "See all (n)") over ONE card, the
 * selected or latest open request. Tapping the card or "See all" opens the
 * full list in a popover above the layout; nothing here scrolls.
 */
export default function RequestsBar({ requests, statusOf, featured, onSeeAll }) {
  const openCount = requests.filter((q) => statusOf(q.id) !== 'answered').length;
  const q = featured ?? requests[0];
  return (
    <section className="pc-notes" aria-label="Client requests" data-tour="notifications">
      <header className="pc-notes__head">
        <span className="pc-bell" aria-hidden="true">
          <Icon name="bell" size={20} />
          {openCount > 0 && <span className="pc-bell__badge">{openCount}</span>}
        </span>
        <strong className="pc-notes__title">Requests <span className="sr-only">({openCount} open)</span></strong>
        <button type="button" className="pc-seeall" onClick={() => onSeeAll(null)} aria-haspopup="dialog">
          See all ({requests.length})
        </button>
      </header>
      {q && (
        <ol className="pc-notes__one">
          <RequestCard key={q.id} q={q} status={statusOf(q.id)} expanded={false} onToggle={() => onSeeAll(q.id)} onDiagnose={() => {}} />
        </ol>
      )}
    </section>
  );
}
