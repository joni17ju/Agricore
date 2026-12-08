import { User } from '../models/index.js';

/**
 * The names shown for "created by" and "last edited by" (instructor side only).
 *
 *   the account still exists   its current name ("Maria Santos")
 *   the account was removed    the name saved at the time of the action
 *   no name was ever saved     "Former user"
 *   no account (scripts, the original content)   the saved name, "System"
 *
 * Only names and a role are returned: never an email, school ID or other data.
 */
export const FORMER_USER = 'Former user';

const fullName = (u) => `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
export const roleOf = (u) => (u ? (u.isAdmin ? 'admin' : u.role === 'student' ? 'student' : 'instructor') : 'system');

/** Loads the accounts behind a list of ids: Map(id -> { name, role }). */
export async function accountsById(ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const users = await User.find({ _id: { $in: unique } }).select('firstName lastName role isAdmin').lean();
  return new Map(users.map((u) => [String(u._id), { name: fullName(u) || FORMER_USER, role: roleOf(u) }]));
}

/** The shown name for one id and its saved name (null when nothing is known yet). */
export function shownName(id, savedName, accounts) {
  if (id) return accounts.get(String(id))?.name ?? (savedName || FORMER_USER);
  return savedName || null;
}

/**
 * Lessons or modules (plain objects with the editor fields selected) with the
 * names resolved. The ids stay, the names are replaced by the shown names.
 */
export async function withEditorNames(items) {
  const list = Array.isArray(items) ? items : [items];
  const accounts = await accountsById(list.flatMap((i) => [i?.createdBy, i?.updatedBy]));
  const out = list.map((item) => (item ? {
    ...item,
    createdByName: shownName(item.createdBy, item.createdByName, accounts),
    updatedByName: shownName(item.updatedBy, item.updatedByName, accounts),
  } : item));
  return Array.isArray(items) ? out : out[0];
}

/** Rows with a person id and a saved name (versions, the log): the shown name and a role badge. */
export async function withActorNames(rows, { idKey, nameKey, roleKey = null }) {
  const accounts = await accountsById(rows.map((r) => r[idKey]));
  return rows.map((r) => {
    const account = r[idKey] ? accounts.get(String(r[idKey])) : null;
    const role = r[idKey] ? (account?.role ?? (roleKey ? r[roleKey] : null) ?? 'instructor') : 'system';
    return { ...r, [nameKey]: shownName(r[idKey], r[nameKey], accounts) ?? 'System', role: role === 'user' ? 'instructor' : role };
  });
}
