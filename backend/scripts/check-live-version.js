/**
 * Is the live API running the latest code on GitHub?
 *
 *   npm run check:live-version                 (from backend/)
 *   npm run check:live-version -- --wait 15    poll every minute for up to 15 minutes
 *   LIVE_API_URL=https://other.onrender.com/api npm run check:live-version
 *
 * Read-only: it calls the live GET /api/health (no login), fetches origin/main
 * and compares with the latest commit that changed backend/ (Render rebuilds
 * the API only for those when its Root Directory is backend). The health endpoint
 * reports the commit Render built (RENDER_GIT_COMMIT). A server older than
 * that field is recognised by which routes answer (401 = the route exists,
 * 404 = it does not): see ROUTE_MARKERS.
 *
 * Exit code: 0 up to date, 1 behind (or unknown), 2 the API could not be reached.
 */
import { execFileSync } from 'node:child_process';

const API = (process.env.LIVE_API_URL || 'https://agricore-api.onrender.com/api').replace(/\/$/, '');
const BRANCH = process.env.LIVE_BRANCH || 'main';
const waitArg = process.argv.indexOf('--wait');
const WAIT_MINUTES = waitArg > -1 ? Number(process.argv[waitArg + 1]) || 15 : 0;
const NIL = '000000000000000000000000';

/** Routes added by a known commit, newest first: the first that exists says which version runs. */
const ROUTE_MARKERS = [
  { commit: '853cc36', what: 'Plant Clinic result (GET .../clinic/result)', method: 'GET', path: `/missionAttempts/${NIL}/clinic/result` },
  { commit: '510a3a3', what: 'Plant Clinic page submit (POST .../clinic/page)', method: 'POST', path: `/missionAttempts/${NIL}/clinic/page` },
  { commit: '2b0e2be', what: 'Pest Dex (GET /pestDex)', method: 'GET', path: '/pestDex' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (sha) => (sha ? String(sha).slice(0, 7) : '—');

/** The newest commit on origin/<branch> that changed backend/ (what the API should run), and the branch head. */
function latestCommit() {
  execFileSync('git', ['fetch', '--quiet', 'origin', BRANCH], { stdio: 'ignore' });
  const head = execFileSync('git', ['rev-parse', `origin/${BRANCH}`], { encoding: 'utf8' }).trim();
  const backend = execFileSync('git', ['log', '-1', '--format=%H', `origin/${BRANCH}`, '--', ':/backend'], { encoding: 'utf8' }).trim();
  if (!/^[0-9a-f]{40}$/.test(head)) throw new Error(`no commit for origin/${BRANCH}`);
  return { head, backend: /^[0-9a-f]{40}$/.test(backend) ? backend : head };
}

/** Whether `older` is an ancestor of `newer` in the local clone (null when the local clone does not know them). */
function isAncestor(older, newer) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', older, newer], { stdio: 'ignore' });
    return true;
  } catch (error) {
    return error.status === 1 ? false : null;
  }
}

async function call(method, path) {
  const res = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined, signal: AbortSignal.timeout(90000) });
  let body = null;
  try {
    body = await res.json();
  } catch {
    // Not JSON.
  }
  return { status: res.status, body };
}

async function checkOnce(latest) {
  const health = await call('GET', '/health');
  const v = health.body?.version ?? null;
  console.log(`Live API:      ${API}`);
  console.log(`Health:        HTTP ${health.status}, ${health.body?.status ?? '?'}, database ${health.body?.database ?? '?'}, up ${health.body?.uptimeSeconds ?? '?'} s`);
  console.log(`origin/${BRANCH}:   ${short(latest.head)}${latest.backend !== latest.head ? ` (latest backend change: ${short(latest.backend)})` : ''}`);
  if (v?.commit) {
    console.log(`Live commit:   ${short(v.commit)}${v.branch ? ` (${v.branch})` : ''}, Node ${v.node}, started ${v.startedAt}`);
    // Up to date when it runs the branch head, or anything that already includes the latest backend change.
    if (v.commit === latest.head || isAncestor(latest.backend, v.commit) === true) {
      console.log(`Result:        UP TO DATE: the live server runs ${v.commit === latest.head ? 'the latest commit' : 'the latest backend change'}.`);
      return 0;
    }
    const behind = isAncestor(v.commit, latest.head);
    console.log(`Result:        BEHIND: the live server runs ${short(v.commit)}, the latest backend change is ${short(latest.backend)}${behind === false ? ' (not an ancestor: another branch?)' : ''}.`);
    return 1;
  }
  console.log('Live commit:   not reported (this server is older than the version field in /api/health).');
  for (const m of ROUTE_MARKERS) {
    const r = await call(m.method, m.path);
    const exists = r.status !== 404;
    console.log(`  ${exists ? 'has    ' : 'MISSING'} ${m.what} -> HTTP ${r.status} (added in ${m.commit})`);
    if (exists) {
      console.log(`Result:        BEHIND: the live server runs ${m.commit} or later, but older than the version field.`);
      return 1;
    }
  }
  console.log('Result:        BEHIND: none of the known routes exist.');
  return 1;
}

async function main() {
  let latest;
  try {
    latest = latestCommit();
  } catch (error) {
    console.error(`Could not read origin/${BRANCH}: ${error.message}`);
    process.exit(2);
  }
  const until = Date.now() + WAIT_MINUTES * 60000;
  for (let round = 1; ; round += 1) {
    let code;
    try {
      code = await checkOnce(latest);
    } catch (error) {
      console.error(`The live API could not be reached: ${error.message}`);
      code = 2;
    }
    if (code === 0 || Date.now() >= until) process.exit(code);
    console.log(`(waiting a minute; round ${round}, until ${new Date(until).toLocaleTimeString()})\n`);
    await sleep(60000);
  }
}

main();
