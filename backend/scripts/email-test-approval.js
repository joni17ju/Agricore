/**
 * Sends ONE approval email, with sample data, to the address you give, through
 * the real email provider (Brevo). Only for checking how it looks in a real
 * inbox. Run it by hand; it is never run by the tests or on deploy.
 *
 *   npm run email:test-approval -- you@your-school.edu.ph      (from backend/)
 *
 * Needs BREVO_API_KEY and MAIL_FROM_EMAIL (backend/.env, or the environment).
 * The database is not used and no account is changed.
 */
import 'dotenv/config';
import { approvalEmail } from '../mail/approvalEmail.js';
import { siteUrlFrom } from '../mail/layout.js';
import { isEmailConfigured, sendEmail } from '../mail/send.js';
import { isDeliverableAddress } from '../utils/approvalEmail.js';

const to = String(process.argv[2] ?? '').trim();

if (!to) {
  console.log('Give the address to send the test email to:');
  console.log('  npm run email:test-approval -- you@your-school.edu.ph');
  process.exit(1);
}
if (!isDeliverableAddress(to)) {
  console.log(`"${to}" cannot receive email (it is not an address, or it uses a domain kept for examples and tests).`);
  console.log('Use your own real address.');
  process.exit(1);
}
if (!isEmailConfigured()) {
  console.log('Email is not set up here, so nothing was sent.');
  console.log('Set these two values in backend/.env (or in the environment), then run this again:');
  console.log('  BREVO_API_KEY     an API key from Brevo (SMTP & API > API keys)');
  console.log('  MAIL_FROM_EMAIL   the sender address you verified in Brevo');
  console.log('The same two values must be set on Render for real approval emails.');
  process.exit(1);
}

const mail = approvalEmail({ firstName: 'Rosa', instructorName: 'Prof. Ana Reyes', sectionName: 'BSA 1-A', siteUrl: siteUrlFrom() });
try {
  const { messageId } = await sendEmail({ to, fromName: 'AgriCore', ...mail });
  console.log(`Sent the test approval email. Brevo message id: ${messageId ?? 'none given'}`);
  console.log('It may take a minute to arrive. Check the spam folder too.');
} catch (error) {
  console.log(`Not sent: ${error.message}`);
  process.exitCode = 1;
}
