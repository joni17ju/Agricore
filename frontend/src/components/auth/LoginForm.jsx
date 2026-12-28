import { useState } from 'react';
import Button from '../common/Button.jsx';
import { TextInput } from '../common/Form.jsx';
import Icon from '../common/Icon.jsx';
import { ROLES } from '../../constants/roles.js';
import { useAuth } from '../../context/AuthContext.jsx';

/**
 * The sign-in form on its own, with no page chrome around it.
 *
 * Lives here rather than in a page so the auth modal and any future caller
 * share one implementation — the form logic should not be duplicated just
 * because it is presented in two places.
 *
 * Switching to registration is the panel's job, not the form's, so there is
 * no secondary action here — just the one primary button.
 *
 * @param {{ onSuccess: (user) => void, onForgotPassword: () => void }} props
 */

const ROLE_OPTIONS = [
  { value: ROLES.STUDENT, label: 'Student', icon: 'sprout' },
  { value: ROLES.INSTRUCTOR, label: 'Instructor', icon: 'user-check' },
];

export default function LoginForm({ onSuccess, onForgotPassword, onEmailUnverified, initialIdentifier = '', admin = false }) {
  const { login } = useAuth();
  const [role, setRole] = useState(ROLES.STUDENT);
  // A student who just registered gets their email filled in.
  const [form, setForm] = useState(() => {
    let saved = '';
    try {
      saved = sessionStorage.getItem('agricore.readyEmail') ?? '';
      sessionStorage.removeItem('agricore.readyEmail');
    } catch { /* private mode */ }
    return { identifier: initialIdentifier || saved, password: '' };
  });
  const [error, setError] = useState('');
  // Set when the password was right but the email is not verified yet.
  const [unverified, setUnverified] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /*
   * The toggle sets the field label and placeholder and is sent with the login.
   * The server refuses a student or instructor account of the other role with
   * the same answer as a wrong password; admin accounts are not limited by it.
   * onSuccess routes by the account's real role.
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setUnverified(null);
    setIsSubmitting(true);
    try {
      // The administrator page sends no role and has no toggle; the server accepts admin accounts there only.
      onSuccess(await login(admin ? { ...form } : { ...form, role }, { admin }));
    } catch (err) {
      // Right password, but the teacher has not typed their email code yet.
      if (err.code === 'email_unverified' && onEmailUnverified) {
        setUnverified({ email: form.identifier.trim(), maskedEmail: err.email ?? '' });
      }
      setError(err.message);
      setIsSubmitting(false);
    }
  };

  const roleIndex = ROLE_OPTIONS.findIndex((option) => option.value === role);

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {!admin && <div>
        <span className="login-form__label">Sign in as</span>
        <div className="role-toggle" role="radiogroup" aria-label="Sign in as">
          <span className="role-toggle__indicator" style={{ transform: `translateX(${roleIndex * 100}%)` }} aria-hidden="true" />
          {ROLE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={role === option.value}
              className={`role-toggle__option ${role === option.value ? 'is-active' : ''}`}
              onClick={() => setRole(option.value)}
            >
              <Icon name={option.icon} size={17} />
              {option.label}
            </button>
          ))}
        </div>
      </div>}

      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
          {unverified && (
            <button type="button" className="auth-switch__link form-error__link" onClick={() => onEmailUnverified(unverified)}>
              Send a new code
            </button>
          )}
        </div>
      )}

      <div className="login-field">
        <TextInput
          label={!admin && role === ROLES.STUDENT ? 'Email or school ID' : 'Email address'}
          /* Not type="email": the browser would reject a school ID. */
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={!admin && role === ROLES.STUDENT ? 'juan.delacruz@dorsu.edu.ph' : 'c.reyes@dorsu.edu.ph'}
          hint={!admin && role === ROLES.STUDENT ? 'Sign in with your email address or your school ID number.' : undefined}
          value={form.identifier}
          onChange={(event) => setForm({ ...form, identifier: event.target.value })}
          required
        />
      </div>

      <div className="login-field">
        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={form.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
          required
        />
      </div>

      <div className="login-form__row">
        <button type="button" className="link-button" onClick={onForgotPassword}>Forgot password?</button>
      </div>

      <div className="login-actions login-actions--single">
        <Button type="submit" size="lg" isLoading={isSubmitting}>Login</Button>
      </div>
    </form>
  );
}
