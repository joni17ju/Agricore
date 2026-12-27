/**
 * The yellow "This lesson is live" bar in the lesson editor. It shows only
 * for a lesson that is Published AND that at least one student has progress
 * on. Never on a Draft, never on a lesson no student has used. Closing it
 * hides it for the rest of the session.
 */
export const VERSION_BAR_TEXT = 'This lesson is live. Saving makes a new version. Students keep their scores and progress.';

export function showVersionBar({ canEdit, draftOpen, tab, isPublished, studentCount, hidden }) {
  return Boolean(canEdit && draftOpen && tab === 'content' && isPublished !== false && studentCount > 0 && !hidden);
}
