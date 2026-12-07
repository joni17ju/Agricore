/**
 * Password reset codes. The rules live in utils/emailCode.js, shared with the
 * instructor email check, and are re-exported here so older imports keep working.
 */
export {
  CODE_LENGTH,
  EXPIRY_MINUTES,
  MAX_VERIFY_ATTEMPTS,
  MAX_REQUESTS_PER_WINDOW,
  RATE_LIMIT_WINDOW_MINUTES,
  generateCode,
  hashCode,
  codeMatches,
  minutesFromNow,
  isExpired,
  isWellFormedCode,
} from './emailCode.js';
