/**
 * Instructor management forms: move students between
 * sections, and create, rename and assign sections.
 *
 * These were the administrator's forms before that role was removed. Roles can
 * no longer be changed from the UI at all — the server refuses it — so the
 * role picker and the change-role modal went with it.
 */
import { useEffect, useState } from 'react';
import Button from '../common/Button.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import { useSectionPasswordGenerator } from '../common/PasswordGenerator.jsx';
import { SECTION_PASSWORD_HINT, SECTION_PASSWORD_MAX } from '../../services/sectionService.js';


function useFormState(isOpen, initial) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  // The API's reason when it sent one (a weak password shows under its field, not as a banner).
  const [errorCode, setErrorCode] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  useEffect(() => {
    if (isOpen) {
      setForm(initial);
      setError('');
      setErrorCode('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const submit = async (action) => {
    setIsSaving(true);
    setError('');
    setErrorCode('');
    try {
      await action();
    } catch (err) {
      setError(err.code === 'weak_password' ? (err.problems ?? [err.message]).join(' ') : err.message);
      setErrorCode(err.code ?? '');
    } finally {
      setIsSaving(false);
    }
  };

  return { form, setForm, error, errorCode, isSaving, submit, update: (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value })) };
}


const ErrorBanner = ({ error }) => (error ? <div className="form-error"><Icon name="alert" size={16} /> {error}</div> : null);

/** Move a student to another section. */
export function EnrollModal({ student, sections, onClose, onSubmit }) {
  const { form, error, isSaving, submit, update } = useFormState(Boolean(student), { sectionId: student?.sectionId ?? '' });
  return (
    <Modal
      isOpen={Boolean(student)}
      onClose={onClose}
      title="Assign section"
      description={student ? `${student.firstName} ${student.lastName}` : ''}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="layers" isLoading={isSaving} onClick={() => submit(() => onSubmit(form.sectionId))}>Assign</Button>
        </>
      }
    >
      <div className="stack">
        <ErrorBanner error={error} />
        <SelectInput label="Section" value={form.sectionId} onChange={update('sectionId')} options={sections.map((s) => ({ value: s._id, label: s.sectionName }))} />
      </div>
    </Modal>
  );
}

/**
 * Create a section (name and the required section password, typed twice) or
 * rename one. The section password is never shown again after it is saved.
 */
export function SectionFormModal({ isOpen, section, instructors = [], onClose, onSubmit }) {
  const isEdit = Boolean(section);
  const { form, error, isSaving, submit, update } = useFormState(isOpen, { sectionName: section?.sectionName ?? '', instructorId: '', joinPassword: '', confirmJoinPassword: '' });
  const mismatch = !isEdit && form.confirmJoinPassword !== '' && form.joinPassword !== form.confirmJoinPassword;
  const generator = useSectionPasswordGenerator({ open: isOpen, sectionName: form.sectionName, password: form.joinPassword, onGenerate: (pw) => fillBoth(update, pw) });
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Rename section' : 'Create section'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="save" isLoading={isSaving} onClick={() => submit(() => onSubmit(form))}>{isEdit ? 'Save' : 'Create section'}</Button>
        </>
      }
    >
      <form className="stack" onSubmit={(event) => { event.preventDefault(); submit(() => onSubmit(form)); }} noValidate>
        <ErrorBanner error={error} />
        <TextInput label="Section name" value={form.sectionName} onChange={update('sectionName')} placeholder="BSA 1-D" maxLength={60} required />
        {!isEdit && (
          <>
            <TextInput
              label="Section password"
              type="password"
              autoComplete="new-password"
              value={form.joinPassword}
              onChange={update('joinPassword')}
              hint={SECTION_PASSWORD_HINT}
              maxLength={SECTION_PASSWORD_MAX}
              revealed={generator.revealed}
              onRevealedChange={generator.setRevealed}
              action={generator.button}
              required
            />
            <TextInput
              label="Type the section password again"
              type="password"
              autoComplete="new-password"
              value={form.confirmJoinPassword}
              onChange={update('confirmJoinPassword')}
              error={mismatch ? 'The two section passwords do not match.' : undefined}
              maxLength={SECTION_PASSWORD_MAX}
              revealed={generator.revealed}
              onRevealedChange={generator.setRevealed}
              required
            />
            {generator.notice}
            {instructors.length > 0 && (
              <SelectInput
                label="Instructor"
                value={form.instructorId}
                onChange={update('instructorId')}
                options={[{ value: '', label: 'Me' }, ...instructors.map((i) => ({ value: i._id, label: `Prof. ${i.firstName} ${i.lastName}` }))]}
              />
            )}
          </>
        )}
        {/* Lets Enter submit; the visible buttons are in the footer. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

/**
 * Set or change a section password. Asks for the instructor's own account
 * password first, then the new section password twice.
 */
export function SectionPasswordModal({ section, onClose, onSubmit }) {
  const isOpen = Boolean(section);
  const { form, error, isSaving, submit, update } = useFormState(isOpen, { currentPassword: '', joinPassword: '', confirmJoinPassword: '' });
  const mismatch = form.confirmJoinPassword !== '' && form.joinPassword !== form.confirmJoinPassword;
  const send = () => submit(() => onSubmit({ ...form, sectionName: section?.sectionName }));
  const generator = useSectionPasswordGenerator({ open: isOpen, sectionName: section?.sectionName, password: form.joinPassword, onGenerate: (pw) => fillBoth(update, pw) });
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={section?.isOpen ? 'Change section password' : 'Set section password'}
      description={section?.sectionName}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="save" isLoading={isSaving} onClick={send}>Save password</Button>
        </>
      }
    >
      <form className="stack" onSubmit={(event) => { event.preventDefault(); send(); }} noValidate>
        <ErrorBanner error={error} />
        <TextInput
          label="Your account password"
          type="password"
          autoComplete="current-password"
          value={form.currentPassword}
          onChange={update('currentPassword')}
          hint="To confirm it is you."
          required
        />
        <TextInput
          label="New section password"
          type="password"
          autoComplete="new-password"
          value={form.joinPassword}
          onChange={update('joinPassword')}
          hint={SECTION_PASSWORD_HINT}
          maxLength={SECTION_PASSWORD_MAX}
          revealed={generator.revealed}
          onRevealedChange={generator.setRevealed}
          action={generator.button}
          required
        />
        <TextInput
          label="Type the new section password again"
          type="password"
          autoComplete="new-password"
          value={form.confirmJoinPassword}
          onChange={update('confirmJoinPassword')}
          error={mismatch ? 'The two section passwords do not match.' : undefined}
          maxLength={SECTION_PASSWORD_MAX}
          revealed={generator.revealed}
          onRevealedChange={generator.setRevealed}
          required
        />
        {generator.notice}
        <p className="text-sm text-muted">Students already in this section, or waiting for approval, stay as they are.</p>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

export function AssignInstructorModal({ section, instructors, onClose, onSubmit }) {
  const { form, error, isSaving, submit, update } = useFormState(Boolean(section), { instructorId: section?.instructorId ?? '' });
  return (
    <Modal
      isOpen={Boolean(section)}
      onClose={onClose}
      title="Assign instructor"
      description={section?.sectionName}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="user-check" isLoading={isSaving} onClick={() => submit(() => onSubmit(form.instructorId || null))}>Save assignment</Button>
        </>
      }
    >
      <div className="stack">
        <ErrorBanner error={error} />
        <SelectInput
          label="Instructor"
          value={form.instructorId}
          onChange={update('instructorId')}
          options={[{ value: '', label: 'No instructor (unassigned)' }, ...instructors.map((i) => ({ value: i._id, label: `Prof. ${i.firstName} ${i.lastName}` }))]}
        />
        <p className="text-sm text-muted">Only active instructors are listed. Pending instructors must be approved first.</p>
      </div>
    </Modal>
  );
}

/** Fills a section password and its confirm field with the same value (Generate). */
function fillBoth(update, password) {
  update('joinPassword')({ target: { value: password } });
  update('confirmJoinPassword')({ target: { value: password } });
}

/**
 * Claim a section that has no instructor (for example BSA 1-A made by the
 * school). The instructor sets its new section password in the same step; the
 * temporary password stops working at once.
 */
export function ClaimSectionModal({ section, onClose, onSubmit }) {
  const isOpen = Boolean(section);
  const { form, error, isSaving, submit, update } = useFormState(isOpen, { joinPassword: '', confirmJoinPassword: '' });
  const mismatch = form.confirmJoinPassword !== '' && form.joinPassword !== form.confirmJoinPassword;
  const send = () => submit(() => onSubmit(form));
  const generator = useSectionPasswordGenerator({ open: isOpen, sectionName: section?.sectionName, password: form.joinPassword, onGenerate: (pw) => fillBoth(update, pw) });
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Claim this section"
      description={section?.sectionName}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="user-check" isLoading={isSaving} onClick={send}>Claim section</Button>
        </>
      }
    >
      <form className="stack" onSubmit={(event) => { event.preventDefault(); send(); }} noValidate>
        <ErrorBanner error={error} />
        <p className="text-sm text-muted">This section has no instructor. Claim it to look after its students. Choose a new section password: the old one stops working.</p>
        <TextInput
          label="New section password"
          type="password"
          autoComplete="new-password"
          value={form.joinPassword}
          onChange={update('joinPassword')}
          hint={SECTION_PASSWORD_HINT}
          maxLength={SECTION_PASSWORD_MAX}
          revealed={generator.revealed}
          onRevealedChange={generator.setRevealed}
          action={generator.button}
          required
        />
        <TextInput
          label="Type the new section password again"
          type="password"
          autoComplete="new-password"
          value={form.confirmJoinPassword}
          onChange={update('confirmJoinPassword')}
          error={mismatch ? 'The two section passwords do not match.' : undefined}
          maxLength={SECTION_PASSWORD_MAX}
          revealed={generator.revealed}
          onRevealedChange={generator.setRevealed}
          required
        />
        {generator.notice}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
