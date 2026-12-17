import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  approveInstructor,
  changeAccountRole,
  getAccessCodeStatus,
  listInstructorAccounts,
  rejectInstructor,
  resetInstructorAccess,
  rotateAccessCode,
  setInstructorStatus,
} from '../../services/adminService.js';

const when = (value) => (value ? new Date(value).toLocaleString() : 'Not available');

/** What the confirm box says for each risky action. */
const CONFIRMS = {
  promote: (p) => ({ title: `Make ${p.firstName} ${p.lastName} an administrator?`, message: 'An administrator can change all course content and every account. Only do this for the program head or a person they trust.', label: 'Make administrator', variant: 'danger' }),
  demote: (p) => ({ title: `Make ${p.firstName} ${p.lastName} an instructor again?`, message: 'They will lose all administrator pages. The last administrator cannot be changed.', label: 'Make instructor', variant: 'danger' }),
  deactivate: (p) => ({ title: `Deactivate ${p.firstName} ${p.lastName}?`, message: 'They cannot sign in until you activate the account again. Nothing is deleted.', label: 'Deactivate', variant: 'danger' }),
  reject: (p) => ({ title: `Reject ${p.firstName} ${p.lastName}?`, message: 'This removes the request. They can ask again with a new sign up.', label: 'Reject', variant: 'danger' }),
  reset: (p) => ({ title: `Reset access for ${p.firstName} ${p.lastName}?`, message: 'A temporary password is made and shown once. They must change it the first time they sign in.', label: 'Reset access', variant: 'danger' }),
  code: (_p, configured) => ({ title: configured ? 'Rotate the instructor code?' : 'Generate an instructor code?', message: 'A new code will be shown once. Copy and share it securely. If a code already exists, the old code stops working right away.', label: configured ? 'Rotate code' : 'Generate code', variant: 'danger' }),
};

export default function ManageInstructorsPage() {
  useDocumentTitle('Manage instructors');
  const { user } = useAuth();
  const toast = useToast();
  const [people, setPeople] = useState(null);
  const [codeStatus, setCodeStatus] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [newCode, setNewCode] = useState('');
  const [tempPassword, setTempPassword] = useState(null);
  const [copied, setCopied] = useState(false);
  const sending = useRef(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [accounts, status] = await Promise.all([listInstructorAccounts(), getAccessCodeStatus()]);
      setPeople(accounts);
      setCodeStatus(status);
    } catch (error) {
      setLoadError(error);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loadError && !people) return <ErrorState error={loadError} onRetry={load} />;
  if (!people || !codeStatus) return <LoadingState label="Loading instructors..." />;

  const pending = people.filter((p) => p.role === 'instructor' && p.status === 'pending');
  const others = people.filter((p) => !(p.role === 'instructor' && p.status === 'pending'));

  const act = async (person, work, message) => {
    if (sending.current) return;
    sending.current = true;
    setBusyId(String(person._id));
    try {
      const result = await work();
      toast.success(message);
      setConfirm(null);
      await load();
      return result;
    } catch (error) {
      toast.error(error.message);
      setConfirm(null);
    } finally {
      sending.current = false;
      setBusyId(null);
    }
    return undefined;
  };

  const runConfirmed = async () => {
    const { kind, person } = confirm;
    if (kind === 'promote') return act(person, () => changeAccountRole(person._id, 'admin'), 'Now an administrator.');
    if (kind === 'demote') return act(person, () => changeAccountRole(person._id, 'instructor'), 'Now an instructor.');
    if (kind === 'deactivate') return act(person, () => setInstructorStatus(person._id, 'inactive'), 'Account deactivated.');
    if (kind === 'reject') return act(person, () => rejectInstructor(person._id), 'Request rejected.');
    if (kind === 'reset') {
      const result = await act(person, () => resetInstructorAccess(person._id), 'Temporary password made.');
      if (result?.temporaryPassword) setTempPassword({ name: `${person.firstName} ${person.lastName}`, password: result.temporaryPassword });
      return undefined;
    }
    setBusyId('code');
    try {
      const result = await rotateAccessCode();
      setNewCode(result.code);
      setCodeStatus({ configured: true, createdBy: result.createdBy, updatedAt: result.updatedAt, rotatedAt: result.rotatedAt });
      toast.success('The new instructor access code is ready. Copy and share it securely.');
      setConfirm(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
    return undefined;
  };

  const copy = async (text, message) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(message);
    } catch {
      toast.error('Copy failed. Select the text and copy it by hand.');
    }
  };

  const dialog = confirm ? CONFIRMS[confirm.kind](confirm.person, codeStatus.configured) : null;

  return (
    <div className="page course-access-page">
      <PageHeader title="Manage instructors" subtitle="Approve new instructors, choose who is an administrator, and share the instructor access code." />
      {loadError && <p className="form-error" role="alert">{loadError.message}</p>}

      {pending.length > 0 && (
        <Card title="Waiting for approval" icon="user-check">
          <ul className="course-access-list">
            {pending.map((p) => (
              <li className="course-access-row" key={p._id}>
                <div className="course-access-row__identity">
                  <strong>{p.firstName} {p.lastName}</strong>
                  <span className="text-muted">{p.email}</span>
                </div>
                <div className="course-access-row__actions">
                  <Button size="sm" isLoading={busyId === String(p._id)} disabled={Boolean(busyId)} onClick={() => act(p, () => approveInstructor(p._id), 'Instructor approved.')}>Approve</Button>
                  <Button size="sm" variant="danger" disabled={Boolean(busyId)} onClick={() => setConfirm({ kind: 'reject', person: p })}>Reject</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Instructors and administrators" icon="users">
        {others.length === 0 ? (
          <EmptyState title="No instructors found" message="Instructor accounts will appear here when they sign up." />
        ) : (
          <ul className="course-access-list">
            {others.map((p) => {
              const self = String(p._id) === String(user?._id);
              const isAdminAccount = p.role === 'admin';
              return (
                <li className="course-access-row" key={p._id}>
                  <div className="course-access-row__identity">
                    <strong>{p.firstName} {p.lastName}{self ? ' (you)' : ''}</strong>
                    <span className="text-muted">{p.email}</span>
                    <span className="text-muted">{p.sectionCount} section{p.sectionCount === 1 ? '' : 's'} | Account {p.status}</span>
                  </div>
                  <div className="course-access-row__actions">
                    <StatusPill tone={isAdminAccount ? 'green' : 'neutral'}>{isAdminAccount ? 'Administrator' : 'Instructor'}</StatusPill>
                    {isAdminAccount ? (
                      <Button size="sm" variant="secondary" disabled={Boolean(busyId)} onClick={() => setConfirm({ kind: 'demote', person: p })}>Make instructor</Button>
                    ) : (
                      <>
                        <Button size="sm" variant="secondary" disabled={Boolean(busyId) || p.status !== 'active'} onClick={() => setConfirm({ kind: 'promote', person: p })}>Make administrator</Button>
                        {p.status === 'active'
                          ? <Button size="sm" variant="secondary" disabled={Boolean(busyId)} onClick={() => setConfirm({ kind: 'deactivate', person: p })}>Deactivate</Button>
                          : <Button size="sm" variant="secondary" disabled={Boolean(busyId)} onClick={() => act(p, () => setInstructorStatus(p._id, 'active'), 'Account activated.')}>Activate</Button>}
                        <Button size="sm" variant="ghost" disabled={Boolean(busyId)} onClick={() => setConfirm({ kind: 'reset', person: p })}>Reset access</Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {tempPassword && (
        <Card title={`Temporary password for ${tempPassword.name}`} icon="lock">
          <div className="course-access-new-code" role="status">
            <strong>Copy this now</strong>
            <p>It is shown only once. Give it to the person in private. They must change it when they sign in.</p>
            <code className="course-access-new-code__value">{tempPassword.password}</code>
            <div className="course-access-new-code__actions">
              <Button size="sm" variant="secondary" icon="copy" onClick={() => copy(tempPassword.password, 'Copied.')}>{copied ? 'Copied' : 'Copy'}</Button>
              <Button size="sm" variant="ghost" onClick={() => { setTempPassword(null); setCopied(false); }}>I saved it</Button>
            </div>
          </div>
        </Card>
      )}

      <Card title="Instructor access code" icon="lock">
        <p className="text-muted">New instructors need this code to sign up. The current code cannot be viewed again after it is made. Only you can rotate it.</p>
        {codeStatus.configured ? (
          <div className="course-access-code-status">
            <StatusPill tone="green">Code is set</StatusPill>
            <span>Set by {codeStatus.createdBy || 'an administrator'}</span>
            <span>Last updated {when(codeStatus.updatedAt)}</span>
            {codeStatus.rotatedAt && <span>Last rotated {when(codeStatus.rotatedAt)}</span>}
          </div>
        ) : (
          <p className="text-muted">No instructor access code is set. Instructor sign up is closed until a code is made.</p>
        )}
        {newCode ? (
          <div className="course-access-new-code" role="status">
            <strong>Copy this new code now</strong>
            <p>It is shown only once. Share it only with instructors. Rotating again stops this code from working.</p>
            <code className="course-access-new-code__value">{newCode}</code>
            <div className="course-access-new-code__actions">
              <Button size="sm" variant="secondary" icon="copy" onClick={() => copy(newCode, 'The new code was copied. Store and share it securely.')}>{copied ? 'Copied' : 'Copy code'}</Button>
              <Button size="sm" variant="ghost" onClick={() => { setNewCode(''); setCopied(false); }}>I saved the code</Button>
            </div>
          </div>
        ) : (
          <Button variant={codeStatus.configured ? 'danger' : 'primary'} icon="lock" onClick={() => setConfirm({ kind: 'code' })}>
            {codeStatus.configured ? 'Rotate instructor code' : 'Generate instructor code'}
          </Button>
        )}
      </Card>

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirmed}
        isLoading={Boolean(busyId)}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel={dialog?.label ?? 'Confirm'}
      />
    </div>
  );
}
