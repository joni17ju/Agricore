/**
 * May this instructor edit the shared course content (modules, lessons,
 * missions, themes)? A missing value means yes (accounts from before the
 * setting). The server checks the same rule and answers 403 otherwise.
 */
export const canEditCourseContent = (user) => user?.role === 'instructor' && user.canEditCourseContent !== false;

export const CONTENT_MANAGED_NOTE = 'Course content is managed by the course owner.';
