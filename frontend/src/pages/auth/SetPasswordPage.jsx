import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import Icon from '../../components/common/Icon.jsx';
import { TextInput } from '../../components/common/Form.jsx';
import PasswordFeedback, { PasswordMatch, passwordReady } from '../../components/common/PasswordFeedback.jsx';
import { Logo } from '../../components/common/Display.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { acceptInvite } from '../../services/authService.js';

/**
 * /set-password?token=...: the page behind the "Set your password" email. The
 * token is the proof, so there is no sign in. It works once.
 */
export default function SetPasswordPage() {
  useDocumentTitle('Set your password');
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const ready = token && passwordReady(form.newPassword, form.confirmPassword, {});

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      await acceptInvite(token, form.newPassword);
      setForm({ newPassword: '', confirmPassword: '' });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__card">
        <div className="auth-form-panel">
          <div className="auth-form-panel__inner">
            <span className="auth-brand__logo"><Logo /></span>
            {done ? (
              <header className="auth-form-panel__head">
                <h1>Your password is set</h1>
                <p>You can log in to AgriCore now.</p>
                <div className="login-actions login-actions--single"><Button to="/login" size="lg" icon="arrow-right">Go to login</Button></div>
              </header>
            ) : (
              <>
                <header className="auth-form-panel__head">
                  <h1>Set your password</h1>
                  <p>Choose a password for your AgriCore instructor account.</p>
                </header>
                {!token ? (
                  <div className="form-error" role="alert"><Icon name="alert" size={16} /> This link is not complete. Open the link in your invite email again, or ask the program head to send a new invite.</div>
                ) : (
                  <form className="login-form" onSubmit={submit} noValidate>
                    {error && <div className="form-error" role="alert"><Icon name="alert" size={16} /> {error}</div>}
                    <div className="login-field"><TextInput label="New password" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required /></div>
                    <PasswordFeedback password={form.newPassword} context={{}} />
                    <div className="login-field"><TextInput label="Confirm new password" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} required /></div>
                    <PasswordMatch password={form.newPassword} confirm={form.confirmPassword} />
                    <div className="login-actions login-actions--single">
                      <Button type="submit" size="lg" isLoading={busy} disabled={!ready}>Save password</Button>
                    </div>
                    <div className="login-form__row"><Link to="/login" className="link-button">Back to login</Link></div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
