import crypto from 'node:crypto';
import { passwordContext } from './passwordCheck.js';
import { validatePassword } from './passwordPolicy.js';

/**
 * Invite tokens and temporary passwords for instructor accounts made by the
 * administrator. Both are random (crypto, never Math.random). The token is
 * kept only as a SHA-256 hash and works once, for 48 hours. The temporary
 * password is shown once to the admin and kept only as a bcrypt hash. Nothing
 * here is ever written to a log, a file or the activity log.
 */

export const INVITE_HOURS = 48;

/** 32 random bytes, URL safe: far too long to guess, so a plain hash is enough. */
export const newInviteToken = () => crypto.randomBytes(32).toString('base64url');
export const hashInviteToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
export const inviteExpiry = (now = Date.now()) => new Date(now + INVITE_HOURS * 60 * 60 * 1000);

/** Only a token that looks like one is looked up at all. */
export const looksLikeToken = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

/** Letters and numbers without the look-alikes (0 O 1 l I), easy to read out or type. */
const LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const pick = (set) => set[crypto.randomInt(0, set.length)];

/** 14 characters, at least 2 digits and 2 letters, and it passes the password rules for this person. */
export function newTemporaryPassword(person = {}) {
  for (let tries = 0; tries < 50; tries += 1) {
    const chars = [pick(DIGITS), pick(DIGITS), pick(LETTERS), pick(LETTERS)];
    while (chars.length < 14) chars.push(pick(LETTERS + DIGITS));
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const password = chars.join('');
    if (validatePassword(password, passwordContext(person)).ok) return password;
  }
  throw new Error('Could not make a temporary password.');
}
