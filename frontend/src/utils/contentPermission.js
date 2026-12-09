/**
 * May this instructor edit the shared course content (modules, lessons,
 * missions, themes), see the history and the activity log? A missing value
 * means yes (accounts from before the setting); the admin always may. The
 * server checks the same rule and answers 403 otherwise.
 */
export const canEditCourseContent = (user) => user?.role === 'instructor' && (user.isAdmin === true || user.canEditCourseContent !== false);

/** The course administrator (an instructor with isAdmin). */
export const isAdmin = (user) => user?.role === 'instructor' && user.isAdmin === true;

export const CONTENT_MANAGED_NOTE = 'You can view this module. Ask an admin for edit access.';
