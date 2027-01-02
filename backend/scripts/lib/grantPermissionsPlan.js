import { PERMISSION_KEYS, cleanPermissions, permissionsOf } from '../../utils/permissions.js';

/** c.reyes@school.edu.ph becomes c.r***@school.edu.ph; a short name shows its first letter only. */
export function shortEmail(email) {
  const [local = '', domain = ''] = String(email ?? '').split('@');
  if (!domain) return '***';
  return `${local.slice(0, local.length > 4 ? 3 : 1)}***@${domain}`;
}

/** The keys of --keys, each once, and the ones the app does not know. */
export function readKeys(text) {
  const asked = [...new Set(String(text ?? '').split(',').map((key) => key.trim()).filter(Boolean))];
  return { keys: asked.filter((key) => PERMISSION_KEYS.includes(key)), unknown: asked.filter((key) => !PERMISSION_KEYS.includes(key)) };
}

/** What the account gets. An account without a stored list has the standard set, so it starts from that. */
export function planGrant(user, keys) {
  const now = permissionsOf(user);
  const added = keys.filter((key) => !now.includes(key));
  // Keys from an older version of the app stay in the stored list.
  const stored = Array.isArray(user.permissions) ? user.permissions : now;
  return { added, before: Array.isArray(user.permissions) ? user.permissions : null, after: added.length ? [...stored, ...added] : stored };
}

const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

/** Putting a backup back. If the list was changed since, only the keys the script gave are taken out. */
export function planUndo(user, row) {
  const now = Array.isArray(user.permissions) ? user.permissions : null;
  if (now === null ? row.before === null : row.before !== null && same(now, row.before)) return null;
  if (now && same(now, row.after)) return { permissions: row.before, changedSince: false };
  const left = (now ?? []).filter((key) => !row.added.includes(key));
  return now && left.length !== now.length ? { permissions: left, changedSince: true } : null;
}

export const labelsOf = (keys) => cleanPermissions(keys).join(', ');
