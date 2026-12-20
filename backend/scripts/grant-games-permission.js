/**
 * Gives the new permission "Edit 4 A's practice types and settings" (content.games) to
 * every instructor whose stored list has "Edit lesson content", so they keep
 * what they can do today.
 *
 *   node scripts/grant-games-permission.js                      dry run
 *   node scripts/grant-games-permission.js --apply              backs up, then writes
 *   node scripts/grant-games-permission.js --restore <backup> [--apply]
 *
 * A second run says "Nothing to change."
 */
import { planGrantGamesKey } from './lib/permissionChangesPlan.js';
import { runPermissionMigration } from './lib/runPermissionMigration.js';

await runPermissionMigration({ plan: planGrantGamesKey, backupPrefix: 'grant-games-permission', scriptName: 'grant-games-permission.js', describe: 'To get the games permission' });
