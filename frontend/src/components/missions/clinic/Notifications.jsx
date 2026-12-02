import { useEffect, useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { CharacterBadge } from '../scenario/Characters.jsx';

const COLLAPSE_AFTER_MS = 6000;
const STATUS = { open: 'Open', diagnosing: 'Diagnosing', answered: 'Answered' };

/**
 * The client requests as notification cards (top right): avatar, name, a
 * short message and a status chip. A bell with the number of open requests
 * collapses and expands the stack; new requests slide in, then fold away to
 * the bell after a few seconds unless pinned. A card opens to the full
 * request, the field history and "Diagnose this".
 */
export default function Notifications({ requests, statusOf, onDiagnose, sheet = false, onClose }) {
  const [open, setOpen] = useState(true);
  const [pinned, setPinned] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const touched = useRef(false);
  const openCount = requests.filter((q) => statusOf(q.id) !== 'answered').length;

  // New requests show, then fold away to the bell (unless pinned or being read).
  useEffect(() => {
    if (sheet) return undefined;
    const t = window.setTimeout(() => {
      if (!touched.current) setOpen(false);
    }, COLLAPSE_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [sheet]);

  const shown = sheet || open || pinned;
  return (
    <section className={`pc-notes ${sheet ? 'is-sheet' : ''} ${shown ? 'is-open' : 'is-folded'}`} aria-label="Client requests" data-tour="notifications" onPointerDown={() => { touched.current = true; }}>
      <header className="pc-notes__head">
        <button type="button" className="pc-bell" onClick={() => (sheet ? onClose?.() : setOpen((o) => !o))} aria-expanded={shown} aria-label={`Client requests: ${openCount} open. ${shown ? 'Hide' : 'Show'} the requests.`}>
          <Icon name="bell" size={20} />
          {openCount > 0 && <span className="pc-bell__badge" aria-hidden="true">{openCount}</span>}
        </button>
        <strong className="pc-notes__title">Requests</strong>
        {!sheet && (
          <button type="button" className={`pc-pinbtn ${pinned ? 'is-on' : ''}`} onClick={() => setPinned((p) => !p)} aria-pressed={pinned} aria-label={pinned ? 'Unpin the requests' : 'Keep the requests open'}>
            <Icon name="target" size={16} />
          </button>
        )}
        {sheet && <button type="button" className="pc-pinbtn" onClick={onClose} aria-label="Close the requests"><Icon name="x" size={18} /></button>}
      </header>
      {shown && (
        <ol className="pc-notes__list">
          {requests.map((q, i) => {
            const st = statusOf(q.id);
            const isOpen = expanded === q.id;
            return (
              <li key={q.id} className={`pc-note-card is-${st} ${isOpen ? 'is-expanded' : ''}`} style={{ '--i': i }}>
                <button type="button" className="pc-note-card__main" onClick={() => setExpanded(isOpen ? null : q.id)} aria-expanded={isOpen}>
                  <CharacterBadge id={q.avatar || 'ramon'} expression={st === 'answered' ? 'happy' : 'thinking'} />
                  <span className="pc-note-card__body">
                    <span className="pc-note-card__who"><strong>{q.from}</strong><span className={`pc-chip is-${st}`}>{STATUS[st]}</span></span>
                    <span className="pc-note-card__msg">{q.text}</span>
                  </span>
                </button>
                {isOpen && (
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
          })}
        </ol>
      )}
    </section>
  );
}
