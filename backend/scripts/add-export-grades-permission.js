/**
 * Gives the new permission "Export grades" (students.exportGrades) to every instructor whose
 * current preset is Standard instructor or Course editor, so they keep the same preset.
 * Read only and Custom instructors are not changed. Instructors without a stored list already
 * get the standard set, which has the key.
 *
 *   node scripts/add-export-grades-permission.js                      dry run
 *   node scripts/add-export-grades-permission.js --apply              backs up to backups/, then writes
 *   node scripts/add-export-grades-permission.js --restore <backup> [--apply]
 *
 * A second run says "Nothing to change."
 */
import { planGrantExportGradesKey } from './lib/permissionChangesPlan.js';
import { runPermissionMigration } from './lib/runPermissionMigration.js';

await runPermissionMigration({ plan: planGrantExportGradesKey, backupPrefix: 'add-export-grades-permission', scriptName: 'add-export-grades-permission.js', describe: 'To get the Export grades permission' });
