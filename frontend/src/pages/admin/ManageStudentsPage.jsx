import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../../components/common/Button.jsx';
import MoreMenu from '../../components/common/MoreMenu.jsx';
import Modal, { ConfirmDialog } from '../../components/common/Modal.jsx';
import { Avatar, EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { SearchInput, SelectInput, TextInput } from '../../components/common/Form.jsx';
import { ProgressBar } from '../../components/common/Progress.jsx';
import Pager from '../../components/admin/Pager.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  approveStudent, bulkStudents, listAllSections, listStudents, moveStudent, rejectStudent, removeStudent, resetStudentAccess, setStudentStatus,
} from '../../services/adminService.js';
import { listTerms } from '../../services/termService.js';
import '../../components/admin/manage.css';

const STATUS = { active: ['green', 'Active'], pending: ['amber', 'Waiting'], inactive: ['neutral', 'Inactive'] };
const nameOf = (s) => `${s.firstName} ${s.lastName}`;

/**
 * Manage students (administrator only): every student in every section, with
 * search, filters and pages. Approve or reject, turn on or off, move to another
 * section (progress stays), send a reset email, or remove (records are kept).
 */
export default function ManageStudentsPage() {
  useDocumentTitle('Manage students');
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [sections, setSections] = useState([]);
  const [years, setYears] = useState([]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [status, setStatus] = useState('');
  const [termId, setTermId] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [moveTo, setMoveTo] = useState('');
  const [typed, setTyped] = useState('');
  const sending = useRef(false);

  // Searching waits until typing stops for a moment.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => { setPage(1); setSelected([]); }, [query, sectionId, status, termId]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setData(await listStudents({ search: query, sectionId, status, termId, page, pageSize: 25 }));
    } catch (error) {
      setLoadError(error);
    }
  }, [query, sectionId, status, termId, page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    listAllSections().then(setSections).catch(() => {});
    listTerms().then(setYears).catch(() => {});
  }, []);

  if (loadError && !data) return <ErrorState error={loadError} onRetry={load} />;
  if (!data) return <LoadingState label="Loading students..." />;

  const sectionOptions = sections.map((s) => ({ value: String(s._id), label: s.schoolYear ? `${s.sectionName} (${s.schoolYear})` : s.sectionName }));
  const allOnPage = data.rows.length > 0 && data.rows.every((r) => selected.includes(String(r._id)));
  const toggle = (id) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleAll = () => setSelected(allOnPage ? [] : data.rows.map((r) => String(r._id)));

  const run = async (work, message) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const result = await work();
      toast.success(typeof message === 'function' ? message(result) : message);
      setConfirm(null);
      setTyped('');
      await load();
    } catch (error) {
      toast.error(error.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const openMove = (students) => { setMoveTo(''); setConfirm({ kind: 'move', students }); };
  const doMove = () => {
    const { students } = confirm;
    const label = sectionOptions.find((o) => o.value === moveTo)?.label ?? 'the section';
    if (students.length === 1) return run(() => moveStudent(students[0]._id, moveTo), `${nameOf(students[0])} moved to ${label}.`);
    return run(() => bulkStudents('move', students.map((s) => String(s._id)), moveTo), (r) => { setSelected([]); return `${r.changed} moved to ${label}.`; });
  };
  const doBulk = (action) => run(() => bulkStudents(action, selected), (r) => {
    setSelected([]);
    return `${r.changed} ${action === 'approve' ? 'approved' : 'rejected'}${r.skipped ? `, ${r.skipped} skipped (not waiting)` : ''}.`;
  });

  const picked = data.rows.filter((r) => selected.includes(String(r._id)));
  const simple = confirm && ['reject', 'deactivate', 'reset', 'bulk-approve', 'bulk-reject'].includes(confirm.kind) ? {
    reject: { title: `Reject ${nameOf(confirm.student ?? { firstName: '', lastName: '' })}?`, message: 'The request is removed. They can sign up again.', label: 'Reject', go: () => run(() => rejectStudent(confirm.student._id), 'Request rejected.') },
    deactivate: { title: `Deactivate ${nameOf(confirm.student ?? { firstName: '', lastName: '' })}?`, message: 'They cannot sign in until you activate the account again. Their progress stays.', label: 'Deactivate', go: () => run(() => setStudentStatus(confirm.student._id, 'inactive'), 'Student deactivated.') },
    reset: { title: `Send a reset email to ${nameOf(confirm.student ?? { firstName: '', lastName: '' })}?`, message: `We email ${confirm.student?.email} a code to choose a new password. No password is shown.`, label: 'Send reset email', variant: 'primary', go: () => run(() => resetStudentAccess(confirm.student._id), (r) => `Reset email sent to ${r.email}.`) },
    'bulk-approve': { title: `Approve ${selected.length} selected?`, message: 'Only waiting requests are approved; others are skipped.', label: 'Approve', variant: 'primary', go: () => doBulk('approve') },
    'bulk-reject': { title: `Reject ${selected.length} selected?`, message: 'Only waiting requests are rejected and removed; others are skipped.', label: 'Reject', go: () => doBulk('reject') },
  }[confirm.kind] : null;

  return (
    <div className="page manage-page">
      <PageHeader title="Manage students" subtitle="Every student in every section. Moving a student keeps all their progress." />
      {loadError && <p className="form-error" role="alert">{loadError.message}</p>}

      <div className="manage-toolbar manage-toolbar--four">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name, email or school ID" label="Search students" />
        <SelectInput label="Section" value={sectionId} onChange={(e) => setSectionId(e.target.value)} options={[{ value: '', label: 'All sections' }, ...sectionOptions]} />
        <SelectInput label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All' }, { value: 'pending', label: 'Waiting' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
        <SelectInput label="School year" value={termId} onChange={(e) => setTermId(e.target.value)} options={[{ value: '', label: 'All years' }, ...years.map((y) => ({ value: String(y._id), label: y.isCurrent ? `${y.name} (current)` : y.name }))]} />
      </div>

      <div className="manage-bulk" role="region" aria-label="Selected students">
        <label className="access-check manage-bulk__all">
          <input type="checkbox" checked={allOnPage} onChange={toggleAll} disabled={!data.rows.length} />
          <span>{selected.length ? `${selected.length} selected` : `Select all on this page (${data.total} student${data.total === 1 ? '' : 's'} found)`}</span>
        </label>
        {selected.length > 0 && (
          <div className="manage-bulk__actions">
            <Button size="sm" disabled={busy} onClick={() => setConfirm({ kind: 'bulk-approve' })}>Approve</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'bulk-reject' })}>Reject</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => openMove(picked)}>Move to section</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
          </div>
        )}
      </div>

      {data.rows.length === 0 ? (
        <EmptyState title="No students match" message="Try another search or filter." />
      ) : (
        <ul className="people-list" aria-label="Students">
          {data.rows.map((s) => {
            const id = String(s._id);
            const [tone, statusText] = STATUS[s.status] ?? STATUS.inactive;
            return (
              <li className={`manage-row manage-row--student${selected.includes(id) ? ' is-selected' : ''}`} key={id}>
                <div className="manage-row__who">
                  <label className="manage-row__pick">
                    <input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} />
                    <span className="visually-hidden">Select {nameOf(s)}</span>
                  </label>
                  <Avatar firstName={s.firstName} lastName={s.lastName} src={s.avatarUrl} size={40} />
                  <div className="manage-row__text">
                    <strong>{nameOf(s)}</strong>
                    <span className="text-muted manage-row__email">{s.email}{s.schoolId ? ` | ${s.schoolId}` : ''}</span>
                    <span className="manage-row__chips">
                      <StatusPill tone={tone}>{statusText}</StatusPill>
                      <StatusPill tone="neutral" icon="users">{s.section?.sectionName ?? 'No section'}</StatusPill>
                      {s.section?.schoolYear && <StatusPill tone="blue">{s.section.schoolYear}</StatusPill>}
                    </span>
                  </div>
                </div>
                <div className="manage-row__progress">
                  <ProgressBar value={s.progressPercent} label={`Lessons done: ${s.lessonsDone} of ${s.lessonCount}`} size="sm" />
                  <span className="manage-row__score">{s.progressPercent}% done | Average score {s.averageScore == null ? 'none yet' : `${s.averageScore}%`}</span>
                </div>
                <div className="manage-row__actions">
                  {s.status === 'pending' && (
                    <>
                      <Button size="sm" disabled={busy} onClick={() => run(() => approveStudent(s._id), `${nameOf(s)} approved.`)}>Approve</Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'reject', student: s })}>Reject</Button>
                    </>
                  )}
                  <MoreMenu
                    label={`More for ${nameOf(s)}`}
                    items={[
                      { label: 'Deactivate', icon: 'ban', hidden: s.status !== 'active', disabled: busy, onClick: () => setConfirm({ kind: 'deactivate', student: s }) },
                      { label: 'Activate', icon: 'check', hidden: s.status !== 'inactive', disabled: busy, onClick: () => run(() => setStudentStatus(s._id, 'active'), `${nameOf(s)} activated.`) },
                      { label: 'Move to section', icon: 'arrow-right', disabled: busy, onClick: () => openMove([s]) },
                      { label: 'Send password reset email', icon: 'mail', hidden: s.status === 'pending', disabled: busy, onClick: () => setConfirm({ kind: 'reset', student: s }) },
                      { label: 'Remove student', icon: 'trash', danger: true, disabled: busy, onClick: () => { setTyped(''); setConfirm({ kind: 'remove', student: s }); } },
                    ]}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={data.page} pages={data.pages} onPage={setPage} />

      <ConfirmDialog
        isOpen={Boolean(simple)}
        onClose={() => setConfirm(null)}
        onConfirm={() => simple?.go()}
        isLoading={busy}
        variant={simple?.variant ?? 'danger'}
        title={simple?.title ?? ''}
        message={simple?.message ?? ''}
        confirmLabel={simple?.label ?? 'Confirm'}
      />

      <Modal
        isOpen={confirm?.kind === 'move'}
        onClose={() => setConfirm(null)}
        size="sm"
        title={confirm?.kind === 'move' ? (confirm.students.length === 1 ? `Move ${nameOf(confirm.students[0])}?` : `Move ${confirm.students.length} students?`) : ''}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
            <Button onClick={doMove} disabled={!moveTo} isLoading={busy}>Move</Button>
          </>
        )}
      >
        <SelectInput label="New section" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} placeholder="Choose a section" options={sectionOptions} />
        <p className="text-muted">Their lessons, missions, XP and badges stay with them. Only the section changes.</p>
      </Modal>

      <Modal
        isOpen={confirm?.kind === 'remove'}
        onClose={() => setConfirm(null)}
        size="sm"
        title={confirm?.kind === 'remove' ? `Remove ${nameOf(confirm.student)}?` : ''}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" disabled={confirm?.kind !== 'remove' || typed.trim().toLowerCase() !== confirm.student.email} isLoading={busy} onClick={() => run(() => removeStudent(confirm.student._id, typed.trim()), 'Student removed. Their records are kept.')}>Remove student</Button>
          </>
        )}
      >
        {confirm?.kind === 'remove' && (
          <>
            <p>The student can no longer sign in and is hidden from every list. Their scores and history are kept for reports.</p>
            <TextInput label={`Type ${confirm.student.email} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </>
        )}
      </Modal>
    </div>
  );
}
