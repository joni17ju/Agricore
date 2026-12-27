# Game settings per section

Instructors can change a few **numbers** of a level's game for **one section**. They
cannot make games, and cannot change scenario text, answers or answer keys.

## What was hard coded before (read first)

| Module | Game | Fixed numbers |
|---|---|---|
| 1 | Scenario (decision cards) | pass mark 70 (`constants/rules.js`) |
| 2 | Plant Clinic | pass mark 70; hint and tool limits come from the level content |
| 3 | Bug Lab | pass mark 70; clock 90 seconds per specimen (`utils/speedBonus.js`) |
| 4 | Photo labelling | pass mark 70; tries per photo from the level (default 3, 1 to 5) |
| 5 | IPM farm | pass mark 70; season and prices come from the level content |

## The settings

The list lives in `backend/constants/gameSettings.js` and a copy in
`frontend/src/constants/gameSettings.js`. A test checks that the two match.

| Setting | Games | Range | Default |
|---|---|---|---|
| Pass mark | all | 50 to 90, steps of 5 | 70 |
| Time per specimen | Bug Lab | 45 to 180 seconds, steps of 15 | 90 (or the level's own) |
| Tries per photo | Photo labelling, drag and drop | 1 to 5 | the level's own (3 when not set) |
| Show this level | all | on or off | on |

**Items per level is not offered.** Every game is scored against all of its items (the
Bug Lab needs every specimen finished, a labelling key covers every label, the clinic
needs every request), so leaving items out would need changes inside the games. To use
fewer items, hide a level instead.

A setting with no override keeps the level's own value, so a section with no settings
plays **exactly as before** (pass mark 70).

## How settings are applied

* Stored in `missionSettings` (missionId, sectionId, values, updatedBy, updatedAt), one
  row per level and section (unique). Only values that differ from the default are kept;
  setting a value back to its default removes it.
* **At the start of a game** the effective settings (defaults merged with the section's
  override) are copied into the game session (`settingsUsed`). The score, the pass
  decision, the tries, the clock and the speed bonus read **only that copy**.
* Each new attempt stores `settingsUsed`. **Older attempts are not changed.** Unlocks and
  "cleared" read the stored `isPassed`, so a later change never takes away a pass.
* A hidden level is not shown, counted or playable for that section: the levels screen,
  lesson and module clearing, the dashboard, the Pest Dex and instructor analytics leave
  it out. Other sections still see it. At least one level of each module stays shown.
* Checks are strict: unknown settings, wrong types, values out of range or off the step
  give a clear 400 message.

## Who can change them

The administrator, for every section. Instructors no longer change game settings.
Students never.
Every change is in the Activity log (section, module, level, setting, old and new value,
who).

## Where to change them

Course Content, Missions (administrator). "Game settings" left the sidebar on 2026-12-27
and its old address `/admin/game-settings` opens this tab. Pick a section under "Level
settings for section", then press Settings on a level. Each
setting shows its label, help text, range and default, with "Reset to default". The page
says: "Changes apply to new games only. Games already started and past results do not
change." Saving shows what changed. Students see the effective pass mark, clock and tries
in the game intro.
