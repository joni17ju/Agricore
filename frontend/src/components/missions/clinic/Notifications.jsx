import { useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { useEditMarks } from '../edit/editMode.js';
import { CharacterBadge } from '../scenario/Characters.jsx';

const STATUS = { open: 'Open', diagnosing: 'Diagnosing', answered: 'Answered' };

/** Open and in-progress requests first; answered ones (crossed out) at the bottom, each group in the level's order. */
export const byStatus = (requests, statusOf) => [
  ...requests.filter((q) => statusOf(q.id) !== 'answered'),
  ...requests.filter((q) => statusOf(q.id) === 'answered'),
];

/**
 * One client request as a notification card: avatar, name, status chip, the
 * message, and (opened) the field history and "Diagnose this". Once a page
 * answering it is submitted, the card turns gray, a line is drawn across the
 * message (instantly under reduced motion) and the chip reads "Answered" with
 * a check. The line only means the student answered, not that the answer
 * was right.
 */
export function RequestCard({ q, status, expanded, onToggle, onDiagnose, clamp = true, index = 0 }) {
  const answered = status === 'answered';
  const ed = useEditMarks();
  const at = `requests.${q.id}`;
  // On a short screen the preview card shows the first sentence only; "See all" has every word.
  const [first, ...rest] = String(q.text ?? '').split(/(?<=[.?!])\s/);
  const text = clamp && !expanded && rest.length ? <>{first} <span className="pc-note-card__rest">{rest.join(' ')}</span></> : q.text;
  return (
    <li className={`pc-note-card is-${status} ${expanded ? 'is-expanded' : ''} ${clamp ? 'is-clamped' : ''}`} style={{ '--i': index }} data-request={q.id}>
      <button type="button" className="pc-note-card__main" onClick={onToggle} aria-expanded={expanded}>
        <span className="pc-note-card__face" {...ed(`${at}.avatar`)}><CharacterBadge id={q.avatar || 'ramon'} expression={answered ? 'happy' : 'thinking'} /></span>
        <span className="pc-note-card__body">
          <span className="pc-note-card__who">
            <strong {...ed(`${at}.from`)}>{q.from}</strong>
            <span className={`pc-chip is-${status}`}>{answered && <Icon name="check" size={12} />} {STATUS[status]}</span>
          </span>
          <span className="pc-note-card__msg" {...ed(`${at}.text`)}>
            {answered && <span className="sr-only">Answered: </span>}
            {answered ? <s>{text}</s> : text}
          </span>
        </span>
      </button>
      {expanded && (
        <div className="pc-note-card__more">
          {(q.role || ed(`${at}.role`)) && <p className="pc-muted" {...ed(`${at}.role`)}>{q.role || 'Add who they are'}</p>}
          {(q.history || ed(`${at}.history`)) && <p {...ed(`${at}.history`)}><strong>Field history:</strong> {q.history || 'Add text'}</p>}
          <button type="button" className="pc-diagnose" onClick={() => onDiagnose(q)}>
            <Icon name="book" size={16} /> {answered ? 'See the page' : 'Diagnose this'}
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
      {byStatus(requests, statusOf).map((q, i) => (
        <RequestCard key={q.id} q={q} index={i} status={statusOf(q.id)} expanded={expanded === q.id} clamp={expanded !== q.id}
          onToggle={() => setExpanded((e) => (e === q.id ? null : q.id))} onDiagnose={onDiagnose} />
      ))}
    </ol>
  );
}

/** The bell with the number of open requests; `pulse` changes when a request was just answered, to draw the eye. */
export function Bell({ count, pulse = 0, size = 20 }) {
  return (
    <span className={`pc-bell ${pulse ? 'is-pulse' : ''}`} key={pulse} aria-hidden="true">
      <Icon name="bell" size={size} />
      {count > 0 && <span className="pc-bell__badge">{count}</span>}
    </span>
  );
}

/**
 * The requests region of the side column: a compact bar (the bell with the
 * number of open requests, "Requests" and "See all (n)") over ONE card, the
 * selected or latest open request. Tapping the card or "See all" opens the
 * full list in a popover above the layout; nothing here scrolls.
 */
export default function RequestsBar({ requests, statusOf, featured, onSeeAll, pulse = 0 }) {
  const openCount = requests.filter((q) => statusOf(q.id) !== 'answered').length;
  const q = featured ?? requests[0];
  return (
    <section className="pc-notes" aria-label="Client requests" data-tour="notifications">
      <header className="pc-notes__head">
        <Bell count={openCount} pulse={pulse} />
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
