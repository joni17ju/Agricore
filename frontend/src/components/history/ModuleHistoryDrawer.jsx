import { useCallback, useEffect, useRef, useState } from 'react';
import './history.css';
import './moduleHistory.css';
import Button from '../common/Button.jsx';
import Modal from '../common/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { downloadModuleActivityCsv, downloadModuleVersionsCsv, moduleActivity } from '../../services/historyService.js';
import { RoleBadge, formatDay, formatWhen, relativeTime } from '../instructor/EditorLine.jsx';
import { VersionsPanel } from './HistoryDrawer.jsx';

const KINDS = [
  { value: 'all', label: 'All' },
  { value: 'module', label: 'Module' },
  { value: 'lessons', label: 'Lessons' },
  { value: 'settings', label: 'Level settings' },
];
const TYPE_LABEL = { created: 'Created', edited: 'Edited', restored: 'Restored', archived: 'Archived', unarchived: 'Brought back', original: 'Original', settings: 'Setting changed' };
const ALL = { kind: 'all', lessonId: '', actorId: '' };

/** Up to two letters from the name ("Maria Santos" gives "MS"). */
function initialsOf(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[words.length - 1][0]}`).toUpperCase();
}

/** "Today", "Yesterday" or the date, in local time. */
function dayLabel(value, now = new Date()) {
  const day = new Date(value);
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(now) - start(day)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return formatDay(value);
}

function groupByDay(items) {
  const groups = [];
  for (const item of items) {
    const label = dayLabel(item.at);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

function Skeleton() {
  return (
    <div className="mh-skeleton" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="mh-skeleton__row">
          <span className="skeleton skeleton--circle" />
          <span className="mh-skeleton__lines"><span className="skeleton" style={{ width: '45%' }} /><span className="skeleton" style={{ width: '85%' }} /></span>
        </div>
      ))}
    </div>
  );
}

/**
 * The history of one module in a drawer: what changed in the module, its
 * lessons and the game settings of its levels, by whom and when. Filters,
 * "Load more", a CSV download, and the versions of a lesson ("View
 * versions", with Restore) in the same drawer. Close button, Esc, the focus
 * trap and returning focus to the button come from Modal.
 *
 * @param {{ isOpen: boolean, onClose: () => void, module: { _id: string, title: string },
 *   onRestored?: () => void }} props
 */
export default function ModuleHistoryDrawer({ isOpen, onClose, module, onRestored, canDownloadHistory = false }) {
  const toast = useToast();
  const [isVersionsCsv, setIsVersionsCsv] = useState(false);
  const versionsCsv = async () => {
    setIsVersionsCsv(true);
    try {
      await downloadModuleVersionsCsv(module._id, module.title);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsVersionsCsv(false);
    }
  };
  const [filters, setFilters] = useState(ALL);
  const [items, setItems] = useState(null);
  const [total, setTotal] = useState(0);
  const [cursor, setCursor] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [people, setPeople] = useState([]);
  const [error, setError] = useState('');
  const [isMore, setIsMore] = useState(false);
  const [isCsv, setIsCsv] = useState(false);
  const [view, setView] = useState(null);
  const request = useRef(0);
  const returnTo = useRef(null);
  const listRef = useRef(null);

  const query = (f) => ({ kind: f.kind, lessonId: f.kind === 'lessons' ? f.lessonId : '', actorId: f.actorId });

  const load = useCallback(async (f) => {
    const id = ++request.current;
    setError('');
    setItems(null);
    try {
      const body = await moduleActivity(module._id, query(f));
      if (id !== request.current) return;
      setItems(body.items);
      setTotal(body.total);
      setCursor(body.nextCursor);
      if (body.lessons) setLessons(body.lessons);
      if (body.people) setPeople(body.people);
    } catch (err) {
      if (id === request.current) setError(err.message);
    }
  }, [module._id]);

  useEffect(() => {
    if (!isOpen) return;
    setFilters(ALL);
    setView(null);
    load(ALL);
  }, [isOpen, load]);

  // Back from the versions: focus returns to the "View versions" link that opened them.
  useEffect(() => {
    if (view || !returnTo.current) return;
    listRef.current?.querySelector(`[data-entry="${returnTo.current}"]`)?.focus();
    returnTo.current = null;
  }, [view, items]);

  const change = (patch) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    load(next);
  };

  const more = async () => {
    setIsMore(true);
    try {
      const body = await moduleActivity(module._id, { ...query(filters), cursor });
      setItems((list) => [...(list ?? []), ...body.items]);
      setCursor(body.nextCursor);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsMore(false);
    }
  };

  const csv = async () => {
    setIsCsv(true);
    try {
      await downloadModuleActivityCsv(module._id, query(filters), module.title);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsCsv(false);
    }
  };

  const openVersions = (entry) => {
    returnTo.current = String(entry._id);
    setView({ kind: entry.entityType, id: String(entry.entityId), title: entry.entityTitle });
  };

  const footer = view ? null : (
    <div className="mh-footer">
      <Button variant="secondary" size="sm" icon="arrow-down" onClick={csv} isLoading={isCsv} disabled={!items?.length}>Download activity (CSV)</Button>
      {canDownloadHistory && <Button variant="secondary" size="sm" icon="arrow-down" onClick={versionsCsv} isLoading={isVersionsCsv}>Download history (CSV)</Button>}
      {cursor && <Button variant="ghost" size="sm" onClick={more} isLoading={isMore}>Load more</Button>}
    </div>
  );

  const filtered = filters.kind !== 'all' || filters.actorId;

  return (
    <Modal isOpen={isOpen} onClose={onClose} placement="drawer" size="lg" title={`History of ${module.title}`} description="Who changed this module, its lessons and its game settings." footer={footer}>
      {view ? (
        <div className="mh-versions">
          <div className="mh-versions__bar">
            <Button variant="ghost" size="sm" icon="arrow-left" onClick={() => setView(null)}>Back</Button>
            <strong className="mh-versions__title" title={view.title}>Versions of {view.title}</strong>
          </div>
          <VersionsPanel kind={view.kind} id={view.id} onRestored={() => { load(filters); onRestored?.(); }} />
        </div>
      ) : (
        <>
          <div className="mh-filters">
            <div className="mh-chips" role="group" aria-label="Show changes to">
              {KINDS.map((k) => (
                <button key={k.value} type="button" className="mh-chip" aria-pressed={filters.kind === k.value} onClick={() => change({ kind: k.value, lessonId: '' })}>
                  {k.label}
                </button>
              ))}
            </div>
            <div className="mh-selects">
              {filters.kind === 'lessons' && (
                <label className="mh-select">
                  <span className="sr-only">Lesson</span>
                  <select value={filters.lessonId} onChange={(e) => change({ lessonId: e.target.value })}>
                    <option value="">All lessons</option>
                    {lessons.map((l) => <option key={l._id} value={l._id}>{`Lesson ${l.lessonNumber}: ${l.title}${l.archived ? ' (archived)' : ''}`}</option>)}
                  </select>
                </label>
              )}
              <label className="mh-select">
                <span className="sr-only">Person</span>
                <select value={filters.actorId} onChange={(e) => change({ actorId: e.target.value })}>
                  <option value="">Everyone</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            </div>
          </div>

          <p className="sr-only" aria-live="polite">{items ? `${total} ${total === 1 ? 'change' : 'changes'}` : ''}</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          {!items && !error && <Skeleton />}
          {items && items.length === 0 && (
            <div className="mh-empty">
              <p className="mh-empty__title">No changes yet</p>
              <p className="text-muted text-sm">{filtered ? 'Nothing matches these filters. Try All or Everyone.' : 'Changes to this module, its lessons and its game settings show here.'}</p>
            </div>
          )}
          {items && items.length > 0 && (
            <div className="mh-timeline" ref={listRef}>
              {groupByDay(items).map((group) => (
                <section key={group.label} className="mh-day" aria-label={group.label}>
                  <h3 className="mh-day__label">{group.label}</h3>
                  <ul className="mh-list">
                    {group.items.map((e) => (
                      <li key={e._id} className="mh-entry">
                        <span className={`mh-avatar mh-avatar--${e.role}`} aria-hidden="true">{initialsOf(e.actorName)}</span>
                        <div className="mh-entry__body">
                          <p className="mh-entry__who">
                            <span className="mh-entry__name" title={e.actorName}>{e.actorName}</span>{' '}
                            <RoleBadge role={e.role} name={e.actorName} />
                          </p>
                          <p className="mh-entry__what">{e.sentence}</p>
                          <p className="mh-entry__meta">
                            <span className={`mh-type mh-type--${e.type}`}>{TYPE_LABEL[e.type] ?? 'Edited'}</span>{' '}
                            <time dateTime={e.at} title={formatWhen(e.at)}>{relativeTime(e.at)}</time>{' '}
                            {(e.entityType === 'lesson' || e.entityType === 'module') && e.entityId && (
                              <button type="button" className="mh-link" data-entry={e._id} onClick={() => openVersions(e)}>
                                View versions<span className="sr-only"> of {e.entityTitle}</span>
                              </button>
                            )}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
