import fs from 'node:fs';
import path from 'node:path';

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const MIGRATED_FIELDS = new Set(['role', 'isAdmin', 'canEditCourseContent']);

function validateBackupItem(item) {
  for (const key of Object.keys(item.before ?? {})) {
    if (!MIGRATED_FIELDS.has(key)) throw new Error('Course access backup contains an unsupported field.');
  }
  for (const key of Object.keys(item.set ?? {})) {
    if (!MIGRATED_FIELDS.has(key)) throw new Error('Course access backup contains an unsupported field.');
  }
  if ((item.unset ?? []).some((key) => !MIGRATED_FIELDS.has(key))) {
    throw new Error('Course access backup contains an unsupported field.');
  }
}
const beforeValues = (user, fields) => Object.fromEntries(fields.map((key) => [key, {
  exists: own(user, key),
  value: own(user, key) ? user[key] : null,
}]));

function effectiveAfter(user, change) {
  const after = { ...user };
  if (change) {
    if (change.set.role) after.role = change.set.role;
    if (change.set.canEditCourseContent === true) after.canEditCourseContent = true;
    if (change.unset.includes('isAdmin')) delete after.isAdmin;
  }
  return after;
}

/** Plans the legacy admin conversion without reading or writing secrets. */
export function planCourseAccessMigration(users) {
  const changes = [];
  for (const user of users) {
    const adminRole = user.role === 'admin';
    const adminFlag = user.isAdmin === true;
    const removeFlag = own(user, 'isAdmin');
    if (!['student', 'instructor', 'admin'].includes(user.role)) {
      throw new Error(`Refusing to migrate unsupported role on account ${String(user._id)}.`);
    }
    if (!adminRole && !adminFlag && !removeFlag) continue;

    if (adminFlag && user.role === 'student') {
      throw new Error(`Refusing to migrate student account ${String(user._id)} with an administrator flag.`);
    }
    if (adminFlag && user.role !== 'instructor' && !adminRole) {
      throw new Error(`Refusing to migrate unsupported role on account ${String(user._id)}.`);
    }

    const set = {};
    const unset = [];
    if (adminRole) set.role = 'instructor';
    if (adminRole || adminFlag) set.canEditCourseContent = true;
    if (removeFlag) unset.push('isAdmin');

    changes.push({
      _id: user._id,
      label: String(user._id).slice(-8),
      reason: adminRole ? 'legacy administrator role' : adminFlag ? 'administrator flag' : 'obsolete false administrator flag',
      set,
      unset,
      before: beforeValues(user, [...Object.keys(set), ...unset]),
      after: {
        role: set.role ?? user.role,
        canEditCourseContent: set.canEditCourseContent ?? user.canEditCourseContent,
      },
      status: user.status,
    });
  }

  const changeById = new Map(changes.map((change) => [String(change._id), change]));
  const activeCourseAccess = users
    .map((user) => effectiveAfter(user, changeById.get(String(user._id))))
    .filter((user) => user.role === 'instructor' && user.status === 'active' && user.canEditCourseContent === true).length;
  const promoted = changes.filter((change) => change.set.role || change.set.canEditCourseContent).length;
  return { changes, promoted, removedFlags: changes.filter((change) => change.unset.includes('isAdmin')).length, activeCourseAccess };
}

export function assertCourseAccessMigrationSafe(plan) {
  if (plan.activeCourseAccess < 1) {
    throw new Error('Refusing to apply because it would leave zero active instructors with Course access.');
  }
}

export function writeCourseAccessBackup(plan, directory) {
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, `course-access-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ createdAt: new Date(), changes: plan.changes }, null, 2));
  return file;
}

/** Applies only the listed fields and only while their before-state still matches. */
export async function applyCourseAccessMigration(collection, plan) {
  let changed = 0;
  for (const item of plan.changes) {
    const filter = { _id: item._id };
    for (const [key, state] of Object.entries(item.before)) {
      filter[key] = state.exists ? state.value : { $exists: false };
    }
    const update = {};
    if (Object.keys(item.set).length) update.$set = item.set;
    if (item.unset.length) update.$unset = Object.fromEntries(item.unset.map((key) => [key, 1]));
    const result = await collection.updateOne(filter, update);
    changed += result.modifiedCount ?? 0;
  }
  return changed;
}

/** Restores only the migration-owned fields when they still have migrated values. */
export async function restoreCourseAccessMigration(collection, backup) {
  let restored = 0;
  for (const item of backup.changes ?? []) {
    validateBackupItem(item);
    const filter = { _id: item._id };
    for (const key of Object.keys(item.before ?? {})) {
      if (item.unset?.includes(key)) filter[key] = { $exists: false };
      else if (Object.hasOwn(item.set ?? {}, key)) filter[key] = item.set[key];
      else filter[key] = { $exists: false };
    }
    const $set = {};
    const $unset = {};
    for (const [key, state] of Object.entries(item.before ?? {})) {
      if (state.exists) $set[key] = state.value;
      else $unset[key] = 1;
    }
    const update = {};
    if (Object.keys($set).length) update.$set = $set;
    if (Object.keys($unset).length) update.$unset = $unset;
    const result = await collection.updateOne(filter, update);
    restored += result.modifiedCount ?? 0;
  }
  return restored;
}

export function planCourseAccessRestore(users, backup) {
  for (const change of backup.changes ?? []) validateBackupItem(change);
  const byId = new Map((backup.changes ?? []).map((change) => [String(change._id), change]));
  const activeCourseAccess = users.filter((user) => {
    const change = byId.get(String(user._id));
    if (!change) return user.role === 'instructor' && user.status === 'active' && user.canEditCourseContent === true;
    const stillMigrated = Object.entries(change.set ?? {}).every(([key, value]) => user[key] === value)
      && (change.unset ?? []).every((key) => !own(user, key));
    if (!stillMigrated) return user.role === 'instructor' && user.status === 'active' && user.canEditCourseContent === true;
    const restored = { ...user };
    for (const [key, state] of Object.entries(change.before ?? {})) {
      if (state.exists) restored[key] = state.value;
      else delete restored[key];
    }
    return restored.role === 'instructor' && restored.status === 'active' && restored.canEditCourseContent === true;
  }).length;
  return { changes: backup.changes ?? [], activeCourseAccess };
}
