import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { approveAllInSection, approveStudent, listAccountRequests, rejectStudent } from '../../services/userService.js';
import Button from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import { Avatar, EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { ClosedSectionsBanner } from '../../components/instructor/SectionPasswordNotice.jsx';
import { useClosedSections } from '../../hooks/useClosedSections.js';
import { ALL, UNASSIGNED, defaultView, requestsFor } from '../../utils/accountRequests.js';
import { formatDate } from '../../utils/format.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import BatchBadge from '../../components/common/BatchBadge.jsx';

/**
 * Students waiting to be approved, per section.
 *
 * Each student typed the section password of the section they chose, and only
 * that section's instructor (checked on the server) can approve them. Requests
 * for sections nobody looks after show under "Unassigned" for every
 * instructor, so none is lost. Approving never changes the student's section.
 */
export default function AccountRequestsPage() {
  useDocumentTitle('Account Requests');
  const toast = useToast();
  const [params] = useSearchParams();
  const requests = useAsync(listAccountRequests, []);
  const { closed } = useClosedSections();
  const [picked, setPicked] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [isApprovingAll, setIsApprovingAll] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const data = requests.data;
  const view = picked ?? defaultView(data, params.get('section'));
  const rows = useMemo(() => requestsFor(data, view), [data, view]);
  const currentSection = data?.sections.find((s) => s._id === view) ?? null;

  const approve = async (student) => {
    setBusyId(student._id);
    try {
      await approveStudent(student._id);
      toast.success(`${student.firstName} ${student.lastName} can now sign in.`);
      requests.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = async () => {
    try {
      await rejectStudent(rejecting._id);
      toast.success(`${rejecting.firstName}'s request was rejected.`);
      requests.reload();
    } catch (err) {
      toast.error(err.message);
    }
    setRejecting(null);
  };

  const confirmApproveAll = async () => {
    setIsApprovingAll(true);
    try {
      const { approved } = await approveAllInSection(currentSection._id);
      toast.success(`${approved} student${approved === 1 ? '' : 's'} in ${formatSectionLabel(currentSection, { inline: true })} can now sign in.`);
      requests.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsApprovingAll(false);
      setApprovingAll(false);
    }
  };

  if (requests.isLoading && !data) return <LoadingState label="Loading account requests..." />;
  if (requests.error) return <ErrorState error={requests.error} onRetry={requests.reload} />;

  const total = data.requests.length;
  const views = [
    ...data.sections.map((s) => ({ id: s._id, label: formatSectionLabel(s), count: s.pendingCount })),
    ...(data.unassigned.pendingCount > 0 ? [{ id: UNASSIGNED, label: 'Unassigned', count: data.unassigned.pendingCount }] : []),
    { id: ALL, label: 'All my sections', count: total },
  ];

  const columns = [
    {
      key: 'name',
      header: 'Name',
      primary: true,
      render: (student) => (
        <span className="cell-user">
          <Avatar firstName={student.firstName} lastName={student.lastName} size={34} src={student.avatarUrl} />
          <strong>{student.firstName} {student.lastName}</strong>
        </span>
      ),
    },
    { key: 'section', header: 'Section', render: (student) => <span className="request-section"><BatchBadge section={student} />{student.unassigned ? ' (unassigned)' : ''}</span> },
    { key: 'email', header: 'Email Address' },
    { key: 'schoolId', header: 'School ID', render: (student) => student.schoolId ?? 'Not set' },
    { key: 'requested', header: 'Requested', render: (student) => (student.createdAt ? formatDate(student.createdAt) : 'Not set') },
    {
      key: 'actions',
      header: 'Actions',
      render: (student) => (
        <div className="cell-actions">
          <Button size="sm" className="btn-touch" icon="check" isLoading={busyId === student._id} onClick={() => approve(student)} aria-label={`Approve ${student.firstName} ${student.lastName}`}>
            Approve
          </Button>
          <Button size="sm" className="btn-touch" variant="danger" icon="x" disabled={busyId === student._id} onClick={() => setRejecting(student)} aria-label={`Reject ${student.firstName} ${student.lastName}`}>
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Account Requests"
        subtitle={
          total > 0
            ? `${total} student${total === 1 ? '' : 's'} waiting for approval in your sections.`
            : 'Students who join one of your sections with its section password wait here until you approve them.'
        }
      />

      <ClosedSectionsBanner sections={closed} />

      <div className="request-views" role="group" aria-label="Show requests for">
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            className={`request-view ${view === v.id ? 'is-active' : ''}`}
            aria-pressed={view === v.id}
            onClick={() => setPicked(v.id)}
          >
            <span>{v.label}</span>
            <span className={`request-view__count ${v.count > 0 ? 'has-some' : ''}`} aria-label={`${v.count} waiting`}>{v.count}</span>
          </button>
        ))}
      </div>

      <Card
        className="anim-fade-up"
        title={currentSection ? formatSectionLabel(currentSection) : view === UNASSIGNED ? 'Unassigned requests' : 'All my sections'}
        icon="user-check"
        actions={
          currentSection && rows.length > 0 ? (
            <Button size="sm" className="btn-touch" icon="check" onClick={() => setApprovingAll(true)}>
              Approve all ({rows.length})
            </Button>
          ) : null
        }
      >
        {currentSection?.autoApproveStudents && (
          <p className="text-sm text-muted request-note">This section approves students automatically.</p>
        )}
        {view === UNASSIGNED && (
          <p className="text-sm text-muted request-note">
            These students chose a section that has no instructor yet. Any instructor can approve them. Their section stays the one they chose.
          </p>
        )}
        {rows.length === 0 ? (
          <EmptyState
            icon="user-check"
            title="No pending requests"
            message={currentSection ? `Nobody is waiting to join ${formatSectionLabel(currentSection, { inline: true })}.` : 'New student sign-ups for your sections will show up here.'}
          />
        ) : (
          <DataTable columns={columns} rows={rows} getRowKey={(student) => student._id} pageSize={10} />
        )}
      </Card>

      <ConfirmDialog
        isOpen={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        onConfirm={confirmReject}
        title="Reject this request?"
        message={
          rejecting
            ? `${rejecting.firstName} ${rejecting.lastName}'s request to join ${formatSectionLabel(rejecting, { inline: true })} will be deleted. They can sign up again with the same email and school ID.`
            : ''
        }
        confirmLabel="Reject"
      />
      <ConfirmDialog
        isOpen={approvingAll}
        onClose={() => setApprovingAll(false)}
        onConfirm={confirmApproveAll}
        isLoading={isApprovingAll}
        variant="primary"
        title={`Approve all requests for ${currentSection ? formatSectionLabel(currentSection, { inline: true }) : 'this section'}?`}
        message={`${rows.length} student${rows.length === 1 ? '' : 's'} will be able to sign in to ${currentSection ? formatSectionLabel(currentSection, { inline: true }) : 'this section'}. Requests for your other sections are not changed.`}
        confirmLabel="Approve all"
      />
    </div>
  );
}
