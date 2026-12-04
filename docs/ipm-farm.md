# IPM Farm Manager (Module 5)

Game type key: `ipm-farm` (label "Farm Manager"). A top-down farm management game: a 24 × 16 tile map,
a HUD of stat boxes, a toolbar of tools and a management panel. The student runs a farm for a season with
Integrated Pest Management.

## Levels: one per Module 5 lesson

| Level | Lesson | Content file | Focus | Objectives (3 or 4, finishable in one sitting) |
|---|---|---|---|---|
| 1 | Pest Problem Diagnosis | `backend/content/ipm-farm/m5-lv1-scout-and-diagnose.json` | 5 weeks, 3 plots, guided tutorial: scout, read the pests and their signs in the Scouting Report, act only at the action line | Scout every plot · Act at the action line · Finish with healthy crops |
| 2 | Pest Management Concepts | `m5-lv2-thresholds.json` | 7 weeks: monitoring, ET vs EIL, resurgence after broad-spectrum sprays, resistance | Scout most weeks · Act at the action line · Finish with healthy crops · Keep some helpers alive |
| 3 | Pest Management Strategies | `m5-lv3-tactics-pyramid.json` | 9 weeks, Season Plan: prevention first, then cultural, mechanical and biological; chemicals last | Set the Season Plan · Try a non-chemical control first · Finish with healthy crops |
| 4 | Planning Pest Management Programs | `m5-lv4-full-season.json` | 14 weeks, 6 plots, every event: the four considerations (consumer/PHI, environment, operator safety/PPE, profit), records | Set the Season Plan · Keep a record by scouting · Wear full protective gear · Healthy crops and a profit |

Naming pests is not a task (version 2 of the rules). A scouted plot shows every pest with its picture, name,
count, the action line (ET) and the money-loss line (EIL), plus "What it is, what it eats, signs", so the
lesson on diagnosis is taught by the report, without a quiz.

### Objectives

Each objective has a short title and a one-line hint (`OBJECTIVES` in `utils/ipmFarm.js`) and is checked live by
`checkObjectives`, which returns `{ id, title, text, hint, done, failed, status, progress }`. Goals reached
during play (scout every plot, set the plan, a non-chemical control first...) tick as soon as they are met,
with a toast, a sound and a small celebration; goals about the end of the season (healthy crops, helpers,
profit, protective gear) show "On track" or "At risk" and are decided at harvest. The lenient targets are in
`OBJECTIVE_TARGETS`: crop health 60%, helpers 40%, profit 25% of the best harvest, 2 plan practices, scouting
in 60% of the weeks, and "at the line" meaning a control at 60% of the ET or more, with at most one far below
it (under 40%). Older, stricter objectives (`scoutWeekly`, `rotate`, `profit`...) stay in the rule book for
instructors.

Measured with the headless players over 200 seeds (`node scripts/ipm-strategies.js --seeds 200`): pure IPM
meets every objective on 100% of seeds in all four levels; the imperfect IPM player meets at least 75% of them
on 94 to 100% of seeds; the casual first-timer at least half on 93 to 100%; spraying everything and doing
nothing meet at most a third (a quarter in levels 2 to 4).
The pure IPM player scores above 85 on every seed in levels 3 and 4, and on 199 and 198 of 200 in levels 1 and 2; on those 3 seeds it
scores 83 or 84 after very large outbreaks, as it did before this change.

### Challenges (optional stars)

They never change the score, the pass mark or the XP. "Sharp Eyes" (name every pest) became "On Your Own"
(finish without a hint, with crop health of 85% or more; 1 star), so level 1 still has 8 stars in all. "Perfect IPM" now combines Scout Before
You Act, Action Line Master, Bee Friendly and Full Harvest, with no strong spray and no hint.

## Where things are

| Part | File |
|---|---|
| Rules, farm model, replay, scoring, objectives, season report | `backend/utils/ipmFarm.js` and an **identical** copy `frontend/src/utils/ipmFarm.js` (a test compares them byte for byte) |
| Headless players (pure IPM, spray every week, do nothing, mixed, imperfect, casual) | `backend/utils/ipmStrategies.js`; run `node scripts/ipm-strategies.js [--seeds N]` |
| Scorer registration / editor validation | `utils/scoring.js`, `utils/missionValidation.js` (both copies) |
| Submission checks (session seed required, log validated) | `backend/controllers/missionAttempt.controller.js` |
| Game UI (lazy chunk) | `frontend/src/components/missions/ipmfarm/` |
| Easy words for tools, controls, pests, rules and the map key | `frontend/src/components/missions/ipmfarm/ipmText.js` |
| Pixel icons (12 × 12, drawn in code) | `pixelIcons.js`, rendered by `PixelIcon.jsx` |
| Good and bad effects on the land, lasting land states | `landEffects.js` (pure), drawn by `farmArt.js` |
| Install / restore | `backend/scripts/install-ipm-farm-missions.js` |
| Tests | `backend/test/ipmFarm.test.js`, `backend/test/ipmFarmAttempts.test.js`, `backend/test/ipmFarmVisuals.test.js` |

## Easy words and icons

Every tool and control option has a pixel icon, a kind badge (Prevent, Trap, Helpers, Chemical), a safety
mark for helpful insects and the environment (Good with a leaf, Careful with a warning, Risky with an X: never
colour alone) and three short lines: "What it does", "Good for", "Watch out". Headings use friendly words with
the lesson term in brackets: "Harm to helpful insects (beneficials)", "Pests may stop dying (resistance risk)",
"Action line (ET)". The toolbar tooltips, the Guide, the Season Plan and the tutorial use the same words.
On a narrow panel the options table becomes cards.

## Effects on the land

`landEffects.js` compares the farm's numbers before and after each action (and each day). A picture appears
only when the numbers really changed: a bad one only when the simulation applied that harm.

- Good: pests fade and drop ("Pests down"), ladybugs, wasps or ducks fly in ("Helpers up"), green sparkles
  ("Protected"), golden soil ("Soil better"), clean ripples at the pond ("Water clean again"), coins popping
  ("Prices up", "Bees help the fruit"), flowers blooming.
- Bad: a spray mist that drifts past the plot when it polluted the water or hurt the bees, helpers falling
  ("Helpers hurt"), bees falling ("Bees hurt"), a dark ripple and a sick fish ("Water polluted"), grey soil
  ("Soil hurt"), ducks falling ("Ducks poisoned"), a red pulse ("Sprayer poisoned", "No protective gear"), a
  swarm of hoppers ("Pests will come back stronger", resurgence), pests glowing red ("Pests resisted the
  spray"), coins flying away ("Too early: money wasted", a control well below the action line), wilting plots
  flashing red when damage is taken.
- Lasting states: the pond stays dark until the water recovers, weak plots look pale, healthy plots sparkle,
  plots with many helpers show ladybugs and spiders, and a red warning stays on a plot while the last spray
  type used on its pest no longer works (until the type is changed). A map key under the map explains them.

The same words also appear for about 3 seconds as chips at the bottom of the map (an icon and words, so
they are never hidden behind the objectives list) and are read out to screen readers. Effects last about 1 to 2 seconds, run faster with the 2× and 4× clock, share a cap of 160 particles per
frame, stop when the tab is hidden (requestAnimationFrame), and with reduced motion become still icons and
colour changes. Sounds: a soft chime for good effects, a gentle low buzz for harm, the sprayer hiss for a spray
(the mission sound engine, muted with the mission's sound setting).

## Pacing

A farm day takes 1 second at normal speed (it was 1.4), half at 2× and a quarter at 4×. Quiet days (no event,
nothing scouted near the action line this week) run twice as fast by themselves. "Scout all plots" scouts every
plot in one tap. Weeks and plots are unchanged. Estimated time for one sitting, at 2× with a normal number of
actions (the imperfect player's), including about a minute of reading: level 1 about 3 minutes, level 2 about
6, level 3 about 8.5, level 4 about 11.5.

## How a season is decided

The server starts each attempt with a random seed. The game builds the season from it (`createFarm`) and
advances one day per tick; events (rain, outbreaks, drift, market, inspection, pollinators) and the daily
growth variation are drawn from the seed before day 0, so the same seed always gives the same season,
whatever the student does. No `Math.random`, `Math.exp` or `Math.pow` is used in game logic.

At harvest the browser sends only `{ log: [{ day, action, plot, option, product, dose, ppe }], claimed: { score } }`.
The server checks the log's shape, replays it with the session's seed (every action must have been allowed and
affordable at its moment), scores the result itself, and refuses the submission if the claimed score differs.

Score (pass mark 70): yield and health 25, profit 20, environment 20 (natural enemies, pollinators, water,
soil), IPM decisions 25 (each control: scouted first, a pest really there, timing against the ET,
least-toxic method: non-chemical first, selective, rotated, label dose, PPE; minus days above the EIL),
records and planning 10 (scouting, the season plan and the record book; scouting alone in a level without a
plan); minus 2 per hint. Version 1 also counted naming pests (part of records, and of each decision) and took
2 points per wrong name; that share now comes from scouting, and the weights are unchanged.

### Older seasons

- Logs from version 1 may hold `diagnose` entries: they are accepted and ignored, so a season started before
  the change still resumes, finishes and replays. Because that page previewed its score under the old rules,
  a log with naming entries is not compared with its claimed score: the replay alone decides.
- Completed attempts keep their stored score and breakdown; nothing re-scores them. Their reports still show
  "Hints and wrong names (older rules)" when they had that penalty.

## Installing and restoring

```
node scripts/install-ipm-farm-missions.js            # dry run
node scripts/install-ipm-farm-missions.js --apply    # backs up to backups/module5-before-ipm-farm-*.json, then writes
node scripts/install-ipm-farm-missions.js --restore backups/module5-before-ipm-farm-<time>.json --apply
```

Only `gameType` and `scenarioData` change; mission ids, lessons, levels, max XP, attempts, progress and XP stay.
Running it again after the content files change updates the four missions in place (the titles are unchanged).

## Art, sound and licences

All art is original and drawn in code (`farmArt.js`: palette sprites and procedural tiles; `pixelIcons.js`:
the tool and control icons); no image files and no third-party assets are used, so there is nothing to
credit. Sounds come from the existing mission sound engine (Web Audio synthesis). Thresholds and costs are
hypothetical teaching values.
