import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const BACKUP_DIR = path.resolve(here, '../../backups');

const PROJECTION = { _id: 1, role: 1, status: 1, email: 1, emailVerified: 1, canEditCourseContent: 1, isAdmin: 1, mustChangePassword: 1 };
export const ROLES_PROJECTION = PROJECTION;

/** Masks an email for the screen: m***@dorsu.edu.ph. The full address is never printed. */
export const maskEmail = (email) => String(email ?? '').replace(/^(.).*(@.*)$/, '$1***$2');

/**
 * What the role migration would do, from a snapshot of the users.
 * Nothing is deleted. The old Course access flag stays where it is (unused).
 * An account becomes admin only when the person running the script names its email.
 */
export function planRolesMigration(users, adminEmail = null) {
  const email = String(adminEmail ?? '').trim().toLowerCase();
  const plan = { changes: [], notes: [], admins: users.filter((u) => u.role === 'admin' && u.status === 'active').length, courseAccessInstructors: 0, legacyFlags: 0, problems: [] };
  plan.courseAccessInstructors = users.filter((u) => u.role === 'instructor' && u.canEditCourseContent === true && u.status === 'active').length;
  plan.legacyFlags = users.filter((u) => u.isAdmin !== undefined).length;
  if (!email) return plan;
  const target = users.find((u) => String(u.email ?? '').toLowerCase() === email);
  if (!target) {
    plan.problems.push('No account has that email, so nobody was changed.');
  } else if (target.role === 'admin') {
    // Already done: nothing to change.
  } else if (target.role !== 'instructor') {
    plan.problems.push('That account is not an instructor, so it was not changed. Only an instructor account can become the administrator.');
  } else if (target.status !== 'active' || target.emailVerified === false) {
    plan.problems.push('That instructor account is not active with a confirmed email, so it was not changed.');
  } else {
    plan.changes.push({ _id: target._id, label: maskEmail(target.email), before: { role: target.role }, set: { role: 'admin' } });
  }
  return plan;
}

export function writeRolesBackup(changes, extra = {}) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `roles-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  // Only ids and the old role: no emails, no hashes.
  const body = { createdAt: new Date().toISOString(), changes: changes.map((c) => ({ _id: String(c._id), before: c.before })), ...extra };
  fs.writeFileSync(file, JSON.stringify(body, null, 2));
  return file;
}

export async function applyRolesMigration(users, plan) {
  let changed = 0;
  for (const change of plan.changes) {
    const done = await users.updateOne({ _id: change._id, role: change.before.role }, { $set: change.set });
    changed += done.modifiedCount;
  }
  return changed;
}

/** Puts the old roles back from a backup file. An account that is the last active admin is never demoted by accident. */
export async function restoreRolesBackup(users, backup, ObjectId) {
  let restored = 0;
  for (const item of backup.changes ?? []) {
    const done = await users.updateOne({ _id: new ObjectId(item._id) }, { $set: { role: item.before.role } });
    restored += done.modifiedCount;
  }
  return restored;
}

/** Host and database name for the screen, without credentials. */
export function describeDatabase(uri, name) {
  let host = 'unknown';
  try {
    host = new URL(String(uri).replace(/^mongodb(\+srv)?:\/\//, 'http://')).hostname;
  } catch { /* leave unknown */ }
  return { host, name };
}
