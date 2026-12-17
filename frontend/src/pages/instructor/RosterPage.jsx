import { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { USER_STATUS, USER_STATUS_LABELS } from '../../constants/roles.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getStudentPerformance } from '../../services/analyticsService.js';
import {
  deleteUser,
  listRoster,
  removeRosterStudent,
  setUserStatus,
} from '../../services/userService.js';
import Button, { IconButton } from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import { Avatar, ErrorState, LoadingState, PageHeader, Skeleton, StatusPill } from '../../components/common/Display.jsx';
import { SearchInput, SelectInput } from '../../components/common/Form.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { ProgressBar } from '../../components/common/Progress.jsx';
import { SchoolYearFilter, SectionFilter } from '../../components/instructor/InstructorWidgets.jsx';
import { useSchoolYears } from '../../hooks/useSchoolYears.js';
import { ClosedSectionsBanner } from '../../components/instructor/SectionPasswordNotice.jsx';
import { useClosedSections } from '../../hooks/useClosedSections.js';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import BatchBadge from '../../components/common/BatchBadge.jsx';
import StudentDetailDrawer, { useStudentDrawer } from '../../components/instructor/studentDetail/StudentDetailDrawer.jsx';

const STATUS_TONES = { active: 'green', inactive: 'neutral', pending: 'amber' };

export default function RosterPage() {
  useDocumentTitle('Roster and Enrollment');
  const { user } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const drawer = useStudentDrawer();
  const [sectionId, setSectionId] = useState('');
  const [status, setStatus] = useState('');
  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const { closed } = useClosedSections();
  const { years, currentId, yearOf } = useSchoolYears();
  // null until chosen: the current school year.
  const [yearChoice, setYearChoice] = useState(null);
  const yearId = yearChoice ?? currentId ?? '';

  const roster = useAsync(() => listRoster(user._id, { sectionId: sectionId || undefined }), [user._id, sectionId]);
  const performance = useAsync(() => getStudentPerformance(user._id, {}), [user._id]);

  const progressById = useMemo(
    () => new Map((performance.data?.rows ?? []).map((row) => [row.student._id, row.metrics.progressPercent])),
    [performance.data],
  );
  const allSections = useMemo(() => performance.data?.sections ?? [], [performance.data]);
  // The sections of the chosen school year ('' is every school year).
  const sections = useMemo(
    () => allSections.filter((section) => !yearId || String(yearOf(section)?._id ?? '') === String(yearId)),
    [allSections, yearId, yearOf],
  );
  const sectionOf = (id) => allSections.find((s) => s._id === id) ?? null;
  const sectionName = (id) => formatSectionLabel(sectionOf(id));

  /*
   * The roster list and the per-student analytics load independently, and the
   * analytics call is much the slower of the two. Until it lands, the Section
   * and Progress columns have nothing real to show — rendering their empty
   * values ("—" and 0%) made a loading table look like a broken one. Falls
   * back to those values if the call fails, so an actual failure still reads
   * as missing data rather than as a placeholder that never resolves.
   */
  const analyticsPending = performance.isLoading && !performance.data;

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (roster.data ?? []).filter(
      (student) =>
        (!status || student.status === status) &&
        // Students of the chosen school year (by their section). Wait for the sections before filtering.
        (!yearId || !performance.data || sections.some((section) => section._id === student.sectionId)) &&
        (!term || `${student.firstName} ${student.lastName} ${student.email} ${student.schoolId ?? ''}`.toLowerCase().includes(term)),
    );
  }, [roster.data, search, status, yearId, performance.data, sections]);

  const refresh = () => {
    roster.reload();
    performance.reload();
  };

  const confirmRemove = async () => {
    try {
      await removeRosterStudent(user._id, removing._id);
      toast.success(`${removing.firstName} ${removing.lastName} was removed from the active roster.`);
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
    setRemoving(null);
  };

  /** Deactivate and reactivate are the same call with a different status. */
  const changeStatus = async (student, next) => {
    try {
      await setUserStatus(student._id, next);
      toast.success(
        next === USER_STATUS.ACTIVE
          ? `${student.firstName} ${student.lastName} is active again.`
          : `${student.firstName} ${student.lastName} was deactivated.`,
      );
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const confirmDelete = async () => {
    try {
      await deleteUser(deleting._id);
      toast.success(`${deleting.firstName} ${deleting.lastName} was deleted.`);
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
    setDeleting(null);
  };

  const bulkDeactivate = async () => {
    try {
      await Promise.all([...selectedKeys].map((id) => removeRosterStudent(user._id, id)));
      toast.success(`${selectedKeys.size} student(s) deactivated.`);
      setSelectedKeys(new Set());
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
    setBulkOpen(false);
  };

  if (roster.isLoading && !roster.data) return <LoadingState label="Loading roster…" />;
  if (roster.error) return <ErrorState error={roster.error} onRetry={roster.reload} />;

  const columns = [
    {
      key: 'name',
      header: 'Name',
      primary: true,
      render: (student) => (
        <button type="button" className="cell-user cell-userbtn roster-user" onClick={() => drawer.open(student._id)} aria-label={`Open details for ${student.firstName} ${student.lastName}`}>
          <Avatar firstName={student.firstName} lastName={student.lastName} size={34} src={student.avatarUrl} />
          <span>
            <strong>{student.firstName} {student.lastName}</strong>
          </span>
        </button>
      ),
    },
    { key: 'schoolId', header: 'School ID', render: (s) => s.schoolId ?? 'Not set' },
    {
      key: 'section',
      header: 'Section',
      render: (s) => (analyticsPending ? <Skeleton width="4.5rem" label="Loading section" /> : (
        <span className="cell-section">
          <BatchBadge section={sectionOf(s.sectionId)} batch={yearOf(sectionOf(s.sectionId))?.name} />
        </span>
      )),
    },
    { key: 'email', header: 'Email Address', hideOnMobile: true },
    {
      key: 'progress',
      header: 'Progress',
      render: (s) =>
        analyticsPending ? (
          <Skeleton width="100%" label="Loading progress" />
        ) : (
          <div className="cell-progress">
            <ProgressBar value={progressById.get(s._id) ?? 0} size="sm" tone="dark" label={`${progressById.get(s._id) ?? 0}%`} />
          </div>
        ),
    },
    { key: 'status', header: 'Status', render: (s) => <><StatusPill tone={STATUS_TONES[s.status]}>{USER_STATUS_LABELS[s.status]}</StatusPill>{s.autoApprovedAt && <span className="auto-approved-label">Auto approved</span>}</> },
    {
      key: 'actions',
      header: 'Actions',
      render: (s) => (
        <div className="cell-actions roster-actions">
          {s.status === USER_STATUS.INACTIVE ? (
            <IconButton
              icon="refresh"
              label={`Reactivate ${s.firstName}`}
              size="sm"
              onClick={() => changeStatus(s, USER_STATUS.ACTIVE)}
            />
          ) : (
            <IconButton
              icon="ban"
              label={`Deactivate ${s.firstName}`}
              size="sm"
              onClick={() => setRemoving(s)}
            />
          )}
          {/* Deactivating keeps their work; deleting does not, so it is separate. */}
          <IconButton icon="trash" label={`Delete ${s.firstName}`} size="sm" variant="danger" onClick={() => setDeleting(s)} />
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Manage Roster and Enrollment"
        subtitle="Students enrolled in your assigned sections. New students join with your section password and wait under Account Requests."
      />
      <ClosedSectionsBanner sections={closed} />
      <Card
        title="Active Student Roster"
        icon="users"
        actions={
          selectedKeys.size > 0 && (
            <Button size="sm" variant="danger" icon="user-check" onClick={() => setBulkOpen(true)}>
              Deactivate {selectedKeys.size} selected
            </Button>
          )
        }
      >
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Search students…" />
          <SchoolYearFilter years={years} value={yearId} onChange={(value) => { setYearChoice(value); setSectionId(''); }} />
          <SectionFilter sections={sections} value={sectionId} onChange={setSectionId} />
          <div className="inline-select">
            <SelectInput
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[{ value: '', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(s) => s._id}
          pageSize={10}
          onRowClick={(s) => drawer.open(s._id)}
          selectable
          selectedKeys={selectedKeys}
          onSelectionChange={setSelectedKeys}
          emptyMessage="No students match your filters."
        />
      </Card>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Delete this student?"
        message={`${deleting?.firstName} ${deleting?.lastName}'s account, attempts and progress will be permanently removed. Deactivate instead if you only want to remove their access.`}
        confirmLabel="Delete permanently"
      />
      <ConfirmDialog
        isOpen={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={confirmRemove}
        title="Deactivate this student?"
        message={`${removing?.firstName} ${removing?.lastName} will be marked inactive. Their progress is kept and they can be reactivated later.`}
        confirmLabel="Deactivate"
      />
      <ConfirmDialog
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onConfirm={bulkDeactivate}
        title="Deactivate selected students?"
        message={`${selectedKeys.size} student(s) will be marked inactive.`}
        confirmLabel="Deactivate"
      />
      <StudentDetailDrawer studentId={drawer.studentId} context={{ list: 'roster', ...(sectionId ? { section: sectionId } : {}) }} onClose={drawer.close} onNavigate={drawer.open} />
    </div>
  );
}
