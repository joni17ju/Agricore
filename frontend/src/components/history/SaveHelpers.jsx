import { useRef, useState } from 'react';
import { TextInput } from '../common/Form.jsx';
import Button from '../common/Button.jsx';
import Modal from '../common/Modal.jsx';

/**
 * Shared pieces of every course content save (lessons and modules):
 *   - the optional "What did you change?" line (stored on the version, shown in History);
 *   - the notice shown once per browser session before the first save;
 *   - the edit conflict message when someone else saved first.
 */
export const CHANGE_NOTE_MAX = 140;
export const SHARED_CHANGE_NOTICE = 'This change applies to all sections and to future school years. The original version is always kept.';
const SEEN_KEY = 'agricore.sharedChangeNoticeSeen';

const seen = () => {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
};
const markSeen = () => {
  try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode: shown again next time */ }
};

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

/**
 * confirmShared(run): runs `run` at once when the notice was already seen in
 * this session; otherwise shows the notice first and runs it on Continue.
 * Render `notice` once in the page.
 */
export function useSharedChangeNotice() {
  const [open, setOpen] = useState(false);
  const pending = useRef(null);
  const confirmShared = (run) => {
    if (seen()) return run();
    pending.current = run;
    setOpen(true);
    return undefined;
  };
  const close = () => { pending.current = null; setOpen(false); };
  const proceed = () => {
    markSeen();
    const run = pending.current;
    close();
    run?.();
  };
  const notice = (
    <Modal
      isOpen={open}
      onClose={close}
      title="Before you save"
      size="sm"
      footer={(
        <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button onClick={proceed}>Continue</Button>
        </>
      )}
    >
      <p className="text-muted">{SHARED_CHANGE_NOTICE}</p>
    </Modal>
  );
  return { confirmShared, notice };
}

/** The server's "changed by NAME at TIME. Reload to see it." message, or null for other errors. */
export const conflictMessage = (error) => (error?.status === 409 && error?.code === 'edit_conflict' ? error.message : null);
