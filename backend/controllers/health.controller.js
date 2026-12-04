import { databaseStatus } from '../config/db.js';

/** When this server process started (to tell a fresh deploy from an old instance). */
const STARTED_AT = new Date().toISOString();

/**
 * Which code is running: the commit Render builds from (RENDER_GIT_COMMIT,
 * set by Render on every deploy), or GIT_COMMIT / SOURCE_COMMIT when another
 * host or a build step provides it. Nothing secret: a public commit id, the
 * branch, the Node version and the start time.
 */
function runningVersion() {
  const commit = process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || process.env.SOURCE_COMMIT || null;
  return {
    commit: commit ? String(commit).slice(0, 40) : null,
    branch: process.env.RENDER_GIT_BRANCH || process.env.GIT_BRANCH || null,
    node: process.version,
    startedAt: STARTED_AT,
  };
}

/**
 * GET /api/health
 * Reports both that the server is up and whether Mongoose is actually
 * connected, so a deploy can be checked without hitting a data route; and
 * which version is running (see `npm run check:live-version`).
 */
export function getHealth(req, res) {
  const database = databaseStatus();
  res.status(database === 'connected' ? 200 : 503).json({
    status: database === 'connected' ? 'ok' : 'degraded',
    service: 'agricore-api',
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    version: runningVersion(),
  });
}
