import { useEffect, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { EMAIL_CODE_LENGTH, resendVerification } from '../../services/authService.js';
import { EMPTY_CODE, fillDigits } from './codeBoxes.js';

/** How long a code works (mirrors VERIFY_CODE_MINUTES on the server). */
const CODE_SECONDS = 10 * 60;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * "Check your email": the instructor types the 6-digit code sent to their
 * email. Six boxes (number keyboard, one-time-code autofill, pasting the
 * whole code into any box works, Backspace and the arrow keys move between
 * boxes), a Verify button, a resend button with a countdown and a "Use a
 * different email" link. Messages are read out politely.
 *
 * @param {{
 *   email: string,            // the full address, sent back to the server
 *   maskedEmail: string,      // what the screen shows
 *   cooldownSeconds?: number, // seconds before a new code may be asked for
 *   fromLogin?: boolean,      // came from signing in: no code was sent yet
 *   onVerified: (user) => void,
 *   onUseDifferentEmail: () => void,
 * }} props
 */
export default function VerifyEmailScreen({ email, maskedEmail, cooldownSeconds = 0, fromLogin = false, onVerified, onUseDifferentEmail }) {
  const { verifyEmail } = useAuth();
  const [digits, setDigits] = useState(EMPTY_CODE);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [wait, setWait] = useState(cooldownSeconds);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  // Seconds the last code still works. Unknown (null) when no code was sent from this screen.
  const [left, setLeft] = useState(fromLogin ? null : CODE_SECONDS);
  const boxes = useRef([]);

  useEffect(() => {
    if (left === null || left <= 0) return undefined;
    const timer = setTimeout(() => setLeft((s) => (s === null ? s : Math.max(0, s - 1))), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (!fromLogin) boxes.current[0]?.focus();
  }, [fromLogin]);

  const focusBox = (i) => {
    const box = boxes.current[Math.max(0, Math.min(EMAIL_CODE_LENGTH - 1, i))];
    box?.focus();
    box?.select?.();
  };

  const put = (index, text) => {
    const { digits: next, focus } = fillDigits(digits, index, text);
    setDigits(next);
    setError('');
    focusBox(focus);
  };

  const onKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
      } else if (index > 0) {
        next[index - 1] = '';
        focusBox(index - 1);
      }
      setDigits(next);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const code = digits.join('');
    if (code.length !== EMAIL_CODE_LENGTH) {
      setError('Type all 6 digits of the code.');
      return;
    }
    setIsVerifying(true);
    setError('');
    try {
      onVerified(await verifyEmail({ email, code }));
    } catch (err) {
      setIsVerifying(false);
      setDigits(EMPTY_CODE);
      setError(err.message);
      // The code is finished either way, so the timer has nothing to count.
      if (err.code === 'code_expired' || err.code === 'code_locked') setLeft(null);
      focusBox(0);
    }
  };

  const resend = async () => {
    setIsSending(true);
    setError('');
    setStatus('');
    try {
      const { cooldownSeconds: next } = await resendVerification(email);
      setWait(next);
      setStatus(`We sent a new code to ${maskedEmail}.`);
      setLeft(CODE_SECONDS);
      setDigits(EMPTY_CODE);
      focusBox(0);
    } catch (err) {
      setError(err.message);
      if (err.retryAfter) setWait(err.retryAfter);
    } finally {
      setIsSending(false);
    }
  };

  const resendLabel = fromLogin ? 'Send a new code' : 'Resend code';

  return (
    <form className="auth-view verify-email" onSubmit={submit} noValidate>
      <span className="auth-pending__icon" aria-hidden="true">
        <Icon name="mail" size={28} />
      </span>
      <p className="verify-email__lead">
        {fromLogin
          ? <>Please verify your email first. Tap <strong>{resendLabel}</strong> and we will send a 6 digit code to <strong>{maskedEmail}</strong>.</>
          : <>Enter the 6 digit code we sent to <strong>{maskedEmail}</strong>.</>}
      </p>

      <fieldset className="verify-email__boxes">
        <legend className="visually-hidden">Verification code</legend>
        {digits.map((digit, i) => (
          <input
            // The boxes never reorder, so the position is a stable key.
            key={i}
            ref={(el) => { boxes.current[i] = el; }}
            className="verify-email__box"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={i === 0 ? EMAIL_CODE_LENGTH : 1}
            aria-label={`Digit ${i + 1} of ${EMAIL_CODE_LENGTH}`}
            aria-invalid={Boolean(error) || undefined}
            value={digit}
            onChange={(event) => {
              const typed = event.target.value;
              if (typed === '') {
                setDigits(digits.map((d, j) => (j === i ? '' : d)));
                return;
              }
              // Keep only what was added when the box already held a digit.
              put(i, typed.length > 1 && digit && typed.length <= 2 ? typed.replace(digit, '') : typed);
            }}
            onPaste={(event) => {
              event.preventDefault();
              put(i, event.clipboardData.getData('text'));
            }}
            onKeyDown={(event) => onKeyDown(i, event)}
            onFocus={(event) => event.target.select()}
          />
        ))}
      </fieldset>

      <div className="verify-email__live" role="status" aria-live="polite">
        {error
          ? <span className="verify-email__error"><Icon name="alert" size={16} /> {error}</span>
          : status}
      </div>

      <Button type="submit" block isLoading={isVerifying} disabled={isVerifying}>Verify</Button>

      <div className="verify-email__more">
        <Button variant="secondary" onClick={resend} isLoading={isSending} disabled={wait > 0 || isSending}>
          {wait > 0 ? `${resendLabel} in ${wait}s` : resendLabel}
        </Button>
        <button type="button" className="auth-switch__link verify-email__link" onClick={onUseDifferentEmail}>
          Use a different email
        </button>
      </div>
      <p className="text-muted verify-email__hint">
        {left === null && 'A code works for 10 minutes. '}
        {left > 0 && `The code expires in ${clock(left)}. `}
        {left === 0 && 'This code has expired. Send a new code. '}
        Check your spam folder if you do not see it.
      </p>
    </form>
  );
}
