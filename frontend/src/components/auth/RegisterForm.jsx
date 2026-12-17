import { useEffect, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import PasswordFeedback, { PasswordMatch } from '../common/PasswordFeedback.jsx';
import { ROLES } from '../../constants/roles.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { listSectionOptions, SECTION_PASSWORD_HINT, SECTION_PASSWORD_MAX } from '../../services/sectionService.js';
import { useSectionPasswordGenerator } from '../common/PasswordGenerator.jsx';
import { TERMS_VERSION } from '../../pages/legal/legalText.js';
import { ACCOUNT_TYPES, EMPTY_FORM, MESSAGES, registerProblems, switchAccountType } from '../../utils/registerForm.js';
import { formatSectionLabel, sectionBatch } from '../../utils/sectionLabel.js';
import { schoolYearName } from '../../utils/schoolYear.js';

/**
 * The create-account form on its own, with no page chrome around it.
 *
 * It grows step by step. At first it asks only for the name, the email and the
 * account type. Choosing a type shows that type's fields, in order:
 *
 *   Student:    school ID, section, section password (once a section is
 *               chosen), password, confirm password, terms.
 *   Instructor: "Your first section" (name, section password, confirm), then
 *               password, confirm password, terms.
 *
 * Changing the type keeps the name, email and passwords, and clears every
 * field that belongs to one type only (school ID, section, section names and
 * every section password).
 *
 * Nobody gets a session here. A student waits for the instructor of the
 * section they joined (`onPendingApproval(sectionName, { role })` shows the
 * "Request sent" view). An instructor gets a 6-digit code by email
 * (`onVerificationRequired({ email, maskedEmail, cooldownSeconds })` shows
 * the "Check your email" view); typing it opens their first section.
 *
 * A student types the section password in the box under the section, or in a
 * dialog that opens when Create account is pressed with that box empty, or
 * when the server says the password is not correct. Section passwords are only
 * ever sent in the register request body: never stored, logged or put in the
 * address bar.
 *
 * onAccountReady(sectionName, email) shows "Your account is ready" when the
 * section approves students automatically.
 * @param {{ onSuccess: () => void, onAccountReady?: (sectionName: string, email: string) => void, onPendingApproval: (sectionName: string, details: { role: string }) => void, onVerificationRequired: (info: object) => void }} props
 */

const SECTION_PASSWORD_ASK = 'Ask your instructor for this password.';
const NO_OPEN_SECTIONS = 'No sections are open yet. Please ask your instructor.';
/** A section with no section password yet is listed, but cannot be chosen. */
const isOpenSection = (section) => section.isOpen !== false;
const sectionLabel = (section) => {
  // "BSA 1-A | A.Y. 2026-2027": the batch shows in the list itself.
  const label = formatSectionLabel(section);
  const name = section.instructorName ? `${label} (${section.instructorName})` : label;
  return isOpenSection(section) ? name : `${label} (not open yet)`;
};
const SECTION_PASSWORD_CODES = ['section_password_required', 'section_password_wrong', 'too_many_section_tries'];
const TYPE_AREA_ID = 'register-type-fields';
const TYPE_NEEDED_ID = 'register-type-needed';
const TERMS_ERROR_ID = 'register-terms-error';
const SHOWN = { [ROLES.STUDENT]: 'Student fields shown', [ROLES.INSTRUCTOR]: 'Instructor fields shown' };

/** A server answer that belongs under one field, or null for the banner. */
function fieldForServerError(err, isStudent) {
  if (err.code === 'account_type_required' || err.code === 'bad_account_type') return 'accountType';
  if (err.code === 'bad_section_password') return 'newSectionPassword';
  if (err.code === 'section_password_mismatch') return 'confirmSectionPassword';
  const text = String(err.message ?? '');
  if (/email address is already/i.test(text)) return 'email';
  if (/school ID number/i.test(text) && isStudent) return 'schoolId';
  if (/section with this name/i.test(text) && !isStudent) return 'sectionName';
  return null;
}

/** Appears with a short height and fade (none under reduced motion); takes no space before. */
function Reveal({ children }) {
  return (
    <div className="reveal">
      <div className="reveal__inner">{children}</div>
    </div>
  );
}

export default function RegisterForm({ onSuccess, onPendingApproval, onAccountReady, onVerificationRequired }) {
  const { register } = useAuth();
  // Public endpoint: whoever is filling this in has no account yet. Open sections only.
  const sections = useAsync(listSectionOptions, []);
  const formRef = useRef(null);
  const [form, setForm] = useState(EMPTY_FORM);
  // One message per field, shown under it (the first problem only).
  const [errors, setErrors] = useState({});
  // Anything that belongs to no field, shown at the top.
  const [error, setError] = useState('');
  // A password problem (from the rules or the server), shown in the password's feedback line.
  const [passwordError, setPasswordError] = useState('');
  // A student's section password problem, shown under the section password box.
  const [sectionPasswordError, setSectionPasswordError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Required, and never pre-ticked: agreeing has to be the person's own act.
  const [agreed, setAgreed] = useState(false);
  // The polite live message when a type's fields appear.
  const [announcement, setAnnouncement] = useState('');
  // Option 2 for students: the dialog that asks for the section password.
  const [dialog, setDialog] = useState({ open: false, password: '', error: '' });
  const dialogInput = useRef(null);
  // The field to focus once the render that shows its error is done.
  const [focusTarget, setFocusTarget] = useState(null);

  const type = form.accountType;
  const isStudent = type === ROLES.STUDENT;
  const isInstructor = type === ROLES.INSTRUCTOR;
  // Every section is listed; only open ones (with a section password) can be chosen.
  const allSections = sections.data ?? [];
  const noneOpen = !sections.isLoading && !sections.error && allSections.length === 0;
  const chosen = isStudent ? allSections.find((s) => s._id === form.sectionId && isOpenSection(s)) ?? null : null;
  // The instructor may turn the section password off for a while: then no box and nothing to type.
  const needsPassword = chosen?.requiresPassword !== false;
  // Sections with no instructor: a new instructor may name one as their first section to claim it.
  const claimable = allSections.filter((s) => s.claimable);
  // The batch new sections and students join: the current school year (the list holds only its sections).
  const currentBatch = allSections.map((s) => sectionBatch(s)).find(Boolean) ?? schoolYearName();
  const claiming = isInstructor ? claimable.find((s) => s.sectionName.trim().toLowerCase() === form.sectionName.trim().toLowerCase()) ?? null : null;
  const generator = useSectionPasswordGenerator({
    sectionName: form.sectionName,
    password: form.newSectionPassword,
    onGenerate: (password) => setForm((current) => ({ ...current, newSectionPassword: password, confirmSectionPassword: password })),
  });
  const canSubmit = Boolean(type) && !isSubmitting && !(isStudent && noneOpen);

  // The person, for the "not your name or school ID" password rule.
  const person = { firstName: form.firstName, lastName: form.lastName, email: form.email, schoolId: isStudent ? form.schoolId : '' };

  useEffect(() => {
    if (dialog.open) window.setTimeout(() => dialogInput.current?.focus(), 30);
  }, [dialog.open]);

  // Focus the field with the error and bring it into view (after it has rendered).
  useEffect(() => {
    if (!focusTarget) return;
    const el = formRef.current?.querySelector(`[data-field="${focusTarget.field}"]`);
    if (el) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.focus({ preventScroll: true });
      el.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    }
  }, [focusTarget]);

  const showProblem = (field, message) => {
    if (field === 'password') setPasswordError(message);
    else setErrors({ [field]: message });
    setFocusTarget({ field, at: Date.now() });
  };

  const clearFieldError = (field) => {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (field === 'password') setPasswordError('');
    if (field === 'sectionPassword' || field === 'sectionId') setSectionPasswordError('');
  };

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({
      ...current,
      [field]: value,
      // A password typed for one section means nothing for another.
      ...(field === 'sectionId' ? { sectionPassword: '' } : {}),
    }));
    clearFieldError(field);
    setError('');
  };

  const chooseType = (event) => {
    const next = event.target.value;
    setForm((current) => switchAccountType(current, next));
    setErrors({});
    setSectionPasswordError('');
    setError('');
    setAnnouncement(SHOWN[next] ?? '');
  };

  /** Enter in a text box before an account type is chosen: explain instead of sending. */
  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || type) return;
    const tag = event.target.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT') return;
    event.preventDefault();
    showProblem('accountType', MESSAGES.accountType);
  };

  /** Sends the form. `sectionPassword` is the student's (box or dialog). */
  const send = async (sectionPassword, fromDialog) => {
    setIsSubmitting(true);
    const role = type;
    const sectionName = isStudent ? (chosen ? formatSectionLabel(chosen) : '') : form.sectionName.trim();
    try {
      const result = await register({
        ...form,
        role,
        sectionPassword: isStudent && needsPassword ? sectionPassword : undefined,
        acceptedTerms: true,
        termsVersion: TERMS_VERSION,
      });
      // Forget the passwords as soon as they are no longer needed.
      setForm(EMPTY_FORM);
      setDialog({ open: false, password: '', error: '' });
      if (result.verificationRequired) {
        onVerificationRequired?.({ email: result.email, maskedEmail: result.maskedEmail, cooldownSeconds: result.cooldownSeconds });
      } else if (result.accountReady) onAccountReady?.(sectionName, result.email || result.user?.email || '');
      else if (result.requiresApproval) onPendingApproval?.(sectionName, { role });
      else onSuccess?.();
      return true;
    } catch (err) {
      if (isStudent && SECTION_PASSWORD_CODES.includes(err.code)) {
        // Wrong or missing: ask again in the dialog (option 2), same text everywhere.
        setSectionPasswordError(err.message);
        setDialog({ open: true, password: '', error: err.message });
        return false;
      }
      if (fromDialog) setDialog({ open: false, password: '', error: '' });
      if (err.code === 'weak_password') {
        showProblem('password', (err.problems ?? [err.message]).join(' '));
        return false;
      }
      const field = fieldForServerError(err, isStudent);
      if (field) showProblem(field, err.message);
      else setError(err.message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError('');
    const [first] = registerProblems(form, { agreed });
    if (first) {
      // The confirm box already says "Passwords don't match." once something is typed in it.
      showProblem(first.field, first.field === 'confirmPassword' && form.confirmPassword ? '' : first.message);
      return;
    }
    setErrors({});
    if (isStudent && needsPassword && form.sectionPassword === '') {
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

  const passwordFields = (
    <>
      <div className="login-field">
        <TextInput
          label="Password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={update('password')}
          aria-describedby="register-password-help"
          aria-invalid={Boolean(passwordError)}
          data-field="password"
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
          error={errors.confirmPassword || undefined}
          data-field="confirmPassword"
          required
        />
        <PasswordMatch id="register-confirm-help" password={form.password} confirm={form.confirmPassword} />
      </div>
    </>
  );

  const termsField = (
    <div className="register-terms">
      <label className={`terms-check ${errors.terms ? 'has-error' : ''}`}>
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => {
            setAgreed(event.target.checked);
            clearFieldError('terms');
          }}
          aria-invalid={Boolean(errors.terms)}
          aria-describedby={errors.terms ? TERMS_ERROR_ID : undefined}
          data-field="terms"
          required
        />
        <span>
          I have read and agree to the{' '}
          <a href="/terms" target="_blank" rel="noopener noreferrer">Terms and Conditions</a> and the{' '}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Notice</a>.
        </span>
      </label>
      {errors.terms && <p className="field__error register-terms__error" id={TERMS_ERROR_ID}>{errors.terms}</p>}
    </div>
  );

  return (
    <>
    <form ref={formRef} className="login-form" method="post" action="#" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate autoComplete="on">
      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </div>
      )}

      <div className="login-row login-field">
        <TextInput label="First name" autoComplete="given-name" value={form.firstName} onChange={update('firstName')} placeholder="Juan" error={errors.firstName} data-field="firstName" required />
        <TextInput label="Last name" autoComplete="family-name" value={form.lastName} onChange={update('lastName')} placeholder="Dela Cruz" error={errors.lastName} data-field="lastName" required />
      </div>

      <div className="login-field">
        <TextInput
          label="Email address"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={form.email}
          onChange={update('email')}
          placeholder="you@dorsu.edu.ph"
          error={errors.email}
          data-field="email"
          required
        />
      </div>

      <div className="login-field">
        <SelectInput
          label="Account type"
          value={type}
          onChange={chooseType}
          placeholder="Select account type"
          options={ACCOUNT_TYPES}
          className={type ? '' : 'is-placeholder'}
          error={errors.accountType}
          aria-controls={TYPE_AREA_ID}
          aria-expanded={Boolean(type)}
          data-field="accountType"
          required
        />
      </div>

      {/* Only the chosen type's fields; nothing here (and no gap) before a type is chosen. */}
      <div id={TYPE_AREA_ID} className="register-type-fields" hidden={!type} role="group" aria-label={isInstructor ? 'Instructor details' : 'Student details'}>
        {isStudent && (
          <Reveal key="student">
            <div className="register-type-fields__list">
              <div className="login-field">
                <TextInput
                  label="School ID number"
                  value={form.schoolId}
                  onChange={update('schoolId')}
                  placeholder="2023-0795"
                  hint="Format: YYYY-NNNN"
                  error={errors.schoolId}
                  inputMode="numeric"
                  maxLength={9}
                  data-field="schoolId"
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
                  className={form.sectionId ? '' : 'is-placeholder'}
                  options={allSections.map((section) => ({
                    value: section._id,
                    label: sectionLabel(section),
                    disabled: !isOpenSection(section),
                  }))}
                  error={sections.error ? 'Could not load sections. Check your connection and refresh.' : errors.sectionId}
                  disabled={sections.isLoading || Boolean(sections.error) || noneOpen}
                  data-field="sectionId"
                  required
                />
                {noneOpen && (
                  <p className="register-hint register-hint--warn" role="status">
                    <Icon name="alert" size={14} />
                    {NO_OPEN_SECTIONS}
                  </p>
                )}
                {chosen && sectionBatch(chosen) && (
                  <p className="register-batch" role="status">Batch: {sectionBatch(chosen)}</p>
                )}
              </div>

              {/* Option 1: the box appears as soon as a section is chosen. */}
              {chosen && needsPassword && (
                <Reveal key={`section-password-${chosen._id}`}>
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
                      maxLength={SECTION_PASSWORD_MAX}
                      data-field="sectionPassword"
                      required
                    />
                  </div>
                </Reveal>
              )}

              {passwordFields}

              <p className="register-hint">
                <Icon name="info" size={14} />
                Your instructor for the section you choose approves your account before you can sign in.
              </p>

              {termsField}
            </div>
          </Reveal>
        )}

        {isInstructor && (
          <Reveal key="instructor">
            <div className="register-type-fields__list">
              <fieldset className="register-group">
                <legend className="register-group__title">Your first section</legend>
                <div className="login-field">
                  <TextInput
                    label="Section name"
                    value={form.sectionName}
                    onChange={update('sectionName')}
                    placeholder="BSA 1-D"
                    error={errors.sectionName}
                    maxLength={60}
                    data-field="sectionName"
                    list={claimable.length ? 'register-claimable-sections' : undefined}
                    autoComplete="off"
                    required
                  />
                  {claimable.length > 0 && (
                    <datalist id="register-claimable-sections">
                      {claimable.map((s) => <option key={s._id} value={s.sectionName} />)}
                    </datalist>
                  )}
                  {claiming && (
                    <p className="register-hint" role="status">
                      <Icon name="info" size={14} />
                      {formatSectionLabel(claiming)} has no instructor yet. Once you confirm your email, it becomes yours with the section password you choose here.
                    </p>
                  )}
                  <p className="register-batch">Batch: {currentBatch}</p>
                </div>
                <div className="login-field">
                  <TextInput
                    label="Section password"
                    type="password"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={form.newSectionPassword}
                    onChange={update('newSectionPassword')}
                    hint={SECTION_PASSWORD_HINT}
                    error={errors.newSectionPassword}
                    maxLength={SECTION_PASSWORD_MAX}
                    data-field="newSectionPassword"
                    revealed={generator.revealed}
                    onRevealedChange={generator.setRevealed}
                    action={generator.button}
                    required
                  />
                </div>
                <div className="login-field">
                  <TextInput
                    label="Confirm section password"
                    type="password"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={form.confirmSectionPassword}
                    onChange={update('confirmSectionPassword')}
                    error={errors.confirmSectionPassword}
                    maxLength={SECTION_PASSWORD_MAX}
                    data-field="confirmSectionPassword"
                    revealed={generator.revealed}
                    onRevealedChange={generator.setRevealed}
                    required
                  />
                  {generator.notice}
                </div>
              </fieldset>

              <div className="login-field">
                <TextInput
                  label="Instructor access code"
                  type="password"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={form.instructorAccessCode}
                  onChange={update('instructorAccessCode')}
                  hint="Ask your program head for this code"
                  error={errors.instructorAccessCode}
                  maxLength={8}
                  data-field="instructorAccessCode"
                  required
                />
              </div>

              {passwordFields}

              <p className="register-hint">
                <Icon name="info" size={14} />
                We will send a 6-digit code to your email. Your account and your first section open as soon as you type it.
              </p>

              {termsField}
            </div>
          </Reveal>
        )}
      </div>

      <p className="visually-hidden" aria-live="polite">{announcement}</p>

      <div className="login-actions login-actions--single">
        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting && !dialog.open}
          disabled={!canSubmit}
          aria-describedby={type ? undefined : TYPE_NEEDED_ID}
        >
          Create account
        </Button>
      </div>
      {!type && (
        <p className="register-hint register-hint--center" id={TYPE_NEEDED_ID}>
          Choose an account type to continue.
        </p>
      )}
    </form>

      {/* Option 2: asked in a dialog when the box was left empty or the password was wrong. */}
      <Modal
        isOpen={dialog.open}
        onClose={() => !isSubmitting && setDialog({ open: false, password: '', error: '' })}
        title={`Enter the password for ${chosen ? formatSectionLabel(chosen) : 'your section'}`}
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
            maxLength={SECTION_PASSWORD_MAX}
            required
          />
        </div>
      </Modal>
    </>
  );
}
