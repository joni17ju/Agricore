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

export default function LoginForm({ onSuccess, onForgotPassword, onEmailUnverified, portal = ROLES.STUDENT, onOtherPortal }) {
  const { login } = useAuth();
  const role = portal;
  const [wrongPortal, setWrongPortal] = useState(false);
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  /*
   * The login used (student or instructor) is sent as the portal. The server
   * checks it after the password and refuses an account of the other role.
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setWrongPortal(false);
    setIsSubmitting(true);
    try {
      onSuccess(await login({ ...form, role }));
    } catch (err) {
      // Right password, but the teacher has not typed their email code yet.
      if (err.code === 'email_unverified' && onEmailUnverified) {
        onEmailUnverified({ email: form.identifier.trim(), maskedEmail: err.email ?? '' });
        return;
      }
      setWrongPortal(err.code === 'wrong_portal');
      setError(err.message);
      setIsSubmitting(false);
    }
  };

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
          {wrongPortal && onOtherPortal && (
            <> <button type="button" className="link-button" onClick={onOtherPortal}>Go to the {role === ROLES.STUDENT ? 'Instructor' : 'Student'} login</button></>
          )}
        </div>
      )}

      <div className="login-field">
        <TextInput
          label={role === ROLES.STUDENT ? 'Email or school ID' : 'Email address'}
          /* Not type="email": the browser would reject a school ID. */
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={role === ROLES.STUDENT ? 'juan.delacruz@dorsu.edu.ph' : 'c.reyes@dorsu.edu.ph'}
          hint={role === ROLES.STUDENT ? 'Sign in with your email address or your school ID number.' : undefined}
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
