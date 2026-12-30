/**
 * What an instructor may do, one key per action, set by the administrator on
 * Manage instructors > Manage access. The administrator has every key and the
 * admin only items below, which no instructor can be given.
 *
 * An instructor whose account has no list yet (made before this existed, or
 * before the set-instructor-permissions script ran) gets the standard set,
 * which is exactly what every instructor could do before.
 */
export const PERMISSION_GROUPS = Object.freeze([
  {
    key: 'content',
    label: 'Course content',
    items: [
      { key: 'content.view', label: 'View lessons and modules' },
      { key: 'content.edit', label: 'Edit lesson content' },
      { key: 'content.games', label: "Edit 4 A's practice types and settings", help: 'Pick the practice type and change attempts, shuffle, hints and feedback for Activity, Analysis and Application.' },
      { key: 'content.create', label: 'Create modules and lessons' },
      { key: 'content.publish', label: 'Publish and unpublish' },
      { key: 'content.organize', label: 'Reorder and archive' },
      { key: 'content.missions', label: 'Edit mission levels (old editor)' },
      { key: 'editMissionContent', label: 'Edit mission content', help: 'Change the texts, pictures and XP rewards of the mission games. The game rules cannot be changed here.' },
    ],
  },
  {
    key: 'students',
    label: 'Students',
    items: [
      { key: 'students.view', label: 'View roster and progress' },
      { key: 'students.approve', label: 'Approve or reject student requests' },
      { key: 'students.export', label: 'Export CSV' },
      { key: 'students.exportGrades', label: 'Export grades', help: 'Download the gradebook of your own sections as Excel or CSV.' },
      { key: 'students.password', label: 'Manage section password' },
    ],
  },
  {
    key: 'reports',
    label: 'Reports',
    items: [
      { key: 'reports.dashboard', label: 'View dashboard analytics' },
      { key: 'reports.leaderboard', label: 'View leaderboard' },
    ],
  },
]);

/** Shown locked in the panel: only an administrator can do these. */
export const ADMIN_ONLY = Object.freeze([
  'Send a reminder to a student',
  'XP values and the 40 XP cap',
  'The pass mark',
  'Delete for good',
  'Game and XP rules',
  'Batches',
  'Manage instructors and students',
  'System settings',
  'Manage sections',
  'Change roles',
]);

export const PERMISSION_KEYS = Object.freeze(PERMISSION_GROUPS.flatMap((group) => group.items.map((item) => item.key)));

export const PRESETS = Object.freeze({
  standard: { label: 'Standard instructor', keys: PERMISSION_KEYS },
  editor: { label: 'Course editor', keys: ['content.view', 'content.edit', 'content.games', 'content.create', 'content.publish', 'content.organize', 'content.missions', 'editMissionContent', 'students.view', 'students.exportGrades', 'reports.dashboard', 'reports.leaderboard'] },
  readonly: { label: 'Read only', keys: ['content.view', 'students.view', 'reports.dashboard', 'reports.leaderboard'] },
});

/** The set every existing instructor keeps: all they could do before. */
export const DEFAULT_INSTRUCTOR_PERMISSIONS = PRESETS.standard.keys;

/** Only known keys, each once, in the panel's order. */
export function cleanPermissions(raw) {
  const wanted = new Set(Array.isArray(raw) ? raw.map(String) : []);
  return PERMISSION_KEYS.filter((key) => wanted.has(key));
}

/** The preset whose keys match exactly, or 'custom'. */
export function presetOf(keys) {
  const list = cleanPermissions(keys);
  const found = Object.entries(PRESETS).find(([, preset]) => preset.keys.length === list.length && preset.keys.every((key) => list.includes(key)));
  return found ? found[0] : 'custom';
}

/** The keys a user has right now. */
export function permissionsOf(user) {
  if (!user) return [];
  if (user.role === 'admin') return [...PERMISSION_KEYS];
  if (user.role !== 'instructor') return [];
  return Array.isArray(user.permissions) ? cleanPermissions(user.permissions) : [...DEFAULT_INSTRUCTOR_PERMISSIONS];
}

export const hasPermission = (user, key) => permissionsOf(user).includes(key);
