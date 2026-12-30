# Mission content editor

Staff change the words, pictures, hotspots, pins, right answers and XP reward of a mission level. They never change the rules or the flow of the game. This page says what each mission is made of, what can be edited, what is locked, and how versions work.

## Where the content lives today

| What | Where |
| --- | --- |
| A level | One `Mission` document: `scenarioData` (all content of the level) and `maxXP` (its XP reward) |
| The game type | `Mission.gameType`, or the module's `gameType` when it is empty |
| Rules and scoring | Shared files, the same in `backend/utils` and `frontend/src/utils`: `plantClinic.js`, `pestId.js`, `photoLabelling.js`, `scoring.js`, `populationSim.js`, `ipmFarm.js`, `speedBonus.js`, `gamification.js` |
| Answer keys | Inside `scenarioData`. `utils/missionView.js` takes them out before a student gets the level |
| A running play | `MissionSession` |
| Result and XP earned | `MissionAttempt.xpEarned` (never worked out again later) |
| Built-in level content | `backend/content/*` and the seed scripts |

Levels that students can play now:

| Module | Mission | Levels | XP of a level |
| --- | --- | --- | --- |
| 1 | Decision game (levels 1, 2, 3, 5) and the season simulator "Spray or Wait" (level 4) | 5 | 100 |
| 2 | Plant Clinic | 5 | 150 |
| 3 | Bug Lab | 6 | 150 |
| 4 | Label the plant | 5 | 200 |
| 5 | IPM Farm Manager | 4 | 250 |

Old, unpublished levels are not shown to students, so they are not listed in the editor.

## How a changed level is stored

- The `Mission` document is the built-in default. The editor never writes to it.
- `missioncontents` holds one document per level: the version students get now (`current`), the draft (`draft`) and a `revision` number.
- `missioncontentversions` holds every published version, with the id `<level>:v<number>`: `kind` (seed, publish, restore or reset), `changes`, `maxXP`, `editor` and `publishedAt`. A version is never changed or deleted.
- `missionpictures` holds the uploaded photos, and `missionterms` the symptoms and diseases an admin added.
- All of them are read by their id, so no index is added on live.
- `changes` is a list of `{ key, value }`: only the fields that differ from the default. To build a level the server takes the default and puts the changes on top. This is why the flow cannot change: every part that is not in the list of editable fields always comes from the default.
- A field key is a path made of ids, for example `plants.p1.tag` or `rounds.r2.labels.l3.fact`. A key that is not in the schema is refused with code 400.
- With no published version, students get the built-in default.

## Rules for every mission

**Locked ("Set by the system").** Order and number of levels. Number of plants, clients, parts, labels, cards, questions and options. Timers and the speed bonus. Tries, hints and tool uses. Penalties and scoring. Pass mark 70. Unlock rules. The tools list. Screens and scenes. Publishing and archiving a level.

**Editable in every level.** The title, the instructions and the XP reward.

**XP reward.** A whole number from 0 to 300 (`XP_REWARD_RANGE` in `utils/missionContent.js`). It counts for new plays only.

**Text.** Plain text only. `<` and `>` are refused when they form a tag. Every text has a length limit.

**Pictures.** JPG, PNG or WebP. The browser makes a WebP of at most 2000 px on the long side and a 1000 px copy. The server checks the bytes again and removes the metadata. Under 1200 px gives a warning. Under 800 px is refused. A new picture needs a description (alt text). The credit and the licence are optional: they show in the small (i) button and on the Photo credits page.

## Schema per mission

Type words: `text` (one line), `long` (several lines), `choice` (pick one), `choices` (pick some), `answer` (the right answer), `photo`, `spot` (a circle: x, y, radius), `pin` (x, y). Required fields are marked with *.

### Module 1: decision game

Fixed counts: 2 situations in a level, 3 cards in a situation.

| Field | Type | Limit |
| --- | --- | --- |
| `title`*, `instructions` | text, long | 160, 600 |
| `scenarios.ID.prompt`* | long | 600 |
| `scenarios.ID.dataVisual.value`*, `.label`*, `.trend`* | text, text, choice | 24, 40 |
| `scenarios.ID.explanation`* (the "Why?" text) | long | 600 |
| `scenarios.ID.choices.ID.title`*, `.description`*, `.outcome`* (feedback) | text, long, long | 60, 160, 300 |
| `scenarios.ID.@best`* | answer | one of the 3 cards |

Locked: the number of situations and cards, the points of each card (100 for the best card and the fixed lower steps), the drawn scenes, the characters, the card pictures.

There is no photo in this game. The scenes are drawings made in code, so the scene is locked.

**Answers stay on the server.** A student gets the cards without points, feedback or the "Why?" text. When a card is confirmed, the page asks `POST /api/missionAttempts/:attemptId/decide`. The server keeps the first card of each situation and answers with its result. Scoring uses the kept cards.

### Module 1, level 4: "Spray or Wait"

| Field | Type | Limit |
| --- | --- | --- |
| `title`*, `instructions`, `goal`*, `hint`*, `explanation`* | text or long | 160, 600, 200, 300, 1000 |
| `field.crop`*, `field.pest`*, `field.pestPlural`* | text | 40 |

Locked: every number of the season (days, growth, ET, EIL, prices, spray, weather), the scene.

### Module 2: Plant Clinic

Fixed counts: 4 plants, 2 or 3 clients, 5 diseases to choose from, 6 or 7 symptoms to choose from, the clues each plant already has.

| Field | Type | Limit |
| --- | --- | --- |
| `title`*, `instructions` | text, long | 160, 600 |
| `plants.ID.tag`* (name) | text | 24 |
| `plants.ID.crop`* | choice | the crop list |
| `plants.ID.photos.plant`* (cut-out), `.leaf`*, `.stem`* | photo | |
| `plants.ID.tools.scope`*, `.stem.text`*, `.microscope.text`*, `.notes`* (where the plant has the clue) | long | 300 |
| `plants.ID.diagnosis.disease`*, `.cause`* | answer | one of the 5 diseases, one of the 6 causes |
| `plants.ID.diagnosis.symptoms`* | answers | from the symptom list of the level |
| `plants.ID.diagnosis.pathogen`, `.why`*, `.tip`, `.lookFor` | text, long, long, long | 120, 400, 300, 300 |
| `requests.ID.from`*, `.role`*, `.avatar`* | text, text, choice | 24, 50 |
| `requests.ID.text`* (message), `.history` (field history) | long | 260, 240 |
| `requests.ID.@plant`* (the client's plant) | answer | one of the 4 plants |
| `requests.ID.requestMatch.symptoms`* (what the client describes) | answers | from the symptom list |
| `symptomOptions.N`*, `diseaseOptions.N`* | choice | from the approved terms |

The approved terms are the symptoms and diseases already used in the Module 2 levels, plus terms an admin adds (new collection `missionterms`). An instructor only picks from the list. The admin has "Add a new disease to the list" and "Add a new symptom to the list" under a choice.

Locked: which plants are sick and which are healthy (a healthy plant has no clue slots), the tools, the microscope uses, the circles used by the old drawn leaves, hints and penalties.

### Module 3: Bug Lab

Fixed counts: 3 specimens, 5 to 7 parts on each, the questions of the key and their options, 3 or 4 name cards, the pests and cards of the field.

| Field | Type | Limit |
| --- | --- | --- |
| `title`*, `topic`*, `instructions` | text, text, long | 160, 80, 600 |
| `specimens.ID.photo`* | photo | |
| `specimens.ID.features.ID.title`*, `.text`* (part name and fact) | text, long | 40, 200 |
| `specimens.ID.features.ID.hotspot`* (parts shown on the photo) | spot | radius 1 to 30 |
| `specimens.ID.answer.kind`* | answer | one of the results of the key |
| `specimens.ID.answer.species`* | answer | one of its name cards |
| `specimens.ID.speciesChoices.N`* | choice | from the pest names of the level |
| `specimens.ID.why`*, `.tip` | long | 300, 240 |
| `specimens.ID.dex.common`*, `.scientific`, `.order`, other card lines | text or long | 50, 60, 60, 160 |
| `key.nodes.ID.q`*, `.options.ID.label`*, `.options.ID.whyNot`* | text, text, long | 110, 80, 200 |
| `key.results.ID.label`*, `.note`; `key.note`* | text | 80, 60, 90 |
| `speciesOptions.ID.label`*, `.note` | text | 50, 110 |
| `defense.intro`*, `defense.pests.ID.label`*, `.how`* (also `defense.tray.ID.how`*) | long, text, long | 200, 40, 200 |
| `defense.pests.ID.photo`*, `defense.tray.ID.photo`* | photo | |
| `defense.pests.ID.accept`* (right cards) | answers | from the tray |
| `defense.tray.ID.label`*, `.whyNot`* | text, long | 40, 200 |

"Exactly one option is correct": for a specimen, the right option of each question is worked out from its answer in the key. One result has one path, so there is always exactly one right option.

Locked: the order of the questions and where each option leads, the part slots, the option drawings, tries, reveals, the clock and the speed bonus.

### Module 4: label the plant

Fixed counts: the photos of a level, the pins on each photo, the extra (wrong) cards.

| Field | Type | Limit |
| --- | --- | --- |
| `title`*, `instructions` | text, long | 160, 600 |
| `rounds.ID.title`*, `.intro` (description) | text, long | 60, 300 |
| `rounds.ID.photo`* (`image`, `width`, `height`, `credit`, `license`, `alt`) | photo | |
| `rounds.ID.labels.ID.text`* | text | 40 |
| `rounds.ID.labels.ID.fact` | long | 240 |
| `rounds.ID.labels.ID.pin`* | pin | inside the photo |
| `rounds.ID.labels.ID.side` | choice | where the box sits |
| `rounds.ID.decoys.ID.text`* | text | 40 |

The right mapping: the text of a pin is its right answer. To change the answer of a pin, change its text or drag the pin.

Locked: the number of pins and cards, tries and hints of a photo.

### Module 5: IPM Farm Manager

| Field | Type | Limit |
| --- | --- | --- |
| `title`*, `instructions`, `explanation`* | text or long | 160, 600, 1000 |
| `farm.plots.ID.name`* | text | 24 |
| `farm.words.controls.ID.does`*, `.goodFor`*, `.watch`* for each control and spray of the level | long | 130, 110, 110 |
| `farm.words.pests.ID.what`*, `.eats`*, `.signs`* for each pest of the level | long | 130, 110, 150 |

The words of controls and pests come from one shared file (`utils/ipmFarmText.js`). A level may hold its own words on top, in `farm.words`. They show in the Guide, the Control Options, the Scouting Report and the Season Plan. The level's old `hint` text is not shown anywhere in the game, so it is not in the editor.

Locked: weeks, budget, tools, the control list, prices, weather, pests and counts, goals and challenges. The pictures are pixel art drawn by code, so they are locked too.

## What must be true before Publish

- Every mission: required fields are filled, limits are kept, the XP reward is a whole number in the range, every new picture has a description and is at least 800 px.
- Plant Clinic: each client's description fits exactly one plant on the shelf, and that is the answer. The 4 plants are 4 different crops. Terms come from the approved list and are not repeated. The answers are in the lists of the level. Every plant has its cut-out photo, and every sick plant has its leaf and its stem photo.
- Bug Lab: every hotspot is inside the photo. Two hotspots of one photo may touch, but their middles stay at least half of both radii apart. The answer can be reached in the key, and the photo has a part for each question on the way. The name is one of the cards.
- Label levels: every pin is inside the photo. No two pins sit on the same place. Labels and extra cards of a photo are all different.
- Decision game: each situation has exactly one best card, and every card has feedback.
- Farm and simulator: the required texts.

## How the pages are built

- Course Content (`ModulesOverviewPage`) had four tabs: Modules, Lessons, Missions, Points and rules. The Missions tab listed every mission together.
- Now each module page (`ModuleLessonsPage`) has two tabs, Lessons and Mission. The old address `?tab=missions` goes to the module list.
- The settings of a level for each section (show, pass mark, tries, time) stay with the admin. They are inside the module's Mission tab.

## Decisions

1. **XP range 0 to 300, not 0 to 100.** The levels of Modules 2 to 5 are worth 150, 200 and 250 now. A top of 100 would make the current content invalid.
2. **Only the changes are stored, not a copy of the level.** So a locked part cannot change, and a later fix of the built-in content still reaches the fields nobody edited. Version 1 made by the seed script also keeps a full copy, for the record.
3. **Best card.** The points of the cards are part of the scoring. Choosing another best card swaps the points of the two cards.
4. **Replay and changed XP.** A better replay pays the difference to the best play before it, as before. When the XP of the level changed in between, the old play is first counted at the new XP. So nobody gets XP again only because the reward was raised.
5. **Pinned plays.** A play keeps the version it started with (`MissionSession.contentVersionId`), for its content, its answers and its XP.
6. **Restore** makes a new published version with the old content. **Reset to default** makes a new published version with no changes. History is never deleted.
7. **One draft for each level.** A save names the draft revision it was based on. If someone else saved in between, the server answers 409 and nothing is lost.
8. **No draft play.** The old mission editor with its "Preview as student" is removed. The page only shows the game screen, frozen.
9. **`content.missions` is replaced by `editMissionContent`.** The old key could change rules. The old addresses that write a whole level stay for admins only.
10. **Stem photos of healthy plants.** Healthy plants have no stem clue today, so the photo is only required where the clue exists.
11. **Below 1024 px** the editor is a form with the game screen above it. The game screen needs the width of a laptop to be clicked with care.
12. **Game picture on phones.** It stays above the form. It gets smaller when the person scrolls to the fields, so the field and the keyboard fit too.
13. **Credits.** The Photo credits page lists the photos of the versions students play now, with the module only. It never says what a photo shows, because that can be an answer.
14. **Permission script.** Only a list that is exactly the old Standard instructor or Course editor set gets the new permission. A set the administrator picked by hand stays as it is.
15. **Lesson pages keep their own tools.** Adding, copying and archiving lessons did not change.

## Commands

| What | Command (in `backend`) |
| --- | --- |
| Version 1 of every level | `node scripts/seed-mission-content.js` (dry run), then `--apply` |
| Permission for current instructors | `node scripts/add-mission-edit-permission.js` (dry run), then `--apply` |
| Undo | the same script with `--restore <backup file> --apply` |
| Browser check of the editor | `npm run check:mission-editor` |
