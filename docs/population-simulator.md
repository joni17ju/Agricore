# Population simulator

A general game engine for missions where the student manages a living field
over a season, day by day, and sees the consequences of each decision. The
first mission built on it is **Module 1 Level 4, "Spray or Wait"** (Lesson 4,
Economic Importance of Pests: economic threshold and economic injury level).

Game type key: `population-sim` (label "Field Simulation").

## Files

| Part | File |
|---|---|
| Engine, replay, validation, reference strategies, scoring | `backend/utils/populationSim.js` and an **identical** copy in `frontend/src/utils/populationSim.js` (a test compares them byte for byte) |
| Scorer registration | `utils/scoring.js` (both copies): `population-sim` → `scorePopulationSim` |
| Editor rules | `utils/missionValidation.js` (both copies): `populationSim()` |
| Seed and replay on submit | `backend/models/MissionSession.js` (`seed`), `backend/controllers/missionAttempt.controller.js` |
| Live game logic | `frontend/src/components/missions/population/usePopulationGame.js` |
| Panel, chart, simple view, result view | `frontend/src/components/missions/population/` |
| 3D scene | `frontend/src/components/missions3d/PopulationSim3D.jsx` |
| Instructor form | `frontend/src/components/instructor/missionEditor/games/PopulationEditor.jsx` |
| Level 4 content | `backend/content/population/m1-lv4-spray-or-wait.json` |
| Installer | `backend/scripts/install-population-mission.js` |
| Tests | `backend/test/populationSim.test.js`, `backend/test/populationAttempts.test.js` |

## How the simulation works

The engine is plain JavaScript with no imports and no UI. It takes a scenario
(`scenarioData.sim`) and a seed and advances the field one day at a time. The
same scenario, seed and actions always give exactly the same season, in the
browser and on the server: the model uses only `+ − × ÷` and an integer random
generator (mulberry32), never `Math.random`, `Math.exp` or `Math.log`, whose
last digits can differ between JavaScript engines.

State per day: day number, pest density, crop health (1 − yield loss), natural
enemies, money left, spray count.

A day, in order:

1. **The student's actions** for that day, in the order taken:
   - **Scout**: costs `scout.cost` and returns an *estimate* of the density
     (the true value × a seeded error of about `scout.noise`). The student never
     sees the exact number. At most one scout a day.
   - **Spray**: costs `spray.cost`, kills `spray.pestKill` of the pests after
     `spray.delayDays` days (control needs time to work) and at once kills
     `spray.enemyKill` of the natural enemies. At most one spray a day, and at
     most `spray.maxSprays` a season (0 = no limit).
   - **Wait** is not an action: the day simply ends.
2. **Crop damage** from the pests left:
   `lossBelowEil × min(density, EIL) + lossAboveEil × max(0, density − EIL)`
   (yield units a day), so the loss is small below the EIL and grows fast above
   it. The total loss is capped at `damage.maxLoss` of the potential yield.
3. **Natural enemies** (if enabled) eat `predationRate × enemies` of the pests.
4. **Pest growth**, logistic: `density + r × density × (1 − density / carryingCapacity)`,
   where `r = growthRate × (1 + growthVariation × seeded daily noise)`. During a
   rainy week growth is × `rainGrowthFactor`. Migrants arrive on the migration day.
5. **Natural enemies grow back** toward their capacity. Because a spray kills
   them too, the pests can bounce back faster (resurgence).

Random events (a rainy week, a pest migration) come from the seed and happen
only when `events.enabled` is true. All the seed's random numbers are drawn at
the start in a fixed order, so the student's actions never change the weather,
and scouting never changes the pests.

At the harvest day (`days`):
`crop value = potentialYield × price × (1 − loss)` and
`profit = crop value − spraying and scouting costs`.

## Scenario parameters (`scenarioData`)

```jsonc
{
  "title": "Spray or Wait",
  "instructions": "…",
  "field": { "crop": "Rice", "pest": "Rice stem borer", "pestPlural": "stem borer larvae", "scene": "rice" },
  "goal": "Protect the harvest without wasting money.",   // start screen
  "hint": "Spray when pests reach the ET.",               // start screen and panel
  "explanation": "…",                                      // result screen, in the lesson's words
  "sim": {
    "days": 50,                 // harvest day (10–120)
    "unit": "larvae per m²",
    "initialDensity": 1.2,
    "growthRate": 0.12,         // per day (0.01–0.5)
    "growthVariation": 0.3,     // 0–1
    "carryingCapacity": 40,
    "et": 7,                    // economic threshold: below the EIL
    "eil": 10,                  // economic injury level
    "budget": 20000,
    "crop":   { "potentialYield": 5000, "yieldUnit": "kg/ha", "price": 20, "currency": "₱" },
    "damage": { "lossBelowEil": 0.2, "lossAboveEil": 8, "maxLoss": 0.9 },
    "spray":  { "cost": 1800, "pestKill": 0.9, "enemyKill": 0.6, "maxSprays": 6, "delayDays": 2 },
    "scout":  { "cost": 100, "noise": 0.25 },
    "enemies": { "enabled": true, "initial": 2, "growthRate": 0.05, "capacity": 3, "predationRate": 0.01 },
    "events":  { "enabled": false, "rainChance": 0.5, "rainDays": 7, "rainGrowthFactor": 0.6,
                 "rainSprayFactor": 0.6, "immigrationChance": 0.5, "immigrationAmount": 3 }
  }
}
```

Missing values fall back to defaults (`SIM_DEFAULTS`) and every value is
clamped to safe bounds, so even a bad document cannot break the model. The
mission editor shows each parameter as a form field, with the limits in
`POPULATION_LIMITS` (missionValidation.js). One rule worth knowing: the ET must
be below the EIL.

### Level 4 values

All of these are **game values**, not real agricultural data. The EIL comes
from Lesson 4's own worked example: EIL = C ÷ (V × I × D × K) =
1,800 ÷ (20 × 10 × 0.9) = **10 per m²** (spray cost ₱1,800, price ₱20/kg,
10 kg/ha loss per pest per m², 90% efficacy). The ET of 7 is set below the EIL
"to allow time for control to work", and the 2-day spray delay is what makes
that matter in the game.

## Scoring (server side)

1. **Start**: `POST /missionAttempts/start` creates the attempt's session with a
   random seed (`crypto.randomInt`) and returns it with the attempt id.
2. **Play**: the browser runs the engine with that seed.
3. **Submit**: the browser sends only `{ actions: [{ day, type }], quitDay? }`.
   Any score, XP or result in the request is ignored.
4. **Check**: the server validates the list (`validateActions`: an array, days
   whole numbers inside the season and in order, at most one scout and one
   spray a day, not more sprays than allowed, at most 2 × days actions) and
   refuses a bad or oversized list with 400, recording nothing. A play started
   before seeds existed, or without an attempt id, is refused too.
5. **Replay**: the server plays the season with the session's seed. A move the
   season did not allow (for example no money left) makes the replay fail
   (400, nothing recorded).
6. **Score** (0–100), from `scorePopulationSim`:
   - **Profit, up to 60 points**: the student's profit placed between the worst
     and best of three reference strategies played on the *same* seed:
     *never spray*, *spray every 7 days*, and *spray when the true density
     reaches the ET* (the lesson's rule).
   - **Timing, up to 40 points**: averaged over the sprays. Full credit from
     0.8 × ET to halfway between the ET and the EIL; half credit at the EIL;
     none at half the ET or less, or at twice the EIL. With no spray: full
     credit only if the pests never reached the ET.
   - **−3 points** for each day the pests spent above the EIL (at most −24).
   - **−8 points** for each spray beyond the ET reference's count + 1.
7. **XP** follows the existing rules: the pass mark is 70, and XP is paid only
   for beating the student's best score, up to the mission's max XP.

On Level 4 (tested on 120 seeds): spraying at the ET always passes (90+), and
a student who scouts and sprays near the ET passes on every seed. Never
spraying, spraying every week and spraying every 4 days fail on every seed.

## Making a new mission with it

1. Copy `backend/content/population/m1-lv4-spray-or-wait.json` and change the
   text and the `sim` values. For example:
   - **Brown planthopper resurgence**: `enemies.enabled: true`, a high
     `spray.enemyKill` (0.9), a strong `enemies.predationRate` (0.03) and a
     faster `growthRate`. Students who spray early lose their spiders and see
     the hoppers bounce back.
   - **Natural-enemy balance**: `enemies.enabled: true` with a capacity and
     predation high enough to keep pests near the ET without spraying, so
     waiting and scouting is the best plan.
   - **IPM season**: `events.enabled: true` (a rainy week and a migration), a
     longer season and a spray limit.
2. Check it: `validateScenario('population-sim', data)` must return no errors,
   and the editor's scoring check (or a copy of the Level 4 tests) should show
   that spraying at the ET passes while never and weekly spraying fail.
3. Install it on one level with the installer, changing the options:
   `node scripts/install-population-mission.js --module 5 --level 2 --title "<current title>" --content content/population/<file>.json`
   (dry run first; `--apply` makes a backup in `backend/backups/` and keeps
   the mission's id, lesson, level, max XP and attempts). An instructor can
   also create the level in the app, then tune it in the form.

Nothing in the engine is specific to stem borers or rice: the pest, crop,
units and every number come from the scenario.
