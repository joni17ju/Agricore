import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { LOGIN_LIMITS, demoSkipEnabled } from './utils/loginGuard.js';
import { startUnverifiedCleanup } from './utils/unverifiedCleanup.js';
import { canDeliverCodes, defaultContentEdit, devCodeLogging, instructorDomainsFrom } from './utils/instructorVerification.js';

const PORT = process.env.PORT ?? 5000;
const app = createApp();

const connected = await connectDatabase();
// Teacher accounts that never typed their email code are removed after 24 hours.
if (connected) startUnverifiedCleanup();

app.listen(PORT, () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
  console.log(`[api] CORS origins: ${app.locals.allowedOrigins.join(', ')}`);
  console.log(`[api] health check: http://localhost:${PORT}/api/health`);
  console.log(`[api] login lockout: ${LOGIN_LIMITS.perAccount} failed tries per account and address, ${LOGIN_LIMITS.perAddress} per address, in ${LOGIN_LIMITS.windowMs / 60000} minutes`);
  if (demoSkipEnabled()) console.warn('[api] WARNING: DEMO_SKIP_LOGIN_LIMIT=true. Seed and demo accounts skip the login lockout (real accounts do not). Set it back to false before real classes begin.');
  const domains = instructorDomainsFrom();
  console.log(`[api] instructor sign up: email code ${canDeliverCodes() ? 'on' : 'OFF (email not set up)'}${devCodeLogging() ? ', codes printed in this log (development)' : ''}; new teachers edit course content: ${defaultContentEdit() ? 'yes' : 'no'}; email domains: ${domains.length ? domains.join(', ') : 'any'}`);
  if (!connected) console.warn('[api] running without a database connection — /api/health will report "degraded".');
});
