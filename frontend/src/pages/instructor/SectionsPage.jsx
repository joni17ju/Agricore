import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import EditSectionDialog from '../../components/admin/EditSectionDialog.jsx';
import { ROLES, USER_STATUS } from '../../constants/roles.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import {
  claimSection,
  createSection,
  deleteSection,
  joinInstructions,
  listMySections,
  listSectionsWithDetails,
  listUnassignedSections,
  setAutoApprove,
  setRequirePassword,
  setSectionPassword,
  updateSection,
} from '../../services/sectionService.js';
import { listUsers } from '../../services/userService.js';
import Button, { IconButton } from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { Avatar, EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { ClaimSectionModal, SectionFormModal, SectionPasswordModal } from '../../components/instructor/ManagementModals.jsx';
import { ClosedSectionsBanner, TemporaryPasswordBanner } from '../../components/instructor/SectionPasswordNotice.jsx';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import { schoolYearName } from '../../utils/schoolYear.js';
import BatchBadge from '../../components/common/BatchBadge.jsx';

/** The register page students go to; shown in the join instructions. */
const registerUrl = () => `${window.location.origin}/register`;

/**
 * "My sections": the signed-in instructor's own sections, each with its
 * student count, open or closed, "Change password" and "Copy join
 * instructions". The section password is never shown after it is saved.
 */
/**
 * One on or off setting of a section: a 48px button with a visible On or Off
 * label (never color alone) and one helper line.
 */
export function SettingSwitch({ id, label, help, on, busy, onToggle }) {
  const helpId = `${id}-help`;
  return (
    <div className="my-sections__auto">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={helpId}
        className={`auto-switch ${on ? 'is-on' : ''}`}
        disabled={busy}
        onClick={() => onToggle(!on)}
      >
        <span className="auto-switch__track" aria-hidden="true"><span className="auto-switch__knob" /></span>
        <span className="auto-switch__label">{label}</span>{' '}
        <span className="auto-switch__state">{on ? 'On' : 'Off'}</span>
      </button>
      <p className="auto-switch__help" id={helpId}>{help}</p>
    </div>
  );
}

function MySections({ mine, unassigned, onChangePassword, onClaim, onToggleAuto, onTogglePassword, autoBusy }) {
  const toast = useToast();
  const copy = async (section) => {
    const text = joinInstructions(formatSectionLabel(section), registerUrl());
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Join instructions copied. Paste them in your class group chat.');
    } catch {
      toast.error(`Copy did not work. Copy this text: ${text}`);
    }
  };

  return (
    <Card
      title="My sections"
      icon="lock"
      className="anim-fade-up my-sections"
    >
      <p className="text-sm text-muted my-sections__intro">
        Students join a section by typing its section password on the register page. Share it only with your class.
      </p>
      {mine.length === 0 ? (
        <p className="text-muted">You have no sections yet. Claim a free section below, or ask the administrator to give you one.</p>
      ) : (
        <ul className="my-sections__list">
          {mine.map((s) => (
            <li key={s._id} className="my-sections__row">
              <div className="my-sections__name">
                <strong><BatchBadge section={s} /></strong>
                <small>
                  {s.studentCount} student{s.studentCount === 1 ? '' : 's'}
                  {s.pendingCount > 0 ? ` · ${s.pendingCount} waiting` : ''}
                </small>
                <span className="my-sections__chips">
                  <span className={`auto-chip ${s.requireSectionPassword !== false ? 'is-on' : ''}`}>{s.requireSectionPassword !== false ? 'Password required' : 'No password needed'}</span>
                  <span className={`auto-chip ${s.autoApproveStudents ? 'is-on' : ''}`}>{s.autoApproveStudents ? 'Auto approve on' : 'You approve each student'}</span>
                </span>
              </div>
              <span className={`section-status ${s.isOpen ? 'is-open' : 'is-closed'}`}>
                <span className="section-status__dot" aria-hidden="true" />
                {s.isOpen ? 'Open' : 'Closed: set a password'}
              </span>
              {s.isTemporary && <span className="temporary-label">Temporary</span>}
              <div className="my-sections__actions">
                <Button size="sm" variant={s.isOpen ? 'secondary' : 'primary'} icon="lock" onClick={() => onChangePassword(s)}>
                  {s.isOpen ? 'Change password' : 'Set password'}
                </Button>
                <Button size="sm" variant="soft" icon="copy" disabled={!s.isOpen} onClick={() => copy(s)}>
                  Copy join instructions
                </Button>
              </div>
              <SettingSwitch
                id={`require-${s._id}`}
                label="Require a section password"
                help="When this is off, students join without typing the section password. Your password is kept, so you can turn it on again."
                on={s.requireSectionPassword !== false}
                busy={autoBusy === s._id}
                onToggle={(value) => onTogglePassword(s, value)}
              />
              <SettingSwitch
                id={`auto-${s._id}`}
                label="Approve students automatically"
                help="Students who enter the correct section password join right away. Turn this off to approve each student yourself."
                on={s.autoApproveStudents === true}
                busy={autoBusy === s._id}
                onToggle={(value) => onToggleAuto(s, value)}
              />
            </li>
          ))}
        </ul>
      )}
      {unassigned.length > 0 && (
        <div className="my-sections__unassigned">
          <h3>Sections with no instructor</h3>
          <p className="text-sm text-muted">Claim a section to look after its students. You choose its new section password.</p>
          <ul className="my-sections__list">
            {unassigned.map((s) => (
              <li key={s._id} className="my-sections__row">
                <div className="my-sections__name">
                  <strong><BatchBadge section={s} /></strong>
                  <small>No instructor yet</small>
                </div>
                <div className="my-sections__actions">
                  <Button size="sm" icon="user-check" onClick={() => onClaim(s)} aria-label={`Claim ${formatSectionLabel(s)}`}>Claim</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/** The school year a section belongs to (a quiet chip; the current one in green). */

export default function SectionsPage() {
  useDocumentTitle('Sections');
  const toast = useToast();
  // The administrator sees every section and manages them; an instructor sees only their own.
  const adminView = useAuth().user?.role === ROLES.ADMIN;
  const [params, setParams] = useSearchParams();
  const sections = useAsync(listSectionsWithDetails, []);
  const mine = useAsync(adminView ? () => Promise.resolve([]) : listMySections, []);
  const [autoBusy, setAutoBusy] = useState(null);
  const autoToast = useToast();
  const togglePassword = async (section, value) => {
    setAutoBusy(section._id);
    try {
      await setRequirePassword(section._id, value);
      autoToast.success(value ? `Students need the section password again to join ${formatSectionLabel(section, { inline: true })}.` : `Students can join ${formatSectionLabel(section, { inline: true })} without the section password.`);
      mine.reload();
    } catch (error) {
      autoToast.error(error.message || 'We could not change that. Try again.');
    } finally {
      setAutoBusy(null);
    }
  };
  const toggleAuto = async (section, value) => {
    setAutoBusy(section._id);
    try {
      await setAutoApprove(section._id, value);
      autoToast.success(value ? `Students who enter the section password now join ${formatSectionLabel(section, { inline: true })} right away.` : `You now approve each new student in ${formatSectionLabel(section, { inline: true })}.`);
      mine.reload();
    } catch (error) {
      autoToast.error(error.message || 'We could not change that. Try again.');
    } finally {
      setAutoBusy(null);
    }
  };
  const unassigned = useAsync(adminView ? () => Promise.resolve([]) : listUnassignedSections, []);
  const instructors = useAsync(() => listUsers({ role: ROLES.INSTRUCTOR, status: USER_STATUS.ACTIVE }), []);
  const [modal, setModal] = useState(null); // { type: 'create' | 'edit' | 'delete' | 'password' | 'claim', section? }

  // "Set now" from a reminder (?set=<id>) opens that section's password dialog.
  const wanted = params.get('set');
  const requested = !modal && wanted ? (mine.data ?? []).find((s) => s._id === wanted) ?? null : null;
  const passwordSection = modal?.type === 'password' ? modal.section : requested;
  const closeModal = () => {
    setModal(null);
    if (wanted) setParams({}, { replace: true });
  };

  const run = async (action, message) => {
    await action();
    toast.success(message);
    closeModal();
    sections.reload();
    mine.reload();
    unassigned.reload();
    instructors.reload();
  };

  if (sections.isLoading && !sections.data) return <LoadingState label="Loading sections..." />;
  if (sections.error) return <ErrorState error={sections.error} onRetry={sections.reload} />;

  const closed = (mine.data ?? []).filter((s) => !s.isOpen);
  const temporary = (mine.data ?? []).filter((s) => s.isOpen && s.isTemporary);

  return (
    <div className="page">
      <PageHeader
        title={adminView ? 'All sections' : 'My sections'}
        subtitle={adminView ? 'Every section: create, rename, give a section to an instructor, or remove an empty one.' : 'Your sections and their section passwords.'}
        actions={adminView ? <Button icon="plus" onClick={() => setModal({ type: 'create' })}>Create section</Button> : undefined}
      />

      <TemporaryPasswordBanner sections={temporary} onChange={(section) => setModal({ type: 'password', section })} />
      <ClosedSectionsBanner sections={closed} />

      {adminView ? null : mine.error ? (
        <ErrorState error={mine.error} onRetry={mine.reload} />
      ) : (
        <MySections
          mine={mine.data ?? []}
          unassigned={unassigned.data ?? []}
          onChangePassword={(section) => setModal({ type: 'password', section })}
          onClaim={(section) => setModal({ type: 'claim', section })}
          onToggleAuto={toggleAuto}
          onTogglePassword={togglePassword}
          autoBusy={autoBusy}
        />
      )}

      {adminView && (sections.data.length === 0 ? (
        <EmptyState icon="layers" title="No sections yet" action={<Button icon="plus" onClick={() => setModal({ type: 'create' })}>Create section</Button>} />
      ) : (
        <div className="section-grid">
          {sections.data.map(({ section, instructor, studentCount, activeStudentCount }, index) => {
            const status = section.closedAt ? ['neutral', 'lock', 'Closed'] : section.joinPasswordSetAt ? ['green', 'unlock', 'Open'] : ['amber', 'alert', 'No section password yet'];
            return (
              <article key={section._id} className="section-card anim-fade-up" style={{ '--i': index }}>
                <header className="section-card__header">
                  <span className="section-card__icon"><Icon name="layers" size={22} /></span>
                  <div>
                    <h2>{section.sectionName}</h2>
                    <div className="section-card__chips">
                      {section.schoolYear?.name && <StatusPill tone="blue">{section.schoolYear.name}</StatusPill>}
                      <StatusPill tone={status[0]} icon={status[1]}>{status[2]}</StatusPill>
                    </div>
                    <p className="text-sm text-muted">{studentCount} student{studentCount === 1 ? '' : 's'} · {activeStudentCount} active</p>
                  </div>
                  <div className="cell-actions">
                    <IconButton icon="edit" label={`Edit section ${section.sectionName}`} size="sm" onClick={() => setModal({ type: 'edit', section })} />
                    {studentCount === 0 && <IconButton icon="trash" label={`Delete section ${section.sectionName}`} size="sm" variant="danger" onClick={() => setModal({ type: 'delete', section })} />}
                  </div>
                </header>
                <div className={`section-card__instructor ${instructor ? '' : 'is-empty'}`}>
                  {instructor ? (
                    <>
                      <Avatar firstName={instructor.firstName} lastName={instructor.lastName} size={38} src={instructor.avatarUrl} />
                      <div>
                        <strong>Prof. {instructor.firstName} {instructor.lastName}</strong>
                        <small>{instructor.email}</small>
                      </div>
                    </>
                  ) : (
                    <>
                      <Icon name="user-plus" size={20} />
                      <div>
                        <strong>No instructor yet</strong>
                        <small>Click Edit to choose one.</small>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ))}

      <SectionFormModal
        isOpen={modal?.type === 'create' || modal?.type === 'rename'}
        section={modal?.type === 'rename' ? modal.section : null}
        instructors={instructors.data ?? []}
        batch={(sections.data ?? []).map(({ section }) => section.schoolYear).find((y) => y?.isCurrent)?.name ?? schoolYearName()}
        onClose={() => setModal(null)}
        onSubmit={(form) =>
          modal.type === 'rename'
            ? run(() => updateSection(modal.section._id, form), 'Section renamed.')
            : run(() => createSection(form), 'Section created. It is open: share its section password with your class.')
        }
      />
      <SectionPasswordModal
        section={passwordSection}
        onClose={closeModal}
        onSubmit={(form) => run(() => setSectionPassword(passwordSection._id, form), 'Section password saved. Students can join with it now.')}
      />
      <ClaimSectionModal
        section={modal?.type === 'claim' ? modal.section : null}
        onClose={() => setModal(null)}
        onSubmit={(form) => run(() => claimSection(modal.section._id, { ...form, sectionName: modal.section.sectionName }), `${formatSectionLabel(modal.section)} is yours now. Share its new section password with your class.`)}
      />
      <EditSectionDialog
        section={modal?.type === 'edit' ? modal.section : null}
        instructors={(instructors.data ?? []).filter((u) => u.emailVerified !== false)}
        onClose={() => setModal(null)}
        onSaved={() => { setModal(null); sections.reload(); instructors.reload(); }}
      />
      <ConfirmDialog
        isOpen={modal?.type === 'delete'}
        onClose={() => setModal(null)}
        onConfirm={() => run(() => deleteSection(modal.section._id), 'Section deleted.').catch((err) => { toast.error(err.message); setModal(null); })}
        title="Delete section?"
        message={`${formatSectionLabel(modal?.section, { fallback: 'This section' })} will be removed. A section can only be deleted once every student in it has been moved somewhere else. Otherwise the server refuses and tells you how many are left.`}
        confirmLabel="Delete section"
      />
    </div>
  );
}
