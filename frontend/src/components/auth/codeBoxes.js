import { EMAIL_CODE_LENGTH } from '../../services/authService.js';

/** The six code boxes of the "Check your email" screen (VerifyEmailScreen.jsx). */
export const EMPTY_CODE = Array(EMAIL_CODE_LENGTH).fill('');

/** Spreads typed or pasted digits over the boxes, starting at `index`. */
export function fillDigits(digits, index, text) {
  const clean = String(text ?? '').replace(/\D/g, '');
  const next = [...digits];
  // A full code always fills from the first box, wherever it was pasted.
  const start = clean.length >= EMAIL_CODE_LENGTH ? 0 : index;
  let at = start;
  for (const d of clean.slice(0, EMAIL_CODE_LENGTH)) {
    if (at >= EMAIL_CODE_LENGTH) break;
    next[at] = d;
    at += 1;
  }
  return { digits: next, focus: Math.min(at, EMAIL_CODE_LENGTH - 1) };
}
