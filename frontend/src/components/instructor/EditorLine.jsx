import './editorLine.css';

/**
 * Who created and who last edited a lesson or module (instructor side only).
 * Names come from the API already resolved (the current account name, the
 * saved name for a removed account, or "System"). Never an email or ID.
 */

export const MANILA = 'Asia/Manila';

/** "Dec 9, 2026, 8:15 AM", always in Philippine time (Asia/Manila). */
export function formatWhen(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', { timeZone: MANILA, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** "Dec 9, 2026" */
export function formatDay(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { timeZone: MANILA, month: 'short', day: 'numeric', year: 'numeric' });
}

const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
/** "2 days ago", "just now" */
export function relativeTime(value, now = Date.now()) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const seconds = Math.round((now - d.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return rtf.format(-Math.floor(seconds / size), unit);
  }
  return 'just now';
}

/** A name that shortens with an ellipsis and shows in full on hover and focus. */
function Name({ children, focusable }) {
  return <span className="editor-line__name" title={children} {...(focusable ? { tabIndex: 0 } : {})}>{children}</span>;
}

/** The editor header line: "Created by X on <date> · Last edited by Y on <date>". */
export function EditorLineFull({ item }) {
  if (!item?.createdByName && !item?.updatedByName) return null;
  return (
    <p className="editor-line editor-line--full">
      {item.createdByName && (
        <span className="editor-line__part">
          Created by <Name focusable>{item.createdByName}</Name> on <time dateTime={item.createdAt}>{formatWhen(item.createdAt)}</time>
        </span>
      )}
      {item.createdByName && item.updatedByName && <span className="editor-line__sep" aria-hidden="true"> · </span>}
      {item.updatedByName && (
        <span className="editor-line__part">
          Last edited by <Name focusable>{item.updatedByName}</Name> on <time dateTime={item.updatedAt}>{formatWhen(item.updatedAt)}</time>
        </span>
      )}
    </p>
  );
}

/** The freshness line in lists and cards (staff): "Updated Dec 9, 2026 by Y" (date and time in the tooltip). */
export function EditorLineCompact({ item }) {
  if (!item?.updatedAt) return null;
  const full = formatWhen(item.updatedAt);
  return (
    <span className="editor-line editor-line--compact" title={item.updatedByName ? `Updated ${full} by ${item.updatedByName}` : `Updated ${full}`}>
      <span className="editor-line__label">Updated&nbsp;</span><time className="editor-line__when" dateTime={item.updatedAt}>{formatDay(item.updatedAt)}</time>
      {item.updatedByName && <span className="editor-line__who">&nbsp;by&nbsp;<Name>{item.updatedByName}</Name></span>}
    </span>
  );
}

/** The student freshness label: only the date, never who changed it. */
export function UpdatedOn({ value, className = '' }) {
  const day = formatDay(value);
  if (!day) return null;
  return <span className={`updated-on ${className}`}>Updated <time dateTime={value}>{day}</time></span>;
}

const ROLE_LABEL = { instructor: 'Instructor', admin: 'Administrator', system: 'System' };
/** The role badge next to a name in the History drawer and the Activity log. */
export function RoleBadge({ role, name = null }) {
  // "System" already says it: no second "System" badge.
  if (role === 'system' && name === 'System') return null;
  const label = ROLE_LABEL[role] ?? 'Instructor';
  return <span className={`role-badge role-badge--${ROLE_LABEL[role] ? role : 'instructor'}`}>{label}</span>;
}
