import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  getInstructorAccessCodeStatus,
  listInstructorCourseAccess,
  rotateInstructorAccessCode,
  setInstructorCourseAccess,
} from '../../services/courseAccessService.js';
import { canEditCourseContent } from '../../utils/contentPermission.js';

const when = (value) => value ? new Date(value).toLocaleString() : 'Not available';

export default function CourseAccessPage() {
  useDocumentTitle('Course access');
  const { user, isReady, refreshUser } = useAuth();
  const toast = useToast();
  const allowed = canEditCourseContent(user);
  const [instructors, setInstructors] = useState(null);
  const [codeStatus, setCodeStatus] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [rotating, setRotating] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [newCode, setNewCode] = useState('');
  const [copied, setCopied] = useState(false);
  const sending = useRef(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [accounts, status] = await Promise.all([listInstructorCourseAccess(), getInstructorAccessCodeStatus()]);
      setInstructors(accounts);
      setCodeStatus(status);
    } catch (error) {
      setLoadError(error);
    }
  }, []);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  if (!isReady && !user) return <LoadingState label="Loading Course access..." />;
  if (!allowed) return <Navigate to="/instructor" replace />;
  if (loadError && !instructors) return <ErrorState error={loadError} onRetry={load} />;
  if (!instructors || !codeStatus) return <LoadingState label="Loading Course access..." />;

  const toggleAccess = async (instructor) => {
    setBusyId(String(instructor._id));
    try {
      await setInstructorCourseAccess(instructor._id, !instructor.canEditCourseContent);
      toast.success(instructor.canEditCourseContent ? 'Course access was revoked.' : 'Course access was granted.');
      setConfirm(null);
      await load();
      if (String(instructor._id) === String(user?._id)) await refreshUser();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyId(null);
    }
  };

  const generateCode = async () => {
    if (sending.current) return;
    sending.current = true;
    setRotating(true);
    setCopied(false);
    try {
      const result = await rotateInstructorAccessCode();
      setNewCode(result.code);
      setCodeStatus({ configured: true, createdBy: result.createdBy, updatedAt: result.updatedAt, rotatedAt: result.rotatedAt });
      toast.success('The new instructor access code is ready. Copy and share it securely.');
      setConfirm(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      sending.current = false;
      setRotating(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(newCode);
      setCopied(true);
      toast.success('The new code was copied. Store and share it securely.');
    } catch {
      toast.error('Copy failed. Select the code and copy it manually.');
    }
  };

  const requested = confirm?.kind === 'access' ? confirm.instructor : null;
  const isRevoke = requested?.canEditCourseContent;

  return (
    <div className="page course-access-page">
      <PageHeader
        title="Course access"
        subtitle="Manage which instructors can edit shared course content and rotate the instructor registration code."
      />

      {loadError && <p className="form-error" role="alert">{loadError.message}</p>}

      <Card title="Instructor permissions" icon="users">
        <p className="text-muted">Course access belongs to instructor accounts. Section management and student records remain available to instructors according to their section permissions.</p>
        {instructors.length === 0 ? (
          <EmptyState title="No instructors found" message="Instructor accounts will appear here when they are registered." />
        ) : (
          <ul className="course-access-list">
            {instructors.map((instructor) => {
              const hasAccess = instructor.canEditCourseContent === true;
              const self = String(instructor._id) === String(user?._id);
              return (
                <li className="course-access-row" key={instructor._id}>
                  <div className="course-access-row__identity">
                    <strong>{instructor.firstName} {instructor.lastName}{self ? ' (you)' : ''}</strong>
                    <span className="text-muted">{instructor.email}</span>
                    <span className="text-muted">Account status: {instructor.status}</span>
                  </div>
                  <div className="course-access-row__actions">
                    <StatusPill tone={hasAccess ? 'green' : 'neutral'}>{hasAccess ? 'Course access' : 'No Course access'}</StatusPill>
                    <Button
                      size="sm"
                      variant={hasAccess ? 'danger' : 'secondary'}
                      isLoading={busyId === String(instructor._id)}
                      disabled={Boolean(busyId)}
                      onClick={() => hasAccess ? setConfirm({ kind: 'access', instructor }) : toggleAccess(instructor)}
                    >
                      {hasAccess ? 'Revoke access' : 'Grant access'}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Instructor access code" icon="lock">
        <p className="text-muted">Instructors need this code and their email verification code to register. The current code cannot be viewed again after it is generated.</p>
        {codeStatus.configured ? (
          <div className="course-access-code-status">
            <StatusPill tone="green">Code is set</StatusPill>
            <span>Set by {codeStatus.createdBy || 'an instructor'}</span>
            <span>Last updated {when(codeStatus.updatedAt)}</span>
            {codeStatus.rotatedAt && <span>Last rotated {when(codeStatus.rotatedAt)}</span>}
          </div>
        ) : (
          <p className="text-muted">No instructor access code is configured. Instructor registration is closed until a code is set.</p>
        )}

        {newCode ? (
          <div className="course-access-new-code" role="status">
            <strong>Copy this new code now</strong>
            <p>It is shown only once. Store it securely and share it only with instructors. Rotating again invalidates this code.</p>
            <code className="course-access-new-code__value">{newCode}</code>
            <div className="course-access-new-code__actions">
              <Button size="sm" variant="secondary" icon="copy" onClick={copyCode}>{copied ? 'Copied' : 'Copy code'}</Button>
              <Button size="sm" variant="ghost" onClick={() => setNewCode('')}>I saved the code</Button>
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
        onConfirm={confirm?.kind === 'code' ? generateCode : () => toggleAccess(requested)}
        isLoading={rotating || Boolean(busyId)}
        title={confirm?.kind === 'code' ? (codeStatus.configured ? 'Rotate the instructor code?' : 'Generate an instructor code?') : `Revoke Course access from ${requested?.firstName ?? ''} ${requested?.lastName ?? ''}?`}
        message={confirm?.kind === 'code'
          ? 'A new code will be shown once. Copy and share it securely. If a code already exists, rotation immediately invalidates it and the previous code will no longer work.'
          : 'This instructor will lose access to shared course editing. The server prevents revoking access if that would leave no active instructor with Course access.'}
        confirmLabel={confirm?.kind === 'code' ? (codeStatus.configured ? 'Rotate code' : 'Generate code') : 'Revoke access'}
      />
    </div>
  );
}
