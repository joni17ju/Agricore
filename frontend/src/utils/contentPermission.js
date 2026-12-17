/**
 * May this person edit the shared course content (modules, lessons,
 * missions, themes), see the history and the activity log? Only the
 * administrator (program head). The server checks the same rule before every write.
 */
export const canEditCourseContent = (user) => user?.role === 'admin';

export const CONTENT_MANAGED_NOTE = 'You can view this module. Only the administrator can change shared course content.';
