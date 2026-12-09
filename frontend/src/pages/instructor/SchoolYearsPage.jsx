import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import '../../components/history/history.css';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import Modal, { ConfirmDialog } from '../../components/common/Modal.jsx';
import { TextInput } from '../../components/common/Form.jsx';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import LessonDocument from '../../components/common/lesson/LessonDocument.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getSnapshot, getSnapshotLesson, getSnapshotModule, listTerms, renameTerm, startTerm } from '../../services/termService.js';
import { isAdmin } from '../../utils/contentPermission.js';
import { SCHOOL_YEAR_NAME_MAX, SCHOOL_YEAR_NAME_MIN, schoolYearName } from '../../utils/schoolYear.js';
import { formatDate } from '../../utils/format.js';

/** One school year's snapshot: modules and lessons, each opening read only. */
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
          <LessonDocument kicker={item.label} title={item.version.title} titleAs="h3" html={item.version.contentBody} mediaAssets={item.version.mediaAssets ?? []} theme={item.version.theme} />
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

const validName = (text) => text.trim().length >= SCHOOL_YEAR_NAME_MIN && text.trim().length <= SCHOOL_YEAR_NAME_MAX;

/** One school year in the list, with a small "Rename" form for the admin. */
function SchoolYearRow({ year, onView, onRenamed }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(year.name);
  const [busy, setBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (!validName(name) || busy) return;
    setBusy(true);
    try {
      const result = await renameTerm(year._id, name.trim());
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
            <TextInput label="School year name" value={name} onChange={(e) => setName(e.target.value)} minLength={SCHOOL_YEAR_NAME_MIN} maxLength={SCHOOL_YEAR_NAME_MAX} hint={`${SCHOOL_YEAR_NAME_MIN} to ${SCHOOL_YEAR_NAME_MAX} characters, for example A.Y. 2026-2027`} autoFocus required />
            <div className="school-year-rename__actions">
              <Button type="submit" size="sm" className="touch-44" isLoading={busy} disabled={!validName(name)}>Save</Button>
              <Button type="button" size="sm" variant="ghost" className="touch-44" onClick={() => { setEditing(false); setName(year.name); }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <>
            <strong>{year.name}</strong>{' '}
            {year.isCurrent ? <StatusPill tone="green">Current</StatusPill> : <StatusPill tone="neutral">Ended</StatusPill>}
            <p className="text-muted text-sm">
              {formatDate(year.startedAt)}{year.endedAt ? ` to ${formatDate(year.endedAt)}` : ' to now'}
              {` · ${year.sections ?? 0} section${year.sections === 1 ? '' : 's'}`}
              {year.snapshot ? ` · ${year.snapshot.modules} module${year.snapshot.modules === 1 ? '' : 's'}, ${year.snapshot.lessons} lesson${year.snapshot.lessons === 1 ? '' : 's'} saved` : ''}
            </p>
          </>
        )}
      </div>
      {!editing && (
        <div className="terms-list__actions">
          <Button className="touch-44" size="sm" variant="ghost" icon="edit" onClick={() => setEditing(true)} aria-label={`Rename ${year.name}`}>Rename</Button>
          {year.snapshot
            ? <Button className="touch-44" size="sm" variant="secondary" icon="eye" onClick={() => onView(year)}>View snapshot</Button>
            : <span className="text-muted text-sm">{year.isCurrent ? 'The snapshot is saved when this school year ends.' : 'No snapshot.'}</span>}
        </div>
      )}
    </li>
  );
}

/**
 * School years (the admin only): start a new school year, rename one, and view
 * each ended school year's snapshot, read only. The course runs once a year,
 * so a school year is the "batch" of its sections and students.
 */
export default function SchoolYearsPage() {
  useDocumentTitle('School years');
  const { user, isReady } = useAuth();
  const toast = useToast();
  const admin = isAdmin(user);
  const [years, setYears] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState(() => schoolYearName());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null);
  // A second click while the first is on its way is ignored (the server also refuses a second school year).
  const sending = useRef(false);

  const load = useCallback(() => listTerms().then(setYears).catch(setError), []);
  useEffect(() => { if (admin) load(); }, [admin, load]);

  // Instructors go to their dashboard: this page is for the admin.
  if (!isReady && !user) return <LoadingState label="Loading school years…" />;
  if (!admin) return <Navigate to="/instructor" replace />;
  if (error && !years) return <ErrorState error={error} onRetry={load} />;
  if (!years) return <LoadingState label="Loading school years…" />;
  const current = years.find((t) => t.isCurrent) ?? null;

  const start = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const result = await startTerm(name.trim(), current?._id ?? null);
      toast.success(`"${result.term.name}" has started. A snapshot of "${result.ended.name}" was saved.`);
      setConfirm(false);
      await load();
    } catch (err) {
      toast.error(err.message);
      setConfirm(false);
      await load();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="page terms-page">
      <PageHeader title="School years" subtitle="The course runs once a year. Each school year keeps its sections and students, and a read only snapshot of the modules and lessons as they were when it ended." />
      <Card title="Start new school year" icon="refresh">
        <p className="text-muted">The current school year ends and a snapshot of every module and lesson is saved. Its sections and students stay in it. The new school year starts with no sections, so instructors create or claim sections for it. The live content does not change and students keep all their results.</p>
        <form className="terms-start" onSubmit={(e) => { e.preventDefault(); if (validName(name)) setConfirm(true); }}>
          <TextInput label="Name of the new school year" value={name} onChange={(e) => setName(e.target.value)} minLength={SCHOOL_YEAR_NAME_MIN} maxLength={SCHOOL_YEAR_NAME_MAX} placeholder="For example: A.Y. 2027-2028" required />
          <Button type="submit" className="touch-44" icon="play" disabled={!validName(name) || busy}>Start new school year</Button>
        </form>
      </Card>
      <Card title="All school years" icon="clock">
        <ul className="terms-list">
          {years.map((t) => <SchoolYearRow key={t._id} year={t} onView={setViewing} onRenamed={load} />)}
        </ul>
      </Card>
      {viewing && <SnapshotView key={viewing._id} term={viewing} onClose={() => setViewing(null)} />}
      <ConfirmDialog
        isOpen={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={start}
        isLoading={busy}
        variant="primary"
        title={`Start "${name.trim()}"?`}
        message={`"${current?.name ?? 'The current school year'}" ends now and its snapshot is saved. Its sections and students stay in it. New games count in the new school year. Nothing in the live content or in students' results changes.`}
        confirmLabel="Start new school year"
      />
    </div>
  );
}
