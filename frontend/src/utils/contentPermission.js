/**
 * May this person edit the shared course content (modules, lessons,
 * missions, themes), see the history and the activity log? Only the
 * administrator (program head). The server checks the same rule before every write.
 */
export const canEditCourseContent = (user) => user?.role === 'admin';

/** Instructors and the administrator manage Course Content (modules, lessons, missions). */
export const canManageCourseContent = (user) => user?.role === 'instructor' || user?.role === 'admin';

/** Only the administrator: permanent delete, game rules, syllabus, restoring other editors' versions. */
export const isAdminUser = (user) => user?.role === 'admin';

export const CONTENT_MANAGED_NOTE = 'You can view this module. Only an instructor or the administrator can change course content.';

/**
 * May this person do one thing (a permission key such as 'content.edit', see
 * backend utils/permissions.js)? The administrator can do everything; an
 * instructor only what the administrator gave them on Manage access. The
 * server checks the same rule on every request; this only hides what would fail.
 */
export const can = (user, key) => {
  if (user?.role === 'admin') return true;
  if (user?.role !== 'instructor') return false;
  return Array.isArray(user.permissions) ? user.permissions.includes(key) : true;
};
