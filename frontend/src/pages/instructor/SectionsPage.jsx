import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../../context/ToastContext.jsx';
import { ROLES, USER_STATUS } from '../../constants/roles.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import {
  assignInstructor,
  claimSection,
  createSection,
  deleteSection,
  joinInstructions,
  listMySections,
  listSectionsWithDetails,
  listUnassignedSections,
  setSectionPassword,
  updateSection,
} from '../../services/sectionService.js';
import { listUsers } from '../../services/userService.js';
import Button, { IconButton } from '../../components/common/Button.jsx';
import Card from '../../components/common/Card.jsx';
import { Avatar, EmptyState, ErrorState, LoadingState, PageHeader, StatusPill } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { AssignInstructorModal, ClaimSectionModal, SectionFormModal, SectionPasswordModal } from '../../components/instructor/ManagementModals.jsx';
import { ClosedSectionsBanner, TemporaryPasswordBanner } from '../../components/instructor/SectionPasswordNotice.jsx';

/** The register page students go to; shown in the join instructions. */
const registerUrl = () => `${window.location.origin}/register`;

/**
 * "My sections": the signed-in instructor's own sections, each with its
 * student count, open or closed, "Change password" and "Copy join
 * instructions". The section password is never shown after it is saved.
 */
function MySections({ mine, unassigned, onCreate, onChangePassword, onClaim }) {
  const toast = useToast();
  const copy = async (section) => {
    const text = joinInstructions(section.sectionName, registerUrl());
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
      actions={<Button size="sm" className="btn-touch" icon="plus" onClick={onCreate}>Create section</Button>}
    >
      <p className="text-sm text-muted my-sections__intro">
        Students join a section by typing its section password on the register page. Share it only with your class.
      </p>
      {mine.length === 0 ? (
        <p className="text-muted">You have no sections yet. Create your first one.</p>
      ) : (
        <ul className="my-sections__list">
          {mine.map((s) => (
            <li key={s._id} className="my-sections__row">
              <div className="my-sections__name">
                <strong>{s.sectionName}</strong>
                <small>
                  {s.studentCount} student{s.studentCount === 1 ? '' : 's'}
                  {s.pendingCount > 0 ? ` · ${s.pendingCount} waiting` : ''}
                </small>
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
                  <strong>{s.sectionName}</strong>
                  <small>No instructor yet</small>
                </div>
                <div className="my-sections__actions">
                  <Button size="sm" icon="user-check" onClick={() => onClaim(s)} aria-label={`Claim ${s.sectionName}`}>Claim</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export default function SectionsPage() {
  useDocumentTitle('Sections');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const sections = useAsync(listSectionsWithDetails, []);
  const mine = useAsync(listMySections, []);
  const unassigned = useAsync(listUnassignedSections, []);
  const instructors = useAsync(() => listUsers({ role: ROLES.INSTRUCTOR, status: USER_STATUS.ACTIVE }), []);
  const [modal, setModal] = useState(null); // { type: 'create' | 'rename' | 'assign' | 'delete' | 'password' | 'claim', section? }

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
        title="Sections"
        subtitle="Your sections and their section passwords, then every section. A section can only be deleted once no students are enrolled in it."
      />

      <TemporaryPasswordBanner sections={temporary} onChange={(section) => setModal({ type: 'password', section })} />
      <ClosedSectionsBanner sections={closed} />

      {mine.error ? (
        <ErrorState error={mine.error} onRetry={mine.reload} />
      ) : (
        <MySections
          mine={mine.data ?? []}
          unassigned={unassigned.data ?? []}
          onCreate={() => setModal({ type: 'create' })}
          onChangePassword={(section) => setModal({ type: 'password', section })}
          onClaim={(section) => setModal({ type: 'claim', section })}
        />
      )}

      <h2 className="sections-all-title">All sections</h2>
      {sections.data.length === 0 ? (
        <EmptyState icon="layers" title="No sections yet" action={<Button icon="plus" onClick={() => setModal({ type: 'create' })}>Create section</Button>} />
      ) : (
        <div className="section-grid">
          {sections.data.map(({ section, instructor, studentCount, activeStudentCount }, index) => (
            <article key={section._id} className="section-card anim-fade-up" style={{ '--i': index }}>
              <header className="section-card__header">
                <span className="section-card__icon"><Icon name="layers" size={22} /></span>
                <div>
                  <h2>{section.sectionName}</h2>
                  <p className="text-sm text-muted">{studentCount} students · {activeStudentCount} active · {section.joinPasswordSetAt ? 'Open' : 'Closed'}</p>
                </div>
                <div className="cell-actions">
                  <IconButton icon="edit" label="Rename section" size="sm" onClick={() => setModal({ type: 'rename', section })} />
                  <IconButton icon="trash" label="Delete section" size="sm" variant="danger" onClick={() => setModal({ type: 'delete', section })} />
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
                    <Icon name="alert" size={20} />
                    <div>
                      <strong>No instructor assigned</strong>
                      <small>Students in this section have no monitoring instructor</small>
                    </div>
                  </>
                )}
              </div>
              <footer className="section-card__footer">
                {instructor ? <StatusPill tone="green" icon="user-check">Assigned</StatusPill> : <StatusPill tone="amber" icon="alert">Unassigned</StatusPill>}
                <Button size="sm" variant="soft" icon="user-check" onClick={() => setModal({ type: 'assign', section })}>
                  {instructor ? 'Change instructor' : 'Assign instructor'}
                </Button>
              </footer>
            </article>
          ))}
        </div>
      )}

      <SectionFormModal
        isOpen={modal?.type === 'create' || modal?.type === 'rename'}
        section={modal?.type === 'rename' ? modal.section : null}
        instructors={instructors.data ?? []}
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
        onSubmit={(form) => run(() => claimSection(modal.section._id, { ...form, sectionName: modal.section.sectionName }), `${modal.section.sectionName} is yours now. Share its new section password with your class.`)}
      />
      <AssignInstructorModal
        section={modal?.type === 'assign' ? modal.section : null}
        instructors={instructors.data ?? []}
        onClose={() => setModal(null)}
        onSubmit={(instructorId) => run(() => assignInstructor(modal.section._id, instructorId), instructorId ? 'Instructor assigned.' : 'Instructor unassigned.')}
      />
      <ConfirmDialog
        isOpen={modal?.type === 'delete'}
        onClose={() => setModal(null)}
        onConfirm={() => run(() => deleteSection(modal.section._id), 'Section deleted.').catch((err) => { toast.error(err.message); setModal(null); })}
        title="Delete section?"
        message={`${modal?.section?.sectionName} will be removed. A section can only be deleted once every student in it has been moved somewhere else. Otherwise the server refuses and tells you how many are left.`}
        confirmLabel="Delete section"
      />
    </div>
  );
}
