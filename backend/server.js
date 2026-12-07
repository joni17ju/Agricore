import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { LOGIN_LIMITS, demoSkipEnabled } from './utils/loginGuard.js';

const PORT = process.env.PORT ?? 5000;
const app = createApp();

const connected = await connectDatabase();

app.listen(PORT, () => {
  console.log(`[api] listening on http://localhost:${PORT}`);
  console.log(`[api] CORS origins: ${app.locals.allowedOrigins.join(', ')}`);
  console.log(`[api] health check: http://localhost:${PORT}/api/health`);
  console.log(`[api] login lockout: ${LOGIN_LIMITS.perAccount} failed tries per account and address, ${LOGIN_LIMITS.perAddress} per address, in ${LOGIN_LIMITS.windowMs / 60000} minutes`);
  if (demoSkipEnabled()) console.warn('[api] WARNING: DEMO_SKIP_LOGIN_LIMIT=true. Seed and demo accounts skip the login lockout (real accounts do not). Set it back to false before real classes begin.');
  if (!connected) console.warn('[api] running without a database connection — /api/health will report "degraded".');
});
