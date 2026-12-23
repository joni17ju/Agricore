import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import '../../components/history/history.css';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import Modal, { ConfirmDialog } from '../../components/common/Modal.jsx';
import { TextInput } from '../../components/common/Form.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import LessonDocument from '../../components/common/lesson/LessonDocument.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { createBatch, getSnapshot, getSnapshotLesson, getSnapshotModule, listBatchSections, listTerms, makeBatchCurrent, renameTerm } from '../../services/termService.js';
import { canEditCourseContent } from '../../utils/contentPermission.js';
import { cleanBatchName, nextBatchName } from '../../utils/schoolYear.js';
import BatchBadge from '../../components/common/BatchBadge.jsx';
import { formatDate } from '../../utils/format.js';

/** One batch's snapshot: modules and lessons, each opening read only. */
function SnapshotView({ term, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // { kind, id }
  const [item, setItem] = useState(null);

  useEffect(() => {
    getSnapshot(term._id).then(setData).catch((err) => setError(err.message));
  }, [term._id]);

  useEffect(() => {
    if (!open) return;
    setItem(null);
    const load = open.kind === 'lesson' ? getSnapshotLesson(term._id, open.id) : getSnapshotModule(term._id, open.id);
    load.then(setItem).catch((err) => setError(err.message));
  }, [open, term._id]);

  return (
    <Card title={data?.label ?? `Snapshot of ${term.name}, read only`} icon="eye" actions={<Button className="touch-44" variant="ghost" icon="x" onClick={onClose}>Close</Button>}>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <LoadingState compact label="Loading the snapshot…" />}
      {data && (
        <ul className="term-snapshot">
          {data.modules.map((m) => (
            <li key={m.moduleId}>
              <button type="button" className="term-snapshot__module" onClick={() => setOpen({ kind: 'module', id: m.moduleId, title: m.title })}>
                <strong>{m.moduleNumber ? `Module ${m.moduleNumber}: ` : ''}{m.title}</strong> <span className="text-muted">version {m.versionNumber}</span>
              </button>
              <ul>
                {m.lessons.map((l) => (
                  <li key={l.lessonId}>
                    <button type="button" className="term-snapshot__lesson" onClick={() => setOpen({ kind: 'lesson', id: l.lessonId, title: l.title })}>
                      {l.title} <span className="text-muted">version {l.versionNumber}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <Modal isOpen={Boolean(open)} onClose={() => setOpen(null)} placement="drawer" size="lg" title={open?.title ?? ''} description={data?.label ?? ''}>
        {!item && <LoadingState compact label="Loading…" />}
        {item && open?.kind === 'lesson' && (
          <LessonDocument kicker={item.label} title={item.version.title} titleAs="h3" html={item.version.contentBody} fourAs={item.version.contentFormat === 'four-a' ? item.version.fourAs : null} mediaAssets={item.version.mediaAssets ?? []} theme={item.version.theme} />
        )}
        {item && open?.kind === 'module' && (
          <div className="history-module">
            <p className="text-muted">{item.label}</p>
            <h3>{item.version?.title}</h3>
            {item.version?.coverImage ? <img src={item.version.coverImage} alt={`Cover of ${item.version.title}`} /> : <p className="text-muted">No cover picture (the module showed its standard picture).</p>}
          </div>
        )}
      </Modal>
    </Card>
  );
}

const BATCH_HINT = 'Format: A.Y. 2027-2028 (the second year right after the first)';

/** The sections of one batch, with their instructor and number of students. */
function BatchSections({ year }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    listBatchSections(year._id).then(setData).catch((err) => setError(err.message));
  }, [year._id]);
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!data) return <LoadingState compact label="Loading the sections…" />;
  if (!data.sections.length) return <p className="text-muted text-sm">No sections in this batch yet.</p>;
  return (
    <ul className="batch-sections">
      {data.sections.map((s) => (
        <li key={s._id}>
          <strong><BatchBadge section={s} /></strong>
          <span className="text-muted text-sm">{s.instructorName ? `Instructor: ${s.instructorName}` : 'No instructor yet'} · {s.students} student{s.students === 1 ? '' : 's'}</span>
        </li>
      ))}
    </ul>
  );
}

/** One batch in the list: its status, a small "Rename" form, "Make current", its sections and snapshot. */
function BatchRow({ year, onView, onRenamed, onMakeCurrent }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(year.name);
  const [busy, setBusy] = useState(false);
  const [showSections, setShowSections] = useState(false);
  const clean = cleanBatchName(name);
  const upcoming = !year.isCurrent && !year.endedAt;

  const save = async (event) => {
    event.preventDefault();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const result = await renameTerm(year._id, clean);
      toast.success(`Renamed to "${result.name}".`);
      setEditing(false);
      onRenamed();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="terms-list__item">
      <div className="terms-list__main">
        {editing ? (
          <form className="school-year-rename" onSubmit={save}>
            <TextInput label="Batch name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} hint={BATCH_HINT} error={name && !clean ? 'Use the form A.Y. 2027-2028.' : undefined} autoFocus required />
            <div className="school-year-rename__actions">
              <Button type="submit" size="sm" className="touch-44" isLoading={busy} disabled={!clean}>Save</Button>
              <Button type="button" size="sm" variant="ghost" className="touch-44" onClick={() => { setEditing(false); setName(year.name); }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <>
            <strong>{year.name}</strong>{' '}
            {year.isCurrent ? <StatusPill tone="green">Current</StatusPill> : upcoming ? <StatusPill tone="blue">Not started</StatusPill> : <StatusPill tone="neutral">Ended</StatusPill>}
            <p className="text-muted text-sm">
              {upcoming ? 'Created, not current yet' : `${formatDate(year.startedAt)}${year.endedAt ? ` to ${formatDate(year.endedAt)}` : ' to now'}`}
              {` · ${year.sections ?? 0} section${year.sections === 1 ? '' : 's'}`}
              {year.snapshot ? ` · ${year.snapshot.modules} module${year.snapshot.modules === 1 ? '' : 's'}, ${year.snapshot.lessons} lesson${year.snapshot.lessons === 1 ? '' : 's'} saved` : ''}
            </p>
            {!year.snapshot && !upcoming && <p className="terms-list__note">{year.isCurrent ? 'The snapshot is saved when this batch ends.' : 'No snapshot.'}</p>}
          </>
        )}
      </div>
      {!editing && (
        <div className="terms-list__actions">
          <Button className="touch-44" size="sm" variant="secondary" icon="edit" onClick={() => setEditing(true)} aria-label={`Rename ${year.name}`}>Rename</Button>
          <Button className="touch-44" size="sm" variant="secondary" icon="users" onClick={() => setShowSections((v) => !v)} aria-expanded={showSections} aria-label={`Sections in ${year.name}`}>Sections</Button>
          {upcoming && <Button className="touch-44" size="sm" variant="secondary" icon="play" onClick={() => onMakeCurrent(year)}>Make current</Button>}
          {year.snapshot && <Button className="touch-44" size="sm" variant="secondary" icon="eye" onClick={() => onView(year)}>View snapshot</Button>}
        </div>
      )}
      {showSections && <div className="terms-list__sections"><BatchSections year={year} /></div>}
    </li>
  );
}

/**
 * Batches (the administrator). The course runs once a year, so a
 * batch (a school year) holds its sections and
 * students: create the next batch, make it current, see the sections in each,
 * rename one, and view each ended batch's snapshot, read only.
 */
export default function BatchesPage() {
  useDocumentTitle('Batches');
  const { user, isReady } = useAuth();
  const toast = useToast();
  const canEditCourse = canEditCourseContent(user);
  const [years, setYears] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState(null); // the batch to make current
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null);
  // A second click while the first is on its way is ignored (the server also refuses a second current batch).
  const sending = useRef(false);

  const load = useCallback(() => listTerms().then((list) => { setYears(list); setName((n) => n || nextBatchName(list.map((t) => t.name))); }).catch(setError), []);
  useEffect(() => { if (canEditCourse) load(); }, [canEditCourse, load]);

  // Anyone who is not the administrator goes to their dashboard.
  if (!isReady && !user) return <LoadingState label="Loading batches…" />;
  if (!canEditCourse) return <Navigate to="/instructor" replace />;
  if (error && !years) return <ErrorState error={error} onRetry={load} />;
  if (!years) return <LoadingState label="Loading batches…" />;
  const current = years.find((t) => t.isCurrent) ?? null;
  const clean = cleanBatchName(name);

  const create = async (event) => {
    event.preventDefault();
    if (!clean || creating) return;
    setCreating(true);
    try {
      const made = await createBatch(clean);
      toast.success(`"${made.name}" was created. Make it current when the batch starts.`);
      setName('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreating(false);
    }
  };

  const makeCurrent = async () => {
    if (sending.current || !confirm) return;
    sending.current = true;
    setBusy(true);
    try {
      const result = await makeBatchCurrent(confirm._id, current?._id ?? null);
      toast.success(`"${result.term.name}" is now the current batch. A snapshot of "${result.ended.name}" was saved.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConfirm(null);
      sending.current = false;
      setBusy(false);
      await load();
    }
  };

  return (
    <div className="page terms-page">
      <PageHeader title="Batches" subtitle="A batch is one school year (for example A.Y. 2026-2027). Sections belong to a batch." />
      <Card title="Create batch" icon="plus" id="create-batch">
        <div className="terms-create">
          <div className="terms-create__intro">
            <p className="text-muted">Make the next batch ahead of time. Nothing changes until you make it current.</p>
            <details className="terms-more">
              <summary>Learn more: how batches work</summary>
              <ul>
                <li>When you make a new batch current, the old batch ends and a read only snapshot of its modules and lessons is saved.</li>
                <li>Each batch keeps its own sections and students. New sections and registrations use the current batch.</li>
                <li>Modules are shared by every batch, and students keep all their results.</li>
              </ul>
            </details>
          </div>
          <form className="terms-start" onSubmit={create}>
            <TextInput
              label="Batch name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="A.Y. 2027-2028" hint={BATCH_HINT} error={name && !clean ? 'Use the form A.Y. 2027-2028.' : undefined} required
              action={<Button type="submit" icon="plus" isLoading={creating} disabled={!clean}>Create batch</Button>}
            />
          </form>
        </div>
      </Card>
      <Card title="All batches" icon="clock">
        {years.length === 0 && <EmptyState icon="layers" title="No batches yet" message="Create your first batch above. Sections and students belong to a batch." />}
        <ul className="terms-list">
          {years.map((t) => <BatchRow key={t._id} year={t} onView={setViewing} onRenamed={load} onMakeCurrent={setConfirm} />)}
        </ul>
      </Card>
      {viewing && <SnapshotView key={viewing._id} term={viewing} onClose={() => setViewing(null)} />}
      <ConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={makeCurrent}
        isLoading={busy}
        variant="primary"
        title={`Make "${confirm?.name ?? ''}" current?`}
        message={`"${current?.name ?? 'The current batch'}" ends now and its snapshot is saved. Its sections and students stay in it. New sections and registrations use "${confirm?.name ?? ''}". Nothing in the live content or in students' results changes.`}
        confirmLabel="Make current"
      />
    </div>
  );
}
