import { useEffect, useState } from 'react';
import '../../components/history/history.css';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import { RoleBadge } from '../../components/instructor/EditorLine.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { activityOptions, downloadActivityCsv, listActivity } from '../../services/historyService.js';
import { canEditCourseContent } from '../../utils/contentPermission.js';
import { formatDateTime } from '../../utils/format.js';

const ACTION_LABEL = {
  create: 'Created',
  edit: 'Edited',
  restore: 'Restored',
  archive: 'Archived',
  unarchive: 'Brought back',
  baseline: 'History started',
  settings: 'Changed settings',
  'start-term': 'Started a term',
};
const ITEM_LABEL = { module: 'Module', lesson: 'Lesson', gameSettings: 'Game settings', term: 'Term' };
const EMPTY = { action: '', actorId: '', entityType: '', q: '', from: '', to: '' };

/** Who changed what, for the admin and instructors who can edit course content. */
export default function ActivityLogPage() {
  useDocumentTitle('Activity log');
  const { user } = useAuth();
  const toast = useToast();
  const allowed = canEditCourseContent(user);
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [options, setOptions] = useState({ actions: [], actors: [] });
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (allowed) activityOptions().then(setOptions).catch(() => {});
  }, [allowed]);

  useEffect(() => {
    if (!allowed) return undefined;
    let live = true;
    listActivity({ ...filters, page, limit: 25 })
      .then((result) => { if (live) { setData(result); setError(null); } })
      .catch((err) => { if (live) setError(err); });
    return () => { live = false; };
  }, [allowed, filters, page]);

  if (!allowed) return <div className="page"><PageHeader title="Activity log" /><ContentManagedNote /></div>;

  const set = (key) => (event) => {
    setFilters((f) => ({ ...f, [key]: event.target.value }));
    setPage(1);
  };

  const download = async () => {
    setIsDownloading(true);
    try {
      await downloadActivityCsv(filters);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Activity log"
        subtitle="Who changed the course content and settings, and when. Only the names of the changed parts are kept, never the content."
        actions={<Button className="touch-44" icon="file" variant="secondary" onClick={download} isLoading={isDownloading}>Download CSV</Button>}
      />
      <Card>
        <form className="activity-filters" onSubmit={(e) => e.preventDefault()} aria-label="Filter the activity log">
          <label className="field">
            <span className="field__label">Action</span>
            <select className="input" value={filters.action} onChange={set('action')}>
              <option value="">All actions</option>
              {options.actions.map((a) => <option key={a} value={a}>{ACTION_LABEL[a] ?? a}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">User</span>
            <select className="input" value={filters.actorId} onChange={set('actorId')}>
              <option value="">Everyone</option>
              {options.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Item type</span>
            <select className="input" value={filters.entityType} onChange={set('entityType')}>
              <option value="">All items</option>
              {Object.entries(ITEM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Item name</span>
            <input className="input" type="search" value={filters.q} onChange={set('q')} placeholder="Type part of a name" />
          </label>
          <label className="field">
            <span className="field__label">From</span>
            <input className="input" type="date" value={filters.from} onChange={set('from')} />
          </label>
          <label className="field">
            <span className="field__label">To</span>
            <input className="input" type="date" value={filters.to} onChange={set('to')} />
          </label>
          <Button className="touch-44" variant="ghost" onClick={() => { setFilters(EMPTY); setPage(1); }}>Clear filters</Button>
        </form>

        {error && <ErrorState error={error} onRetry={() => setPage((p) => p)} />}
        {!data && !error && <LoadingState compact label="Loading the activity log…" />}
        {data && data.items.length === 0 && <EmptyState icon="clock" title="Nothing found" message="No activity matches these filters." />}
        {data && data.items.length > 0 && (
          <>
            <div className="activity-table-wrap">
              <table className="activity-table">
                <caption className="visually-hidden">Activity, newest first. Page {data.page} of {data.pages}.</caption>
                <thead>
                  <tr><th scope="col">Date</th><th scope="col">User</th><th scope="col">Action</th><th scope="col">Item</th><th scope="col">Summary</th></tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row._id}>
                      <td data-label="Date"><time dateTime={row.at}>{formatDateTime(row.at)}</time></td>
                      <td data-label="User"><span className="activity-user">{row.actorName} <RoleBadge role={row.role ?? row.actorRole} name={row.actorName} /></span></td>
                      <td data-label="Action">{ACTION_LABEL[row.action] ?? row.action}</td>
                      <td data-label="Item">{ITEM_LABEL[row.entityType] ?? row.entityType}: {row.entityTitle}</td>
                      <td data-label="Summary">{row.summary}{row.changedFields?.length ? <span className="text-muted"> Changed: {row.changedFields.join(', ')}.</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="activity-pager" aria-label="Pages">
              <Button variant="secondary" icon="arrow-left" disabled={data.page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button>
              <span role="status">Page {data.page} of {data.pages} · {data.total} entries</span>
              <Button variant="secondary" iconRight="arrow-right" disabled={data.page >= data.pages} onClick={() => setPage((p) => p + 1)}>Older</Button>
            </nav>
          </>
        )}
      </Card>
    </div>
  );
}
