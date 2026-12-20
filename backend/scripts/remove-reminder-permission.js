/**
 * Takes the old "Send reminders" key out of stored instructor permission lists
 * (sending a reminder is now for the administrator only).
 *
 *   node scripts/remove-reminder-permission.js                      dry run
 *   node scripts/remove-reminder-permission.js --apply              backs up, then writes
 *   node scripts/remove-reminder-permission.js --restore <backup> [--apply]
 *
 * A second run says "Nothing to change." The server ignores removed keys anyway.
 */
import { planRemoveReminderKey } from './lib/permissionChangesPlan.js';
import { runPermissionMigration } from './lib/runPermissionMigration.js';

await runPermissionMigration({ plan: planRemoveReminderKey, backupPrefix: 'remove-reminder-permission', scriptName: 'remove-reminder-permission.js', describe: 'With the old key' });
