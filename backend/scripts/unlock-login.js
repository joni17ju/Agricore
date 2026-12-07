/**
 * Unlock sign-in for an account that hit the login lockout.
 *
 *   npm run unlock-login -- juan.delacruz@dorsu.edu.ph
 *   npm run unlock-login -- --all
 *
 * The lockout counters live in the API server's memory (utils/loginGuard.js),
 * not in the database, so a script cannot clear them from outside. This
 * prints what to do instead. With an email it also looks the account up (read
 * only) to say whether DEMO_SKIP_LOGIN_LIMIT would cover it. It never prints
 * passwords, hashes or other secrets, and it changes nothing.
 */
import 'dotenv/config';
import { LOGIN_LIMITS, accountKeyOf, demoSkipEnabled } from '../utils/loginGuard.js';

const args = process.argv.slice(2);
const all = args.includes('--all');
const email = args.find((a) => !a.startsWith('--'));

if (!all && !email) {
  console.log('Usage: npm run unlock-login -- <email or school ID>   or   npm run unlock-login -- --all');
  process.exit(1);
}

const pauseMinutes = LOGIN_LIMITS.pauseMs / 60000;
console.log('The login lockout is kept in the API server\'s memory, not in the database.');
console.log(`A locked account unlocks by itself after ${pauseMinutes} minutes. To unlock ${all ? 'every account' : 'it'} right away:`);
console.log('  1. On Render, open the agricore-api service and choose Manual Deploy > Restart service');
console.log('     (or restart your local API server). A restart clears every lockout.');
console.log('  2. Sign in again with the right password. A successful sign-in clears that account\'s count.');
console.log('For user testing with seed or demo accounts, set DEMO_SKIP_LOGIN_LIMIT=true on Render');
console.log('(it never affects real accounts), and set it back to false before real classes begin.');
console.log(`DEMO_SKIP_LOGIN_LIMIT is ${demoSkipEnabled() ? 'ON' : 'off'} in this environment.`);

if (email && process.env.MONGODB_URI) {
  const { default: mongoose } = await import('mongoose');
  const { User } = await import('../models/index.js');
  const { buildIdentifierQuery } = await import('../utils/identifiers.js');
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const user = await User.findOne(buildIdentifierQuery(accountKeyOf(email))).select('isSeedData status').lean();
    if (!user) console.log(`\nNo account matches "${email}". Check the spelling of the email or school ID.`);
    else console.log(`\nThe account exists (status: ${user.status}). ${user.isSeedData ? 'It is a seed/demo account, so DEMO_SKIP_LOGIN_LIMIT=true covers it.' : 'It is a real account, so DEMO_SKIP_LOGIN_LIMIT does not cover it.'}`);
  } catch {
    console.log('\n(Could not reach the database to look the account up.)');
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}
