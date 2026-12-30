import { presetOf } from '../../utils/permissions.js';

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

/**
 * Gives "Export grades" to every instructor whose list is the Standard instructor or Course
 * editor preset from before the key existed (adding the key makes it that preset exactly).
 * Read only and Custom lists are left alone.
 */
export function planGrantExportGradesKey(users) {
  const KEY = 'students.exportGrades';
  return users.filter((u) => u.role === 'instructor' && has(u) && !u.permissions.includes(KEY) && ['standard', 'editor'].includes(presetOf([...u.permissions, KEY])))
    .map((u) => row(u, [...u.permissions, KEY]));
}

/**
 * Gives "Edit mission content" to every instructor whose list is the Standard instructor or
 * Course editor preset from before the key existed. Those presets had the old key
 * content.missions; a list without it was a Custom choice of the administrator and stays as it is.
 */
export function planGrantMissionContentKey(users) {
  const KEY = 'editMissionContent';
  return users.filter((u) => u.role === 'instructor' && has(u) && !u.permissions.includes(KEY) && u.permissions.includes('content.missions') && ['standard', 'editor'].includes(presetOf([...u.permissions, KEY])))
    .map((u) => row(u, [...u.permissions, KEY]));
}
