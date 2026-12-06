import { useEffect, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import PasswordFeedback, { PasswordMatch, passwordReady } from '../common/PasswordFeedback.jsx';
import { ROLES } from '../../constants/roles.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { listSectionOptions } from '../../services/sectionService.js';
import { TERMS_VERSION } from '../../pages/legal/legalText.js';

/**
 * The create-account form on its own, with no page chrome around it.
 *
 * Students join a section with its section password (from their instructor),
 * then wait for that section's instructor to approve them, so a successful
 * submit never means a session: `onPendingApproval(sectionName)` is called and
 * the panel shows the "Request sent" view.
 *
 * The section password can be typed in two ways, both checked by the same
 * server call with the same error text:
 *   1. in the "Section password" box that appears under the section;
 *   2. in a dialog, which opens when Create account is pressed with that box
 *      empty, or when the server says the password is not correct.
 * The section password is only ever sent in the register request body: it is
 * not stored, not logged and never put in the address bar.
 *
 * @param {{ onSuccess: () => void, onPendingApproval: (sectionName: string) => void }} props
 */

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  schoolId: '',
  sectionId: '',
  sectionPassword: '',
  password: '',
  confirmPassword: '',
};

const SECTION_PASSWORD_ASK = 'Ask your instructor for this password.';
const NO_OPEN_SECTIONS = 'No sections are open yet. Please ask your instructor.';
const SECTION_PASSWORD_CODES = ['section_password_required', 'section_password_wrong', 'too_many_section_tries'];

export default function RegisterForm({ onSuccess, onPendingApproval }) {
  const { register } = useAuth();
  // Public endpoint: whoever is filling this in has no account yet. Open sections only.
  const sections = useAsync(listSectionOptions, []);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  // A password problem from the server, shown under the password field.
  const [passwordError, setPasswordError] = useState('');
  // A section password problem, shown under the section password box.
  const [sectionPasswordError, setSectionPasswordError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Required, and never pre-ticked: agreeing has to be the student's own act.
  const [agreed, setAgreed] = useState(false);
  // Option 2: the dialog that asks for the section password.
  const [dialog, setDialog] = useState({ open: false, password: '', error: '' });
  const dialogInput = useRef(null);

  const openSections = sections.data ?? [];
  const noneOpen = !sections.isLoading && !sections.error && openSections.length === 0;
  const chosen = openSections.find((s) => s._id === form.sectionId) ?? null;

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({
      ...current,
      [field]: value,
      // A password typed for one section means nothing for another.
      ...(field === 'sectionId' ? { sectionPassword: '' } : {}),
    }));
    if (field === 'password') setPasswordError('');
    if (field === 'sectionPassword' || field === 'sectionId') setSectionPasswordError('');
  };
  // The person, for the "not your name or school ID" rule.
  const person = { firstName: form.firstName, lastName: form.lastName, email: form.email, schoolId: form.schoolId };
  const canSubmit = agreed && !isSubmitting && !noneOpen && passwordReady(form.password, form.confirmPassword, person);

  useEffect(() => {
    if (dialog.open) window.setTimeout(() => dialogInput.current?.focus(), 30);
  }, [dialog.open]);

  /** Sends the form with this section password. Returns true when the request was sent. */
  const send = async (sectionPassword, fromDialog) => {
    setIsSubmitting(true);
    try {
      const result = await register({ ...form, sectionPassword, role: ROLES.STUDENT, acceptedTerms: true, termsVersion: TERMS_VERSION });
      // Forget the passwords as soon as they are no longer needed.
      setForm(EMPTY_FORM);
      setDialog({ open: false, password: '', error: '' });
      if (result.requiresApproval) onPendingApproval?.(chosen?.sectionName ?? '');
      else onSuccess?.();
      return true;
    } catch (err) {
      if (SECTION_PASSWORD_CODES.includes(err.code)) {
        // Wrong or missing: ask again in the dialog (option 2), same text everywhere.
        setSectionPasswordError(err.message);
        setDialog({ open: true, password: '', error: err.message });
        return false;
      }
      if (fromDialog) setDialog({ open: false, password: '', error: '' });
      if (err.code === 'weak_password') setPasswordError((err.problems ?? [err.message]).join(' '));
      else setError(err.message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (!agreed) {
      setError('Please agree to the Terms and Conditions and the Privacy Notice to create an account.');
      return;
    }
    if (!form.sectionId) {
      setError('Select your section.');
      return;
    }
    setError('');
    if (form.sectionPassword === '') {
      setDialog({ open: true, password: '', error: '' });
      return;
    }
    await send(form.sectionPassword, false);
  };

  const joinFromDialog = async (event) => {
    event?.preventDefault();
    if (dialog.password === '') {
      setDialog((d) => ({ ...d, error: 'Enter the section password your instructor gave you.' }));
      return;
    }
    await send(dialog.password, true);
  };

  return (
    <>
    <form className="login-form" method="post" action="#" onSubmit={handleSubmit} noValidate autoComplete="on">
      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </div>
      )}

      <div className="login-row login-field">
        <TextInput label="First name" autoComplete="given-name" value={form.firstName} onChange={update('firstName')} placeholder="Juan" required />
        <TextInput label="Last name" autoComplete="family-name" value={form.lastName} onChange={update('lastName')} placeholder="Dela Cruz" required />
      </div>

      <div className="login-row login-field">
        <TextInput
          label="Email address"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={form.email}
          onChange={update('email')}
          placeholder="you@dorsu.edu.ph"
          required
        />
        <TextInput
          label="School ID number"
          value={form.schoolId}
          onChange={update('schoolId')}
          placeholder="2023-0795"
          hint="Format: YYYY-NNNN"
          inputMode="numeric"
          maxLength={9}
          required
        />
      </div>

      <div className="login-field">
        {/* A failed load would otherwise be an empty dropdown with no explanation. */}
        <SelectInput
          label="Section"
          value={form.sectionId}
          onChange={update('sectionId')}
          placeholder={
            sections.isLoading
              ? 'Loading sections...'
              : sections.error
                ? 'Sections unavailable'
                : noneOpen
                  ? 'No open sections'
                  : 'Select your section'
          }
          options={openSections.map((section) => ({
            value: section._id,
            label: section.instructorName ? `${section.sectionName} (${section.instructorName})` : section.sectionName,
          }))}
          error={sections.error ? 'Could not load sections. Check your connection and refresh.' : undefined}
          disabled={sections.isLoading || Boolean(sections.error) || noneOpen}
          required
        />
        {noneOpen && (
          <p className="register-hint register-hint--warn" role="status">
            <Icon name="alert" size={14} />
            {NO_OPEN_SECTIONS}
          </p>
        )}
      </div>

      {/* Option 1: the box appears as soon as a section is chosen. */}
      {chosen && (
        <div className="login-field">
          <TextInput
            label="Section password"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={form.sectionPassword}
            onChange={update('sectionPassword')}
            hint={SECTION_PASSWORD_ASK}
            error={sectionPasswordError || undefined}
            maxLength={64}
            required
          />
        </div>
      )}

      <div className="login-field">
        <TextInput
          label="Password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update('password')}
          aria-describedby="register-password-help"
          aria-invalid={Boolean(passwordError)}
          required
        />
        <PasswordFeedback id="register-password-help" password={form.password} context={person} serverError={passwordError} />
      </div>
      <div className="login-field">
        <TextInput
          aria-describedby="register-confirm-help"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={update('confirmPassword')}
          required
        />
        <PasswordMatch id="register-confirm-help" password={form.password} confirm={form.confirmPassword} />
      </div>

      <p className="register-hint">
        <Icon name="info" size={14} />
        Your instructor for the section you choose approves your account before you can sign in.
      </p>

      <label className="terms-check">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          required
        />
        <span>
          I have read and agree to the{' '}
          <a href="/terms" target="_blank" rel="noopener noreferrer">Terms and Conditions</a> and the{' '}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Notice</a>.
        </span>
      </label>

      <div className="login-actions login-actions--single">
        <Button type="submit" size="lg" isLoading={isSubmitting && !dialog.open} disabled={!canSubmit}>Create account</Button>
      </div>
    </form>

      {/* Option 2: asked in a dialog when the box was left empty or the password was wrong. */}
      <Modal
        isOpen={dialog.open}
        onClose={() => !isSubmitting && setDialog({ open: false, password: '', error: '' })}
        title={`Enter the password for ${chosen?.sectionName ?? 'your section'}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog({ open: false, password: '', error: '' })} disabled={isSubmitting}>Cancel</Button>
            <Button icon="check" onClick={joinFromDialog} isLoading={isSubmitting}>Join</Button>
          </>
        }
      >
        <div className="stack section-join-dialog" onKeyDown={(event) => { if (event.key === 'Enter') joinFromDialog(event); }}>
          {dialog.error && (
            <div className="form-error" role="alert">
              <Icon name="alert" size={16} /> {dialog.error}
            </div>
          )}
          <TextInput
            ref={dialogInput}
            label="Section password"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={dialog.password}
            onChange={(event) => setDialog((d) => ({ ...d, password: event.target.value, error: '' }))}
            hint={SECTION_PASSWORD_ASK}
            maxLength={64}
            required
          />
        </div>
      </Modal>
    </>
  );
}
