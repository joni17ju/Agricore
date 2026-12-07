/**
 * The plan for scripts/install-instructor-verification.js, kept pure so it
 * can be tested. Only instructors are looked at; students are never touched.
 *
 *   - an active instructor gets emailVerified true, and canEditCourseContent
 *     true when it has no value yet (an explicit false is kept);
 *   - a pending instructor gets emailVerified false and keeps everything else
 *     (password, first section request): at the next login they see the code
 *     screen and can ask for a code;
 *   - inactive instructors are left as they are.
 */
const has = (doc, key) => Object.prototype.hasOwnProperty.call(doc, key) && doc[key] !== undefined && doc[key] !== null;

export function planInstructorVerification(users) {
  const changes = [];
  for (const u of users) {
    if (u.role !== 'instructor') continue;
    const set = {};
    if (u.status === 'active') {
      if (u.emailVerified !== true) set.emailVerified = true;
      if (!has(u, 'canEditCourseContent')) set.canEditCourseContent = true;
    } else if (u.status === 'pending') {
      if (u.emailVerified !== false) set.emailVerified = false;
    }
    if (Object.keys(set).length) {
      changes.push({
        _id: u._id,
        email: u.email,
        status: u.status,
        set,
        // What to put back on --restore: the old value, or "remove" when there was none.
        before: Object.fromEntries(Object.keys(set).map((k) => [k, has(u, k) ? u[k] : null])),
      });
    }
  }
  return changes;
}

/** The writes that put a backup back: $set old values, $unset the ones that were missing. */
export function restoreWrites(backup) {
  return (backup.changes ?? []).map((c) => {
    const $set = {};
    const $unset = {};
    for (const [k, v] of Object.entries(c.before ?? {})) {
      if (v === null) $unset[k] = 1;
      else $set[k] = v;
    }
    return { _id: c._id, update: { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) } };
  });
}
