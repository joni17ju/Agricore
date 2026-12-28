/**
 * Email rules for instructor sign up. Any domain is allowed. The code sent to
 * the address proves it is a real inbox; these rules only catch typing
 * mistakes and throwaway mail services.
 */

export const normaliseEmail = (email) => String(email ?? '').trim().toLowerCase();

/** A valid address of reasonable length: name@domain.ending. Mirrored in frontend/src/utils/validation.js. */
export function isEmailAddress(value) {
  const email = normaliseEmail(value);
  if (email.length > 254 || email.includes('..')) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.')) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => /^[\p{L}\p{N}]([\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(l))) return false;
  return /^(\p{L}{2,}|xn--[a-z0-9-]+)$/u.test(labels.at(-1));
}

/** Well known throwaway mail services. Their subdomains count too. */
export const DISPOSABLE_DOMAINS = Object.freeze([
  '10minutemail.com', '10minutemail.net', '20minutemail.com', 'burnermail.io', 'byom.de', 'dispostable.com',
  'emailondeck.com', 'fakeinbox.com', 'fakemail.net', 'getairmail.com', 'getnada.com', 'grr.la',
  'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com', 'harakirimail.com',
  'inboxkitten.com', 'mail-temp.com', 'mailcatch.com', 'maildrop.cc', 'mailinator.com', 'mailinator.net',
  'mailnesia.com', 'mailsac.com', 'mintemail.com', 'moakt.com', 'mohmal.com', 'mytemp.email', 'nada.email',
  'sharklasers.com', 'spam4.me', 'spamgourmet.com', 'temp-mail.io', 'temp-mail.org', 'tempail.com',
  'tempmail.com', 'tempmail.net', 'tempmailo.com', 'throwawaymail.com', 'trashmail.com', 'trashmail.de',
  'yopmail.com', 'yopmail.net',
]);

export function isDisposableEmail(value) {
  const domain = normaliseEmail(value).split('@')[1] ?? '';
  return DISPOSABLE_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}
