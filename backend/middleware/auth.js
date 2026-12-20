import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { httpError } from '../utils/http.js';
import { hasPermission } from '../utils/permissions.js';

/**
 * JWT payload â€” deliberately small.
 *
 *   { sub: <user _id>, role: <student|instructor|admin> }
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
 * an inbox â€” which is enough to reset a password, but not to act as the user.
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

/** The only routes open while a temporary password is still in use. */
const PASSWORD_CHANGE_OPEN = ['/auth/me', '/auth/change-password'];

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

  // An account made with a temporary password must set its own first.
  if (user.mustChangePassword === true && !PASSWORD_CHANGE_OPEN.some((tail) => req.originalUrl.split('?')[0].endsWith(tail))) {
    const error = httpError(403, 'Please change your temporary password first.');
    error.code = 'password_change_required';
    return next(error);
  }

  req.user = user;
  req.tokenPayload = payload;
  return next();
}

/**
 * Role gate, used after requireAuth:  router.get('/x', requireAuth, requireRole('instructor'), handler)
 * A student's token on an instructor-only route gets 403, not 401 â€” it is a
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

export const CONTENT_MANAGED_MESSAGE = 'You can view this module. Only the administrator can change shared course content.';

/**
 * Course access is now the administrator role: only an admin edits shared
 * content (modules, lessons, missions, school years, game settings).
 * The old canEditCourseContent flag on an instructor is no longer used.
 */
export const canEditCourseContent = (user) => user?.role === 'admin';

/** Administrator only. Used after requireAuth. Instructors and students get 403. */
export function requireAdmin(req, res, next) {
  if (!req.user) return next(httpError(401, 'Authentication required.'));
  if (req.user.role !== 'admin') return next(httpError(403, 'Only the administrator can do this.'));
  return next();
}

/**
 * Shared course content (modules, lessons, missions, themes): used after
 * requireRole('admin'). Kept as its own gate so a route reads clearly.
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
 * Course Content (modules, lessons, missions, history, archive): instructor
 * or admin. Permanent delete, game rules and the syllabus stay admin only.
 */
export function requireContentManager(req, res, next) {
  if (!req.user) return next(httpError(401, 'Authentication required.'));
  if (req.user.role !== 'instructor' && req.user.role !== 'admin') {
    return next(httpError(403, 'Only an instructor or the administrator can manage course content.'));
  }
  return next();
}

/**
 * Students may only read their own records; instructors may read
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

/**
 * Per instructor permission gate (utils/permissions.js), used after requireAuth
 * on every route an instructor can reach. It only limits instructors: students
 * and the administrator pass to the route's own role checks. The user is read
 * fresh on each request, so a change takes effect on the next request.
 */
export function requirePermission(key) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, 'Authentication required.'));
    if (req.user.role !== 'instructor' || hasPermission(req.user, key)) return next();
    const error = httpError(403, 'You do not have access to this. Ask the administrator.');
    error.code = 'permission_denied';
    error.permission = key;
    return next(error);
  };
}

/** Passes when the instructor has at least one of the keys (the controller then checks the exact part). */
export function requireAnyPermission(...keys) {
  return (req, res, next) => {
    if (!req.user) return next(httpError(401, 'Authentication required.'));
    if (req.user.role !== 'instructor' || keys.some((key) => hasPermission(req.user, key))) return next();
    const error = httpError(403, 'You do not have access to this. Ask the administrator.');
    error.code = 'permission_denied';
    return next(error);
  };
}

/** Like requirePermission, but your own account is always yours to read and change. */
export function requirePermissionUnlessSelf(key, getTargetId) {
  const gate = requirePermission(key);
  return (req, res, next) => (req.user && String(getTargetId(req) ?? '') === String(req.user._id) ? next() : gate(req, res, next));
}
