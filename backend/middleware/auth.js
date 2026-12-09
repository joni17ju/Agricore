import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { httpError } from '../utils/http.js';

/**
 * JWT payload — deliberately small.
 *
 *   { sub: <user _id>, role: <student|instructor> }
 *
 * Only the id and role go in the token. Everything else (name, email, section,
 * avatar) is read from the database per request, so a profile edit takes effect
 * immediately instead of waiting for the token to expire, and a stale token
 * can never assert outdated identity details. The role is included because
 * route guards need it before any database round-trip.
 */
const TOKEN_TTL = process.env.JWT_EXPIRES_IN ?? '7d';

/**
 * A 401 meaning "your session is no longer valid", as opposed to a 401 from a
 * route rejecting supplied credentials (a wrong current password, say). The
 * client discards its token only for the former, so mistyping a password does
 * not sign you out.
 */
function sessionError(message) {
  const error = httpError(401, message);
  error.code = 'invalid_session';
  return error;
}

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value) throw httpError(500, 'JWT_SECRET is not configured on the server.');
  return value;
}

export function issueToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, secret(), { expiresIn: TOKEN_TTL });
}

/**
 * Short-lived proof that a password reset code was verified.
 *
 * Signed with the same secret as a session token, so it carries an explicit
 * purpose claim and requireAuth refuses any token that has one. Without that
 * guard this token would satisfy jwt.verify on every authenticated route and
 * amount to a full session handed out to someone who only proved they can read
 * an inbox — which is enough to reset a password, but not to act as the user.
 */
const RESET_PURPOSE = 'password_reset';

export function issueResetToken(user, expiresInSeconds) {
  return jwt.sign(
    { sub: String(user._id), purpose: RESET_PURPOSE },
    secret(),
    { expiresIn: expiresInSeconds },
  );
}

/** Returns the user id a reset token vouches for, or null if it is not one. */
export function readResetToken(token) {
  try {
    const payload = jwt.verify(String(token ?? ''), secret());
    return payload.purpose === RESET_PURPOSE ? String(payload.sub) : null;
  } catch {
    return null;
  }
}

/**
 * Verifies the bearer token and attaches the live user record as req.user.
 * Rejects tokens whose user has since been deleted or deactivated.
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return next(sessionError('Authentication required.'));

  let payload;
  try {
    payload = jwt.verify(token, secret());
  } catch (error) {
    const expired = error.name === 'TokenExpiredError';
    return next(sessionError(expired ? 'Session expired. Please sign in again.' : 'Invalid session token.'));
  }

  // Single-purpose tokens (a verified password reset, say) are not sessions.
  // Session tokens carry no purpose claim, so anything that has one is refused
  // here rather than being allowed to stand in for signing in.
  if (payload.purpose) return next(sessionError('Invalid session token.'));

  const user = await User.findById(payload.sub).select('-passwordHash');
  if (!user) return next(sessionError('Account no longer exists.'));
  if (user.status !== 'active') return next(httpError(403, 'This account is not active.'));
  // A teacher who has not typed their email code cannot use any protected route.
  if (user.role === 'instructor' && user.emailVerified === false) return next(httpError(403, 'Please confirm your email first.'));

  req.user = user;
  req.tokenPayload = payload;
  return next();
}

/**
 * Role gate, used after requireAuth:  router.get('/x', requireAuth, requireRole('instructor'), handler)
 * A student's token on an instructor-only route gets 403, not 401 — it is a
 * valid session without the necessary permission.
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, 'Authentication required.'));
    if (!roles.includes(req.user.role)) {
      return next(httpError(403, `This action requires the ${roles.join(' or ')} role.`));
    }
    return next();
  };
}

export const CONTENT_MANAGED_MESSAGE = 'You can view this module. Ask an admin for edit access.';

/** Missing means yes: instructors made before the flag keep editing. */
export const canEditCourseContent = (user) => user?.role === 'instructor' && (user.isAdmin === true || user.canEditCourseContent !== false);

/** The course administrator: an instructor with isAdmin. */
export const isAdmin = (user) => user?.role === 'instructor' && user.isAdmin === true;

/** Admin only (used after requireAuth). */
export function requireAdmin(req, res, next) {
  if (!req.user) return next(httpError(401, 'Authentication required.'));
  if (!isAdmin(req.user)) {
    const error = httpError(403, 'Only the course administrator can do this.');
    error.code = 'admin_only';
    return next(error);
  }
  return next();
}

/**
 * Shared course content (modules, lessons, missions, themes): used after
 * requireRole('instructor'). An instructor with canEditCourseContent false
 * gets 403 with a clear message. Change it with scripts/set-content-edit.js.
 */
export function requireContentEditor(req, res, next) {
  if (!req.user) return next(httpError(401, 'Authentication required.'));
  if (!canEditCourseContent(req.user)) {
    const error = httpError(403, CONTENT_MANAGED_MESSAGE);
    error.code = 'content_edit_off';
    return next(error);
  }
  return next();
}

/**
 * Students may only read their own records; instructors and admins may read
 * anyone's. Used on the student-scoped query routes.
 */
export function requireSelfOrStaff(getTargetId) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, 'Authentication required.'));
    if (req.user.role !== 'student') return next();
    const target = getTargetId(req);
    /*
     * A student must name themselves. With no target at all, the list handlers
     * apply no student filter and return every student's attempts or progress,
     * so a missing id is refused just like someone else's.
     */
    if (!target || String(target) !== String(req.user._id)) {
      return next(httpError(403, 'You can only access your own records.'));
    }
    return next();
  };
}
