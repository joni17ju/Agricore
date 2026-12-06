import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { changePassword } from '../../services/authService.js';
import Button from './Button.jsx';
import Card from './Card.jsx';
import { TextInput } from './Form.jsx';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import PasswordFeedback, { PasswordMatch, passwordReady } from './PasswordFeedback.jsx';

/** The "make your password stronger" tip can be dismissed (remembered in this browser). */
const TIP_KEY = (id) => `agricore.passwordTip.dismissed.${id}`;
const tipDismissed = (id) => {
  try {
    return window.localStorage.getItem(TIP_KEY(id)) === '1';
  } catch {
    return false;
  }
};

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

/**
 * Security section of the profile pages: currently just the password change.
 *
 * Validation runs here for immediate feedback, but the current password is
 * only ever confirmed by the server against the stored bcrypt hash — this
 * component cannot authorise the change on its own.
 */
export default function SecurityCard() {
  const toast = useToast();
  const { user, refreshUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hideTip, setHideTip] = useState(() => tipDismissed(user?._id));
  const person = { firstName: user?.firstName, lastName: user?.lastName, email: user?.email, schoolId: user?.schoolId };
  const ready = Boolean(form.currentPassword) && passwordReady(form.newPassword, form.confirmPassword, person);
  // Known only from the last sign-in (the password itself is never stored in plain text).
  const showTip = Boolean(user?.passwordIsWeak) && !hideTip;

  const close = () => {
    setIsOpen(false);
    setForm(EMPTY);
    setError('');
    setPasswordError('');
  };

  const set = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError('');
    if (field === 'newPassword') setPasswordError('');
  };

  const dismissTip = () => {
    setHideTip(true);
    try {
      window.localStorage.setItem(TIP_KEY(user?._id), '1');
    } catch {
      // Storage blocked: the tip simply shows again next time.
    }
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (!ready || isSaving) return;
    setIsSaving(true);
    try {
      await changePassword({ ...form, context: person });
      toast.success('Password updated.');
      close();
      refreshUser?.().catch(() => {});
    } catch (err) {
      if (err.code === 'weak_password') setPasswordError((err.problems ?? [err.message]).join(' '));
      else setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Card title="Security" icon="shield" className="anim-fade-up">
        {showTip && (
          <div className="security-tip" role="note">
            <Icon name="lightbulb" size={18} />
            <span><strong>Make your password stronger.</strong> Your password is easy to guess. Choose a new one with at least 8 characters, letters and numbers.</span>
            <button type="button" className="security-tip__close" onClick={dismissTip} aria-label="Dismiss the password tip"><Icon name="x" size={16} /></button>
          </div>
        )}
        <div className="security-row">
          <div className="security-row__text">
            <strong>Password</strong>
            <span className="text-muted text-sm">
              Change the password you use to sign in. You&rsquo;ll need your current one.
            </span>
          </div>
          <Button variant="secondary" icon="lock" onClick={() => setIsOpen(true)}>
            Change Password
          </Button>
        </div>
      </Card>

      <Modal
        isOpen={isOpen}
        onClose={close}
        title="Change password"
        description="Enter your current password, then choose a new one."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={isSaving}>Cancel</Button>
            <Button icon="check" onClick={submit} isLoading={isSaving} disabled={!ready}>Update password</Button>
          </>
        }
      >
        {/* A real form element so Enter submits and password managers behave. */}
        <form className="stack" onSubmit={submit}>
          {error && (
            <p className="form-error" role="alert">
              <Icon name="alert" size={16} /> {error}
            </p>
          )}
          <TextInput
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={set('currentPassword')}
            autoFocus
            required
          />
          <div>
            <TextInput
              label="New password"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={set('newPassword')}
              aria-describedby="change-password-help"
              aria-invalid={Boolean(passwordError)}
              required
            />
            <PasswordFeedback id="change-password-help" password={form.newPassword} context={person} serverError={passwordError} />
          </div>
          <div>
            <TextInput
              aria-describedby="change-confirm-help"
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={set('confirmPassword')}
              required
            />
            <PasswordMatch id="change-confirm-help" password={form.newPassword} confirm={form.confirmPassword} />
          </div>
          {/* Lets Enter submit without duplicating the footer button. */}
          <button type="submit" className="visually-hidden" tabIndex={-1} aria-hidden="true" />
        </form>
      </Modal>
    </>
  );
}
