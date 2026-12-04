import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { PASSWORD_HINT, validatePassword } from '../../utils/passwordPolicy.js';
import './passwordFeedback.css';

const STRENGTH = { weak: 'Weak', okay: 'Okay', strong: 'Strong' };

/**
 * Under a new-password field: the hint, a three-step strength bar (with the
 * word, not only a colour), and a checklist that ticks as the rules are met.
 * The rules are the shared ones (utils/passwordPolicy.js), exactly what the
 * server checks. `context` is { firstName, lastName, email, schoolId } when
 * known, for the "not your name or school ID" rule.
 *
 * Screen readers hear a short summary when it changes (a polite live
 * region, updated after a short pause in typing), not every tick.
 */
export default function PasswordFeedback({ id, password, context = {}, serverError = '' }) {
  const result = validatePassword(password ?? '', context);
  const typed = Boolean(password);
  const level = !typed ? 0 : !result.ok ? 1 : result.strength === 'strong' ? 3 : 2;
  const label = !typed ? '' : STRENGTH[result.strength];
  const items = [
    { key: 'length', text: '8 or more characters', done: result.checks.length },
    { key: 'letter', text: 'A letter', done: result.checks.letter },
    { key: 'number', text: 'A number', done: result.checks.number },
    { key: 'notCommon', text: 'Not too common or easy to guess', done: typed && result.checks.notCommon },
    { key: 'notPersonal', text: 'Not your name or school ID', done: typed && result.checks.notPersonal },
  ];
  const met = items.filter((i) => i.done).length;
  const summary = !typed ? '' : result.ok ? `Password is ${label.toLowerCase()}. Every rule is met.` : `${met} of ${items.length} password rules met. ${result.problems[0]?.message ?? ''}`;
  // Spoken after a short pause, so a screen reader is not interrupted at every key.
  const [spoken, setSpoken] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setSpoken(summary), 700);
    return () => window.clearTimeout(t);
  }, [summary]);
  // Problems the checklist cannot show (too long, too many special symbols).
  const extra = result.problems.filter((p) => p.code === 'long' || p.code === 'bytes');

  return (
    <div className="pw-feedback" id={id}>
      <p className="pw-feedback__hint">{PASSWORD_HINT}</p>
      <div className={`pw-meter is-level-${level}`} aria-hidden="true">
        <span className="pw-meter__bars"><i /><i /><i /></span>
        <span className="pw-meter__label">{typed ? `Strength: ${label}` : 'Strength'}</span>
      </div>
      <ul className="pw-checks">
        {items.map((item) => (
          <li key={item.key} className={item.done ? 'is-done' : ''}>
            <Icon name={item.done ? 'check-circle' : 'minus'} size={16} />
            <span>{item.text}</span>
            <span className="visually-hidden">{item.done ? '(done)' : '(not yet)'}</span>
          </li>
        ))}
      </ul>
      {extra.map((p) => <p key={p.code} className="pw-feedback__problem"><Icon name="alert" size={14} /> {p.message}</p>)}
      {serverError && <p className="pw-feedback__problem" role="alert"><Icon name="alert" size={14} /> {serverError}</p>}
      <span className="visually-hidden" aria-live="polite">{spoken}</span>
    </div>
  );
}

/** Under a confirm-password field: "Passwords match" or "Passwords do not match yet" (once something is typed). */
export function PasswordMatch({ password, confirm }) {
  if (!confirm) return null;
  const same = password === confirm;
  return (
    <p className={`pw-match ${same ? 'is-same' : 'is-different'}`} aria-live="polite">
      <Icon name={same ? 'check-circle' : 'alert'} size={16} /> {same ? 'Passwords match' : 'Passwords do not match yet'}
    </p>
  );
}

/** Whether a new password and its confirmation can be submitted. */
export const passwordReady = (password, confirm, context) => validatePassword(password ?? '', context).ok && (confirm === undefined || password === confirm);
