import { useState } from 'react';
import Button from '../common/Button.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import PasswordFeedback, { PasswordMatch, passwordReady } from '../common/PasswordFeedback.jsx';
import { ROLES } from '../../constants/roles.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { listSectionOptions } from '../../services/sectionService.js';
import { TERMS_VERSION } from '../../pages/legal/legalText.js';

/**
 * The create-account form on its own, with no page chrome around it.
 *
 * Students self-register and land as pending, so a successful submit never
 * means a session: `onPendingApproval` is called and the panel shows the
 * waiting-for-approval view. `onSuccess` remains for any future account type
 * that is usable immediately.
 *
 * Switching to sign-in is the panel's job, so there is no secondary action
 * here — just the one primary button.
 *
 * @param {{ onSuccess: () => void, onPendingApproval: () => void }} props
 */

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  schoolId: '',
  sectionId: '',
  password: '',
  confirmPassword: '',
};

export default function RegisterForm({ onSuccess, onPendingApproval }) {
  const { register } = useAuth();
  // Public endpoint: whoever is filling this in has no account yet.
  const sections = useAsync(listSectionOptions, []);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  // A password problem from the server, shown under the password field.
  const [passwordError, setPasswordError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Required, and never pre-ticked: agreeing has to be the student's own act.
  const [agreed, setAgreed] = useState(false);

  const update = (field) => (event) => {
    setForm({ ...form, [field]: event.target.value });
    if (field === 'password') setPasswordError('');
  };
  // The person, for the "not your name or school ID" rule.
  const person = { firstName: form.firstName, lastName: form.lastName, email: form.email, schoolId: form.schoolId };
  const canSubmit = agreed && !isSubmitting && passwordReady(form.password, form.confirmPassword, person);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (!agreed) {
      setError('Please agree to the Terms and Conditions and the Privacy Notice to create an account.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      const result = await register({ ...form, role: ROLES.STUDENT, acceptedTerms: true, termsVersion: TERMS_VERSION });
      if (result.requiresApproval) onPendingApproval();
      else onSuccess();
    } catch (err) {
      if (err.code === 'weak_password') setPasswordError((err.problems ?? [err.message]).join(' '));
      else setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </div>
      )}

      <div className="login-row login-field">
        <TextInput label="First name" autoComplete="given-name" value={form.firstName} onChange={update('firstName')} placeholder="Juan" required />
        <TextInput label="Last name" autoComplete="family-name" value={form.lastName} onChange={update('lastName')} placeholder="Dela Cruz" required />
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
          required
        />
      </div>

      <div className="login-row login-field">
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
        {/* A failed load would otherwise be an empty dropdown with no explanation. */}
        <SelectInput
          label="Section"
          value={form.sectionId}
          onChange={update('sectionId')}
          placeholder={
            sections.isLoading
              ? 'Loading sections…'
              : sections.error
                ? 'Sections unavailable'
                : 'Select your section'
          }
          options={(sections.data ?? []).map((section) => ({ value: section._id, label: section.sectionName }))}
          error={sections.error ? 'Could not load sections. Check your connection and refresh.' : undefined}
          disabled={sections.isLoading || Boolean(sections.error)}
          required
      />
      </div>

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
        Your instructor approves new accounts before you can sign in.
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
        <Button type="submit" size="lg" isLoading={isSubmitting} disabled={!canSubmit}>Create account</Button>
      </div>
    </form>
  );
}
