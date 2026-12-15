import { TextInput } from '../common/Form.jsx';

export const CHANGE_NOTE_MAX = 140;

/** The optional one line note saved with a change. */
export function ChangeNoteInput({ value, onChange, disabled = false, className = '' }) {
  return (
    <TextInput
      className={className}
      label="What did you change?"
      hint="Optional. Shown in History."
      value={value}
      maxLength={CHANGE_NOTE_MAX}
      onChange={(event) => onChange(event.target.value.slice(0, CHANGE_NOTE_MAX))}
      placeholder="e.g. Fixed the pest name in step 2"
      disabled={disabled}
    />
  );
}

/** The server's "changed by NAME at TIME. Reload to see it." message, or null for other errors. */
export const conflictMessage = (error) => (error?.status === 409 && error?.code === 'edit_conflict' ? error.message : null);
