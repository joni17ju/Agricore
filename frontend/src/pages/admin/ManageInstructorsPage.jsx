import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Button from '../../components/common/Button.jsx';
import MoreMenu from '../../components/common/MoreMenu.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { Avatar, EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { SearchInput, SelectInput } from '../../components/common/Form.jsx';
import AddInstructorDialog, { TemporaryPasswordDialog } from '../../components/admin/AddInstructorDialog.jsx';
import ManageAccessDrawer from '../../components/admin/ManageAccessDrawer.jsx';
import Pager from '../../components/admin/Pager.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  approveInstructor,
  changeAccountRole,
  getPermissionCatalog,
  listInstructorAccounts,
  rejectInstructor,
  resendInstructorInvite,
  resetInstructorAccess,
  setInstructorStatus,
} from '../../services/adminService.js';
import '../../components/admin/manage.css';

const PAGE_SIZE = 10;
const PRESET_NAMES = { standard: 'Standard instructor', editor: 'Course editor', readonly: 'Read only', custom: 'Custom access', admin: 'All access' };
const STATUS = { active: ['green', 'Active'], pending: ['amber', 'Waiting'], inactive: ['neutral', 'Inactive'] };

/** What the confirm box says for each risky action. */
const CONFIRMS = {
  promote: (p) => ({ title: `Make ${p.firstName} ${p.lastName} an administrator?`, message: 'An administrator can change all course content and every account. Only do this for the program head or a person they trust.', label: 'Make administrator' }),
  demote: (p) => ({ title: `Make ${p.firstName} ${p.lastName} an instructor again?`, message: 'They will lose all administrator pages. The last administrator cannot be changed.', label: 'Make instructor' }),
  deactivate: (p) => ({ title: `Deactivate ${p.firstName} ${p.lastName}?`, message: 'They cannot sign in until you activate the account again. Nothing is deleted.', label: 'Deactivate' }),
  reject: (p) => ({ title: `Reject ${p.firstName} ${p.lastName}?`, message: 'This removes the request. They can ask again with a new sign up.', label: 'Reject' }),
  reset: (p) => ({ title: `Send a reset email to ${p.firstName} ${p.lastName}?`, message: `We email ${p.email} a code to choose a new password. No password is shown to anyone.`, label: 'Send reset email', variant: 'primary' }),
};

export default function ManageInstructorsPage() {
  useDocumentTitle('Manage instructors');
  const { user } = useAuth();
  const toast = useToast();
  const [people, setPeople] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [accessFor, setAccessFor] = useState(null);
  const [adding, setAdding] = useState(false);
  // The answer of a new account made with a temporary password. Kept only while its dialog is open.
  const [secretResult, setSecretResult] = useState(null);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const sending = useRef(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [rows, perms] = await Promise.all([listInstructorAccounts(), getPermissionCatalog()]);
      setPeople(rows);
      setCatalog(perms);
    } catch (error) {
      setLoadError(error);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [search, role, status]);

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (people ?? [])
      .filter((p) => !role || p.role === role)
      .filter((p) => !status || p.status === status)
      .filter((p) => !text || `${p.firstName} ${p.lastName} ${p.email}`.toLowerCase().includes(text))
      // Waiting requests first, then by name.
      .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
  }, [people, search, role, status]);

  if (loadError && !people) return <ErrorState error={loadError} onRetry={load} />;
  if (!people) return <LoadingState label="Loading instructors..." />;

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE);
  const waiting = people.filter((p) => p.status === 'pending').length;

  const act = async (person, work, message) => {
    if (sending.current) return undefined;
    sending.current = true;
    setBusyId(String(person._id));
    try {
      const result = await work();
      toast.success(typeof message === 'function' ? message(result) : message);
      setConfirm(null);
      await load();
      return result;
    } catch (error) {
      toast.error(error.message);
      setConfirm(null);
      return undefined;
    } finally {
      sending.current = false;
      setBusyId(null);
    }
  };

  const runConfirmed = () => {
    const { kind, person } = confirm;
    if (kind === 'promote') return act(person, () => changeAccountRole(person._id, 'admin'), 'Now an administrator.');
    if (kind === 'demote') return act(person, () => changeAccountRole(person._id, 'instructor'), 'Now an instructor.');
    if (kind === 'deactivate') return act(person, () => setInstructorStatus(person._id, 'inactive'), 'Account deactivated.');
    if (kind === 'reject') return act(person, () => rejectInstructor(person._id), 'Request rejected.');
    if (kind === 'reset') return act(person, () => resetInstructorAccess(person._id), (r) => `Reset email sent to ${r?.email ?? person.email}.`);
    return undefined;
  };

  const created = async (result) => {
    setAdding(false);
    if (result.temporaryPassword) setSecretResult(result);
    else toast.success(`Invite sent to ${result.account.email}`);
    await load();
  };

  const dialog = confirm ? CONFIRMS[confirm.kind](confirm.person) : null;

  return (
    <div className="page manage-page">
      <PageHeader title="Manage instructors" subtitle="Approve new instructors, choose what each one can do, and keep accounts safe."
        actions={<Button icon="user-plus" className="touch-44" onClick={() => setAdding(true)}>Add instructor</Button>} />
      {loadError && <p className="form-error" role="alert">{loadError.message}</p>}

      <div className="manage-toolbar">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" label="Search instructors" />
        <SelectInput label="Role" value={role} onChange={(e) => setRole(e.target.value)} options={[{ value: '', label: 'All roles' }, { value: 'instructor', label: 'Instructors' }, { value: 'admin', label: 'Administrators' }]} />
        <SelectInput label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All' }, { value: 'pending', label: `Waiting (${waiting})` }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
      </div>
      <p className="manage-count text-muted" aria-live="polite">{filtered.length} account{filtered.length === 1 ? '' : 's'}</p>

      {shown.length === 0 ? (
        <EmptyState title="No one matches" message="Try another search or filter." />
      ) : (
        <ul className="people-list" aria-label="Instructors and administrators">
          {shown.map((p) => {
            const self = String(p._id) === String(user?._id);
            const isAdmin = p.role === 'admin';
            const busy = Boolean(busyId);
            const [tone, statusText] = STATUS[p.status] ?? STATUS.inactive;
            return (
              <li className="manage-row" key={p._id}>
                <div className="manage-row__who">
                  <Avatar firstName={p.firstName} lastName={p.lastName} src={p.avatarUrl} size={40} />
                  <div className="manage-row__text">
                    <strong>{p.firstName} {p.lastName}{self ? ' (you)' : ''}</strong>
                    <span className="text-muted manage-row__email">{p.email}</span>
                    <span className="manage-row__chips">
                      <StatusPill tone={isAdmin ? 'green' : 'neutral'}>{isAdmin ? 'Administrator' : 'Instructor'}</StatusPill>
                      <StatusPill tone={tone}>{statusText}</StatusPill>
                      {!isAdmin && p.status !== 'pending' && <StatusPill tone="blue" icon="shield">{PRESET_NAMES[p.preset] ?? 'Custom access'}</StatusPill>}
                      <span className="text-muted">{p.sectionCount} section{p.sectionCount === 1 ? '' : 's'}</span>
                    </span>
                  </div>
                </div>
                <div className="manage-row__actions">
                  {p.status === 'pending' ? (
                    <>
                      <Button size="sm" isLoading={busyId === String(p._id)} disabled={busy} onClick={() => act(p, () => approveInstructor(p._id), 'Instructor approved.')}>Approve</Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'reject', person: p })}>Reject</Button>
                    </>
                  ) : (
                    <>
                      {!isAdmin && <Button size="sm" icon="shield" disabled={busy} onClick={() => setAccessFor(p)}>Manage access</Button>}
                      {!self && (p.status === 'active'
                        ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirm({ kind: 'deactivate', person: p })}>Deactivate</Button>
                        : <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(p, () => setInstructorStatus(p._id, 'active'), 'Account activated.')}>Activate</Button>)}
                      <MoreMenu
                        label={`More for ${p.firstName} ${p.lastName}`}
                        items={[
                          { label: 'Resend invite', icon: 'mail', hidden: isAdmin || !p.awaitingPassword, disabled: busy, onClick: () => act(p, () => resendInstructorInvite(p._id), (r) => `Invite sent to ${r?.email ?? p.email}`) },
                          { label: 'Reset access (email)', icon: 'mail', hidden: isAdmin, disabled: busy, onClick: () => setConfirm({ kind: 'reset', person: p }) },
                          { label: 'Make administrator', icon: 'shield', hidden: isAdmin, disabled: busy || p.status !== 'active', onClick: () => setConfirm({ kind: 'promote', person: p }) },
                          { label: 'Make instructor', icon: 'user', hidden: !isAdmin, disabled: busy, danger: true, onClick: () => setConfirm({ kind: 'demote', person: p }) },
                        ]}
                      />
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={Math.min(page, pages)} pages={pages} onPage={setPage} />

      {accessFor && (
        <ManageAccessDrawer
          person={accessFor}
          catalog={catalog}
          onClose={() => setAccessFor(null)}
          onSaved={async () => { setAccessFor(null); await load(); }}
        />
      )}

      <AddInstructorDialog isOpen={adding} onClose={() => setAdding(false)} onCreated={created} presets={catalog?.presets ?? []} />
      <TemporaryPasswordDialog result={secretResult} onDone={() => setSecretResult(null)} />

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirmed}
        isLoading={Boolean(busyId)}
        variant={dialog?.variant ?? 'danger'}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel={dialog?.label ?? 'Confirm'}
      />
    </div>
  );
}
