const has = (u) => Array.isArray(u.permissions);
const row = (u, permissions) => ({ _id: String(u._id), email: u.email, status: u.status, before: u.permissions, set: { permissions } });

/** Takes the removed "Send reminders" key out of stored lists. */
export function planRemoveReminderKey(users) {
  return users.filter((u) => u.role === 'instructor' && has(u) && u.permissions.includes('students.remind'))
    .map((u) => row(u, u.permissions.filter((key) => key !== 'students.remind')));
}

/** Gives "Edit 4 A's practice types and settings" to everyone who can edit lesson content. */
export function planGrantGamesKey(users) {
  return users.filter((u) => u.role === 'instructor' && has(u) && u.permissions.includes('content.edit') && !u.permissions.includes('content.games'))
    .map((u) => row(u, [...u.permissions, 'content.games']));
}
