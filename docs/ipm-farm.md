# IPM Farm Manager (Module 5)

Game type key: `ipm-farm` (label "Farm Manager"). A top-down farm management game: a 24 × 16 tile map,
a HUD of stat boxes, a toolbar of tools and a management panel. The student runs a farm for a season with
Integrated Pest Management.

## Levels: one per Module 5 lesson

| Level | Lesson | Content file | Focus |
|---|---|---|---|
| 1 | Pest Problem Diagnosis | `backend/content/ipm-farm/m5-lv1-scout-and-diagnose.json` | 5 weeks, 3 plots, guided tutorial week: scout, name each pest from its symptoms and signs, act only at the ET |
| 2 | Pest Management Concepts | `m5-lv2-thresholds.json` | 7 weeks: monitoring, ET vs EIL, resurgence after broad-spectrum sprays, resistance |
| 3 | Pest Management Strategies | `m5-lv3-tactics-pyramid.json` | 9 weeks, Season Plan: prevention first, then cultural, mechanical and biological; chemicals last |
| 4 | Planning Pest Management Programs | `m5-lv4-full-season.json` | 14 weeks, 6 plots, every event: the four considerations (consumer/PHI, environment, operator safety/PPE, profit), records |

## Where things are

| Part | File |
|---|---|
| Rules, farm model, replay, scoring, season report | `backend/utils/ipmFarm.js` and an **identical** copy `frontend/src/utils/ipmFarm.js` (a test compares them byte for byte) |
| Headless players (pure IPM, spray every week, do nothing, mixed) | `backend/utils/ipmStrategies.js`; run `node scripts/ipm-strategies.js [--seeds N]` |
| Scorer registration / editor validation | `utils/scoring.js`, `utils/missionValidation.js` (both copies) |
| Submission checks (session seed required, log validated) | `backend/controllers/missionAttempt.controller.js` |
| Game UI (lazy chunk) | `frontend/src/components/missions/ipmfarm/` |
| Install / restore | `backend/scripts/install-ipm-farm-missions.js` |
| Tests | `backend/test/ipmFarm.test.js`, `backend/test/ipmFarmAttempts.test.js` |

## How a season is decided

The server starts each attempt with a random seed. The game builds the season from it (`createFarm`) and
advances one day per fixed tick; events (rain, outbreaks, drift, market, inspection, pollinators) and the
daily growth variation are drawn from the seed before day 0, so the same seed always gives the same season,
whatever the student does. No `Math.random`, `Math.exp` or `Math.pow` is used in game logic.

At harvest the browser sends only `{ log: [{ day, action, plot, option, product, dose, ppe }], claimed: { score } }`.
The server checks the log's shape, replays it with the session's seed (every action must have been allowed and
affordable at its moment), scores the result itself, and refuses the submission if the claimed score differs.

Score (pass mark 70): yield and health 25, profit 20, environment 20 (natural enemies, pollinators, water,
soil), IPM decisions 25 (each control: scouted first, pest present and named, timing against the ET,
least-toxic method: non-chemical first, selective, rotated, label dose, PPE; minus days above the EIL),
records and planning 10; minus 2 per hint and per wrong diagnosis.

## Installing and restoring

```
node scripts/install-ipm-farm-missions.js            # dry run
node scripts/install-ipm-farm-missions.js --apply    # backs up to backups/module5-before-ipm-farm-*.json, then writes
node scripts/install-ipm-farm-missions.js --restore backups/module5-before-ipm-farm-<time>.json --apply
```

Only `gameType` and `scenarioData` change; mission ids, lessons, levels, max XP, attempts, progress and XP stay.

## Art, sound and licences

All art is original and drawn in code (`farmArt.js`: palette sprites and procedural tiles); no image files and
no third-party assets are used, so there is nothing to credit. Sounds come from the existing mission sound
engine (Web Audio synthesis). Thresholds and costs are hypothetical teaching values.
