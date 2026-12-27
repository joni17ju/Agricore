import { useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import { SelectInput, TextInput } from '../common/Form.jsx';
import { createInstructorAccount } from '../../services/adminService.js';
import { isValidEmail, normalizeEmail } from '../../utils/validation.js';
import './addInstructor.css';

export const PRESET_HELP = {
  standard: 'Can do everything an instructor can: course content, students and reports.',
  editor: 'Can edit and publish course content, and look at students and reports.',
  readonly: 'Can only look at content, students and reports. Cannot change anything.',
};
const PRESET_ORDER = ['standard', 'editor', 'readonly'];

/** First and last name, 3 to 100 characters. */
export function nameProblem(value) {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!name) return 'Enter the full name.';
  if (name.length < 3) return 'The name is too short.';
  if (name.length > 100) return 'The name is too long. Use at most 100 characters.';
  if (!name.includes(' ')) return 'Enter the first and last name.';
  return '';
}

export function emailProblem(value) {
  const email = normalizeEmail(value);
  if (!email) return 'Enter an email address.';
  if (!isValidEmail(email)) return 'Enter a valid email address, like name@school.edu.ph.';
  return '';
}

/**
 * Admin: make an instructor account. Cancel closes it; Create account sends the
 * form. The answer (it may hold a temporary password, shown once) goes to onCreated.
 */
export default function AddInstructorDialog({ isOpen, onClose, onCreated, presets = [] }) {
  const [form, setForm] = useState({ fullName: '', email: '', preset: 'standard', sendInvite: true });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const options = PRESET_ORDER.map((key) => ({ value: key, label: presets.find((p) => p.key === key)?.label ?? ({ standard: 'Standard instructor', editor: 'Course editor', readonly: 'Read only' })[key] }));
  const problems = { fullName: nameProblem(form.fullName), email: emailProblem(form.email) };
  const set = (changes) => { setForm((f) => ({ ...f, ...changes })); setError(''); };

  const close = () => {
    if (busy) return;
    setForm({ fullName: '', email: '', preset: 'standard', sendInvite: true });
    setTried(false);
    setError('');
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setTried(true);
    if (problems.fullName || problems.email) return;
    setBusy(true);
    setError('');
    try {
      const result = await createInstructorAccount({ fullName: form.fullName.trim(), email: normalizeEmail(form.email), preset: form.preset, sendInvite: form.sendInvite });
      setForm({ fullName: '', email: '', preset: 'standard', sendInvite: true });
      setTried(false);
      onCreated(result);
    } catch (err) {
      setError(err.message || 'The account could not be made. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Add instructor"
      description="Make an instructor account. The new instructor sets their own password."
      size="md"
      className="add-instructor"
      footer={(
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" form="add-instructor-form" isLoading={busy} icon="user-plus">Create account</Button>
        </>
      )}
    >
      <form id="add-instructor-form" className="add-instructor__form" onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert"><Icon name="alert" size={16} /> {error}</div>}
        <TextInput label="Full name" autoComplete="off" placeholder="Maria Santos" maxLength={100} required value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} error={tried ? problems.fullName : ''} autoFocus />
        <TextInput label="Email" type="email" autoComplete="off" inputMode="email" placeholder="name@school.edu.ph" maxLength={120} required value={form.email} onChange={(e) => set({ email: e.target.value })} error={tried ? problems.email : ''} />
        <SelectInput label="Permission preset" value={form.preset} onChange={(e) => set({ preset: e.target.value })} options={options} hint={PRESET_HELP[form.preset]} />
        <label className="ai-switch">
          <input type="checkbox" role="switch" checked={form.sendInvite} onChange={(e) => set({ sendInvite: e.target.checked })} />
          <span className="ai-switch__track" aria-hidden="true" />
          <span>Send an invite email so they set their own password</span>
        </label>
        {!form.sendInvite && <p className="add-instructor__note text-muted">A temporary password will be shown to you once. The instructor must change it at first login.</p>}
      </form>
    </Modal>
  );
}

/** Shown once after an account was made with a temporary password. Closing it clears the password. */
export function TemporaryPasswordDialog({ result, onDone }) {
  const [copied, setCopied] = useState(false);
  const password = result?.temporaryPassword ?? '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const done = () => { setCopied(false); onDone(); };
  return (
    <Modal
      isOpen={Boolean(result)}
      onClose={done}
      dismissible={false}
      title="Account created"
      size="sm"
      className="add-instructor"
      footer={<Button onClick={done} icon="check">Done</Button>}
    >
      {result && (
        <div className="add-instructor__result">
          <p>{result.account?.firstName} {result.account?.lastName} ({result.account?.email}) can log in with this temporary password.</p>
          {result.inviteFailed && <p className="form-error" role="status"><Icon name="alert" size={16} /> The invite email could not be sent, so a temporary password was made instead.</p>}
          <div className="add-instructor__secret">
            <code aria-label="Temporary password">{password}</code>
            <Button variant="secondary" icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
          </div>
          <p className="text-muted">Share this privately. It will not be shown again. The instructor must change it at first login.</p>
        </div>
      )}
    </Modal>
  );
}
