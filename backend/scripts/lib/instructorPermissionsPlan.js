import { DEFAULT_INSTRUCTOR_PERMISSIONS } from '../../utils/permissions.js';

/**
 * Instructors with no permission list get the standard set (everything they
 * could already do). An instructor who already has a list is never changed.
 */
export function planInstructorPermissions(users) {
  return users
    .filter((u) => u.role === 'instructor' && !Array.isArray(u.permissions))
    .map((u) => ({ _id: String(u._id), email: u.email, status: u.status, set: { permissions: [...DEFAULT_INSTRUCTOR_PERMISSIONS] } }));
}

/** Putting a backup back: the listed accounts lose the list again (as before the script). */
export function restorePermissionWrites(backup) {
  return (backup?.changes ?? []).map((c) => ({ _id: c._id, update: { $unset: { permissions: 1 } } }));
}

/** Only the live AgriCore database, or a local one for tests. */
export function databaseAllowed(uri, dbName) {
  const host = new URL(String(uri).replace(/^mongodb(\+srv)?:\/\//, 'http://').replace(/\/\/[^@/]*@/, '//')).hostname;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  return host === 'cluster0.yr9hbuy.mongodb.net' && dbName === 'agricore_db';
}
