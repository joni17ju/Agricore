import { useCallback, useEffect, useRef, useState } from 'react';
import '../../components/history/history.css';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import Modal, { ConfirmDialog } from '../../components/common/Modal.jsx';
import { TextInput } from '../../components/common/Form.jsx';
import { ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import LessonDocument from '../../components/common/lesson/LessonDocument.jsx';
import ContentManagedNote from '../../components/instructor/ContentManagedNote.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getSnapshot, getSnapshotLesson, getSnapshotModule, listTerms, startTerm } from '../../services/termService.js';
import { canEditCourseContent, isAdmin } from '../../utils/contentPermission.js';
import { formatDate } from '../../utils/format.js';

/** One term's snapshot: modules and lessons, each opening read only. */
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

/** Terms: the admin starts a new term; editors view each ended term's snapshot, read only. */
export default function TermsPage() {
  useDocumentTitle('Terms');
  const { user } = useAuth();
  const toast = useToast();
  const allowed = canEditCourseContent(user);
  const admin = isAdmin(user);
  const [terms, setTerms] = useState(null);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null);
  // A second click while the first is on its way is ignored (the server also refuses a second term).
  const sending = useRef(false);

  const load = useCallback(() => listTerms().then(setTerms).catch(setError), []);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);

  if (!allowed) return <div className="page"><PageHeader title="Terms" /><ContentManagedNote /></div>;
  if (error && !terms) return <ErrorState error={error} onRetry={load} />;
  if (!terms) return <LoadingState label="Loading terms…" />;
  const current = terms.find((t) => t.isCurrent) ?? null;

  const start = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const result = await startTerm(name.trim(), current?._id ?? null);
      toast.success(`"${result.term.name}" has started. A snapshot of "${result.ended.name}" was saved.`);
      setName('');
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
      <PageHeader title="Terms" subtitle="Each term keeps a read only snapshot of the modules and lessons as they were when it ended." />
      {admin && (
        <Card title="Start a new term" icon="refresh">
          <p className="text-muted">The current term ends and a snapshot of every module and lesson is saved. The live content does not change. Students keep all their results.</p>
          <form className="terms-start" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) setConfirm(true); }}>
            <TextInput label="Name of the new term" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="For example: Second semester 2026 to 2027" required />
            <Button type="submit" className="touch-44" icon="play" disabled={name.trim().length < 2 || busy}>Start a new term</Button>
          </form>
        </Card>
      )}
      <Card title="All terms" icon="clock">
        <ul className="terms-list">
          {terms.map((t) => (
            <li key={t._id} className="terms-list__item">
              <div>
                <strong>{t.name}</strong>{' '}
                {t.isCurrent ? <StatusPill tone="green">Current</StatusPill> : <StatusPill tone="neutral">Ended</StatusPill>}
                <p className="text-muted text-sm">{formatDate(t.startedAt)}{t.endedAt ? ` to ${formatDate(t.endedAt)}` : ' to now'}{t.snapshot ? ` · ${t.snapshot.modules} module${t.snapshot.modules === 1 ? '' : 's'}, ${t.snapshot.lessons} lesson${t.snapshot.lessons === 1 ? '' : 's'} saved` : ''}</p>
              </div>
              {t.snapshot
                ? <Button className="touch-44" variant="secondary" icon="eye" onClick={() => setViewing(t)}>View snapshot</Button>
                : <span className="text-muted text-sm">{t.isCurrent ? 'The snapshot is saved when this term ends.' : 'No snapshot.'}</span>}
            </li>
          ))}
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
        message={`"${current?.name ?? 'The current term'}" ends now and its snapshot is saved. New games count in the new term. Nothing in the live content or in students' results changes.`}
        confirmLabel="Start the new term"
      />
    </div>
  );
}
