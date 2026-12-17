import { useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import { TextInput } from '../common/Form.jsx';
import PasswordFeedback, { PasswordMatch, passwordReady } from '../common/PasswordFeedback.jsx';
import { Logo } from '../common/Display.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { changePassword } from '../../services/authService.js';

/**
 * Shown instead of the app while the account still has a temporary password
 * (made by scripts/create-admin.js or by "Reset access"). The server refuses
 * every other request until the password is changed.
 */
export default function ForcedPasswordChange() {
  const { user, refreshUser, logout } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const person = { firstName: user.firstName, lastName: user.lastName, email: user.email };
  const ready = form.currentPassword && passwordReady(form.newPassword, form.confirmPassword, person);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setIsBusy(true);
    try {
      await changePassword({ ...form, context: person });
      await refreshUser();
    } catch (err) {
      setError(err.message);
      setIsBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__card">
        <div className="auth-form-panel">
          <div className="auth-form-panel__inner">
            <span className="auth-brand__logo"><Logo /></span>
            <header className="auth-form-panel__head">
              <h1>Choose a new password</h1>
              <p>Your password was set for you. Choose your own before you continue.</p>
            </header>
            <form className="login-form" onSubmit={submit} noValidate>
              {error && <div className="form-error" role="alert"><Icon name="alert" size={16} /> {error}</div>}
              <div className="login-field"><TextInput label="Temporary password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required /></div>
              <div className="login-field"><TextInput label="New password" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required /></div>
              <PasswordFeedback password={form.newPassword} context={person} />
              <div className="login-field"><TextInput label="Confirm new password" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} required /></div>
              <PasswordMatch password={form.newPassword} confirm={form.confirmPassword} />
              <div className="login-actions login-actions--single">
                <Button type="submit" size="lg" isLoading={isBusy} disabled={!ready}>Save new password</Button>
              </div>
              <div className="login-form__row">
                <button type="button" className="link-button" onClick={logout}>Sign out</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
