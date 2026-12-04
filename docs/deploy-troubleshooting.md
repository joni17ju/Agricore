# Deploying the API (Render) and checking which version is live

The web app is on **Vercel** (`frontend/`), the API on **Render** (`backend/`). Both deploy from GitHub, repository `joni17ju/Agricore`, branch **`main`**. `speed-and-logos` is a working branch and always gets the same commits, but only `main` is deployed.

## How the API is deployed

There is no `render.yaml` or Dockerfile: the service is set up in the Render dashboard. These are the settings the repository needs (check them on the service's **Settings** page):

| Setting | Value |
|---|---|
| Repository and branch | `joni17ju/Agricore`, `main` |
| Root Directory | `backend` |
| Runtime | Node, version from `backend/package.json` `engines.node` (`24.x`) and `backend/.nvmrc` (`24`) |
| Build Command | `npm ci --omit=dev` (or `npm install`) |
| Start Command | `npm start` (runs `node server.js`) |
| Health Check Path | `/api/health` |
| Auto-Deploy | **Yes** (On Commit) |

Environment variables (names only; the values live in the dashboard, never in the repository):

- `MONGODB_URI`: the MongoDB Atlas connection string. Without it the API starts and reports `"database": "disconnected"`.
- `JWT_SECRET`: required for sign-in; checked on each request, so a missing value does not stop the server from starting.
- `JWT_EXPIRES_IN`: optional.
- `CORS_ORIGINS`: the web app's origin(s), comma-separated.
- `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME`: password-reset email; optional (sending is off without them).
- `LEGACY_ATTEMPTS_UNTIL`: optional.
- Set by Render itself: `PORT`, `RENDER_GIT_COMMIT`, `RENDER_GIT_BRANCH`.

Nothing runs at boot except connecting to the database (retried a few times, never fatal). No migration or install script runs on deploy: content changes are applied by hand with the scripts in `backend/scripts/`.

## Which version is live?

`GET /api/health` reports the running version:

```json
{
  "status": "ok", "database": "connected", "uptimeSeconds": 42,
  "version": { "commit": "<the commit Render built>", "branch": "main", "node": "v24.x.y", "startedAt": "<when this process started>" }
}
```

From `backend/`:

```
npm run check:live-version              # is the live API on the latest origin/main commit?
npm run check:live-version -- --wait 15 # check every minute for up to 15 minutes (after a push)
```

It prints the live commit, the latest commit on `origin/main`, and **UP TO DATE** or **BEHIND** (exit code 0 or 1). The live server counts as up to date when it includes the latest commit that changed `backend/`: with the Root Directory set to `backend`, Render does not rebuild the API for commits that only touch the web app or the docs (or for an empty commit). A server older than the `version` field is recognised by which routes it has (a route that exists answers 401 without login; a missing one answers 404).

A low `uptimeSeconds` alone does not prove a deploy: the free plan stops the service after a while without traffic and starts it again on the next request (the "Keep API awake" GitHub Action pings it every 10 minutes). Compare the **commit**.

## Before pushing

```
cd backend
npm run check:imports   # every relative import matches a committed file, letter case included
npm test
```

`check:imports` catches what works on Windows but breaks on Linux (where Render and Vercel build): an import whose letter case differs from the file name, or an import of a file that git ignores or was never committed.

## What happened on 4 December 2026

- **Symptom:** after pushing `853cc36` (and an empty commit `35d1a0e`), the live API kept running `510a3a3`: `POST .../clinic/page` (added in `510a3a3`) answered 401, `GET .../clinic/result` (added in `853cc36`) answered 404, and the uptime kept growing from before the push, so the service was never restarted with new code.
- **The repository is not the cause:**
  - A fresh clone of `origin/main` installs with `npm ci --omit=dev`, starts with `npm start` and answers on every new route.
  - This was checked on Windows (Node 24) and on Linux (Node 20.20 and 24.23, the Linux check had no database).
  - No import has the wrong letter case, every imported file is committed, no environment variable stops the boot, and the lockfile matches `package.json`.
- **What GitHub shows:** only Vercel reports deploy statuses on commits. Render has never posted a status, even for commits that did deploy, so GitHub cannot tell whether Render saw a commit.
- **So the deploy did not start, or failed inside Render.** Likely reasons:
  - Auto-Deploy turned off.
  - A broken GitHub connection (the webhook or the Render GitHub app's access to the repository).
  - A suspended service.
  - A build that failed on Render's side (for example its Node version), with the old instance kept running.
  - The empty commit could not have helped in any case: when the Root Directory is `backend`, Render skips commits that change nothing inside it.
- **Outcome:** the next push, `0df9db3` (the changes below, inside `backend/`), was live about a minute later. It runs Node v24.23.0 and `/api/health` reports the commit. Every route answers again, and `npm run check:live-version` says UP TO DATE.
- **What it suggests (not proven, because Render's own logs are not visible from the repository):**
  - Either Render did not start a deploy for `853cc36` (a missed GitHub event), or a build on Render failed and the old instance kept running.
  - One candidate for a failed build: `engines.node` `>=20` let Render choose the newest Node, which is 26 since 30 November. The Node 26 Linux binary needs the system library `libatomic`. It could not start on a test Linux machine without it, while Node 20 and 24 worked.
  - Pinning Node 24 removes that risk either way. Render's **Events** page for 4 December would show which of the two happened.
- **Changes made so deploys can be checked and repeated:**
  - The running commit in `/api/health`.
  - `npm run check:live-version`.
  - `npm run check:imports`.
  - The Node version pinned to the one tested (`engines.node` `24.x`, `.nvmrc`), instead of `>=20`, which let Render pick any newer major version.

## When the API does not update: what to do in the Render dashboard

1. Open the service (`agricore-api`) and read the status at the top. **Suspended** (gray banner) means it is not running new code at all: choose **Resume service**.
2. Open **Events**. Each push to `main` should appear as "Deploy started for <commit>":
   - **No event for the commit:** Render did not receive it (step 4).
   - **Deploy failed:** open it and read the log (step 3).
   - **Deploy live:** check the commit it names against `npm run check:live-version`.
3. **Logs** of a deploy: the build part (`npm ci`) and the start part (`npm start`) are shown in order.
   - A failed build ends with an npm error.
   - A failed start shows the Node error and then "Exited with status 1".
   - Render keeps the previous version running when a new one fails.
   - Copy the last 30 lines.
4. **Settings → Build & Deploy:**
   - Check **Branch** is `main`, **Root Directory** is `backend` and **Auto-Deploy** is "On Commit".
   - If Auto-Deploy was off, turn it on.
   - **Settings → Repository** (or the GitHub connection) must point to `joni17ju/Agricore`. If GitHub access was lost, reconnect it (Render's GitHub app needs access to this repository).
5. **Manual Deploy → Deploy latest commit** builds `main` now. Watch it in Events, then run `npm run check:live-version`.
6. If it still fails, check the Node version in the build log: it should be 24.x.

What to copy back when asking for help:

- the status line at the top of the service;
- the last few **Events**, with their commit ids;
- the Branch, Root Directory, Build Command, Start Command and Auto-Deploy values;
- the last 30 lines of a failed deploy's log.

Never copy environment variable values.
