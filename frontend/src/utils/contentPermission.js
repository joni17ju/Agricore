/**
 * May this instructor edit the shared course content (modules, lessons,
 * missions, themes), see the history and the activity log? The permission is
 * explicit and the server checks the same rule before every write.
 */
export const canEditCourseContent = (user) => user?.role === 'instructor' && user.canEditCourseContent === true;

export const CONTENT_MANAGED_NOTE = 'You can view this module. Ask an instructor with Course access for edit access.';
