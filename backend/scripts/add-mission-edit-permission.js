/**
 * Gives the new permission "Edit mission content" (editMissionContent) to every instructor whose
 * current preset is Standard instructor or Course editor, so they keep the same preset.
 * Read only and Custom instructors are not changed. Instructors without a stored list already
 * get the standard set, which has the key.
 *
 *   node scripts/add-mission-edit-permission.js                      dry run
 *   node scripts/add-mission-edit-permission.js --apply              backs up to backups/, then writes
 *   node scripts/add-mission-edit-permission.js --restore <backup> [--apply]
 *
 * A second run says "Nothing to change."
 */
import { planGrantMissionContentKey } from './lib/permissionChangesPlan.js';
import { runPermissionMigration } from './lib/runPermissionMigration.js';

await runPermissionMigration({ plan: planGrantMissionContentKey, backupPrefix: 'add-mission-edit-permission', scriptName: 'add-mission-edit-permission.js', describe: 'To get the Edit mission content permission' });
