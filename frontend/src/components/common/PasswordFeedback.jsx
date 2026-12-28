import { useEffect, useState } from 'react';
import { validatePassword } from '../../utils/passwordPolicy.js';
import { PASSWORD_HINT_TEXT, passwordStatus, serverPasswordText } from '../../utils/passwordDisplay.js';
import './passwordFeedback.css';

/**
 * Calls `onDone` when the field described by `describedBy` loses focus or
 * its form is submitted (the input is found by its aria-describedby link).
 */
function useFieldDone(describedBy, onDone) {
  useEffect(() => {
    const input = document.querySelector(`[aria-describedby~="${describedBy}"]`);
    if (!input) return undefined;
    const form = input.form;
    input.addEventListener('blur', onDone);
    form?.addEventListener('submit', onDone);
    return () => {
      input.removeEventListener('blur', onDone);
      form?.removeEventListener('submit', onDone);
    };
  }, [describedBy, onDone]);
}

/**
 * A part that opens and closes smoothly (a grid-row height transition, none
 * under reduced motion). While closed it takes no space and is hidden from
 * screen readers and the tab order.
 */
function Collapse({ open, children }) {
  return (
    <div className={`pw-collapse ${open ? 'is-open' : ''}`} aria-hidden={open ? undefined : true} inert={open ? undefined : true}>
      <div className="pw-collapse__inner">{children}</div>
    </div>
  );
}

/**
 * Under a new-password field: the hint, always; then, only once something is
 * typed, one slim strength bar with its word (Weak, Okay, Strong) and at most
 * one message: the first problem, shown after a short pause in typing, when
 * the field loses focus or when the form is sent. A server refusal shows in
 * that same line. The rules are the shared ones (utils/passwordPolicy.js),
 * exactly what the server checks. `context` is { firstName, lastName, email,
 * schoolId } when known, for the "not your name or school ID" rule.
 *
 * The bar and the message open and close smoothly and take no space when not
 * needed. Screen readers hear the word and the message through a live region
 * that is always there (a live region inside a part that has just opened may
 * not be announced).
 */
export default function PasswordFeedback({ id, password, context = {}, serverError = '', hideProblem = false }) {
  const value = password ?? '';
  const status = passwordStatus(value, context);
  // The message waits for a pause of about half a second, a blur or a submit.
  const [settled, setSettled] = useState(null);
  const [done, setDone] = useState(false);
  const [markDone] = useState(() => () => setDone(true));
  useFieldDone(id, markDone);
  useEffect(() => {
    if (!value) return undefined;
    const t = window.setTimeout(() => setSettled(value), 500);
    return () => window.clearTimeout(t);
  }, [value]);
  const showProblem = status.typed && (done || settled === value);
  const fromServer = serverPasswordText(serverError);
  // hideProblem: the form shows its own message under the field.
  const message = hideProblem ? '' : fromServer || (showProblem ? status.message : '');
  const level = !status.typed ? 0 : { weak: 1, okay: 2, strong: 3 }[status.strength];
  const open = status.typed || Boolean(fromServer);
  const spoken = status.typed ? `Password strength: ${status.word}.${message && !fromServer ? ` ${message}` : ''}` : '';

  return (
    <div className="pw-feedback" id={id}>
      <p className="pw-feedback__hint">{PASSWORD_HINT_TEXT}</p>
      <Collapse open={open}>
        <div className={`pw-meter is-level-${level}`}>
          <span className="pw-meter__track" role="img" aria-label={status.typed ? `Password strength: ${status.word}` : 'Password strength: nothing typed yet'}>
            <span className="pw-meter__fill" />
          </span>
          <span className="pw-meter__word" aria-hidden="true">{status.typed ? status.word : ''}</span>
        </div>
        <Collapse open={Boolean(message)}>
          <p className="pw-feedback__problem">{message}</p>
        </Collapse>
      </Collapse>
      <span className="visually-hidden" aria-live="polite">{spoken}</span>
      <span className="visually-hidden" role="alert">{fromServer}</span>
    </div>
  );
}

/**
 * Under a confirm-password field: "Passwords don't match." only after the
 * field is left (or the form sent) with a different value; otherwise nothing,
 * and no space (it opens and closes like the strength area).
 * `id` is the id the confirm input names in its aria-describedby.
 */
export function PasswordMatch({ id, password, confirm }) {
  const [done, setDone] = useState(false);
  const [markDone] = useState(() => () => setDone(true));
  useFieldDone(id, markDone);
  const wrong = done && Boolean(confirm) && password !== confirm;
  return (
    <div id={id}>
      <Collapse open={wrong}>
        <p className="pw-match">Passwords don&apos;t match.</p>
      </Collapse>
      <span className="visually-hidden" aria-live="polite">{wrong ? "Passwords don't match." : ''}</span>
    </div>
  );
}

/** Whether a new password and its confirmation can be submitted. */
export const passwordReady = (password, confirm, context) => validatePassword(password ?? '', context).ok && (confirm === undefined || password === confirm);
