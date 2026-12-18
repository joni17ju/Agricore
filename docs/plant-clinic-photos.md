# Plant Clinic photos: real photographs only

Module 2 (Plant Clinic) shows only real photographs of plants. This page lists every drawn plant or leaf that was in the game, what replaced it, why the zoom view showed a drawn leaf, and the coverage table for every plant in all 5 levels.

This replaces the leaf photo audit of 2026-12-17 (see git history).

## Drawn plants and leaves found (Unit 1 audit, 2026-12-18)

| File | Where it was used | Replaced by |
|---|---|---|
| `frontend/src/components/missions/clinic/clinicArt.jsx` `Greenhouse` | Three cartoon hanging plants (pot, vines, leaves, a water drip) at the top of the shelf | Removed. The glass, light and hills stay as background UI. |
| `clinicArt.jsx` `PottedPlant` drawn body (`LeafShape`, `MottleDots`, `PlantSpots`, `CROPS` drawings for bush, grass, vine, tree, banana) | Shelf, the examining table, journal pages, the result panel and the review. It drew the plant while the photo loaded and whenever the photo failed. | The real cut-out photo only. While it loads: an empty pot. If it fails: a gray box "Photo not available" and a console warning. |
| `clinicArt.jsx` `LeafSpecimen` drawn leaf (`LEAF_PATHS`, veins, `SpotArt`) | Zoom view fallback (`ZoomScope.jsx`), journal page leaf, result panel, review | The real leaf photo (`<img>`). Missing photo: gray box "Photo not available". |
| `clinicArt.jsx` `RootsView` drawn roots | Stem and Roots fallback in `PlantClinicGame.jsx` | The real Stem and Roots photo. Missing: gray box "Photo not available". |
| `Book.jsx` `PottedPlant` in `pc-ribbon__pic` and `pc-page__sketch` | Journal thumbnails: a drawn pot with the plant | A 96 px square crop of the plant's own real photo (`photos.thumb`). |
| `Book.jsx` `Sprout` | A drawn sprout logo on the journal cover | The book icon (UI icon, not a plant picture). |
| `intro/IntroArt.jsx` `ClinicArt` and `intro/live/ClinicLive.jsx` | Mission intro: drawn shelf plants and a drawn leaf under a zoom lens with a red circle | The level's real cut-out photos; the lens shows a real photo. |
| `clinic.css` `.pc-hang`, `.pc-drip` | Animation of the hanging plants | Removed with them. |

Not plant pictures, kept: the greenhouse glass and hills (background UI), the pots (UI), tool icons such as the sprout icon on the Stem and Roots button (UI icons), and `MicroscopeView` (drawn microbes and spores under the microscope, not a plant). `LeafSpecimen` in `components/missions/identification` is another game (not Module 2).

## Why the zoom view showed a drawn leaf

The leaf photo is not sent with the level. It is sent by the server as the clue of the Zoom tool (`POST /missionAttempts/:id/clinic/tool`). When that request failed, the zoom view had no photo and `ZoomScope` showed its fallback: the drawn `LeafSpecimen`. On live it failed because of the session error below, so the student saw a drawn leaf and "This mission was started too long ago" in the plant card.

## Why "This mission was started too long ago" appeared

The server ends a try 6 hours after it STARTED (`SESSION_MAX_AGE_MS` in `missionAttempt.controller.js`), however active the student is. The browser resumes a saved run when it was SAVED less than 6 hours ago (`RESUME_MAX_AGE_MS` in `MissionPlayPage.jsx`). A student who started in the morning and came back in the afternoon got their saved run back, but every tool request was refused as expired. The error was shown inside the plant card, with no photo.

Fix (Unit 3): the try ends after 3 hours with no activity (zoom, tools, journal pages, answers and a quiet keep alive while the tab is visible all count), a calm banner "Your session timed out. Tap Restart level to continue." with a Restart level button, and the journal notes kept.

## Coverage table

Columns: real photo = a real photograph file with a source; duplicate = same file hash, or a picture hash distance of 10 or less, anywhere in the game; one plant = Stem and Roots photo flagged as one plant (shelf pictures are cut-outs of one plant).

### Before (2026-12-18, a516790)

40 plants, 160 views: 120 real photos, 0 duplicates by hash. All 40 journal thumbnails were drawings. Shared source photos (two crops of one photo): 12 groups. Species doubts: Bean A (a pinto bean seedling that looks like a squash seedling), L1 Pepper stem, L2 Tomato B stem (a pot of seedlings), L4 Tomato A shelf.

| Level | Plant | Type | View | File | Real photo | Duplicate | One plant |
|---|---|---|---|---|---|---|---|
| 1 | Peanut A | peanut | shelf | 9ad4b967.webp | yes | no | yes (cut-out) |
| 1 | Peanut A | peanut | leaf | c2cc7e7b.webp | yes | no |  |
| 1 | Peanut A | peanut | stem and roots | 9916888c.webp | yes | no | yes |
| 1 | Peanut A | peanut | journal thumbnail | none | NO | no |  |
| 1 | Peanut B | peanut | shelf | 580f81fc.webp | yes | no | yes (cut-out) |
| 1 | Peanut B | peanut | leaf | a813cffa.webp | yes | no |  |
| 1 | Peanut B | peanut | stem and roots | 36be1c27.webp | yes | no | yes |
| 1 | Peanut B | peanut | journal thumbnail | none | NO | no |  |
| 1 | Bean A | bean | shelf | e052065b.webp | yes | no | yes (cut-out) |
| 1 | Bean A | bean | leaf | d177ac27.webp | yes | no |  |
| 1 | Bean A | bean | stem and roots | dd3fe63c.webp | yes | no | yes |
| 1 | Bean A | bean | journal thumbnail | none | NO | no |  |
| 1 | Bean B | bean | shelf | f1ba7342.webp | yes | no | yes (cut-out) |
| 1 | Bean B | bean | leaf | 4c44e443.webp | yes | no |  |
| 1 | Bean B | bean | stem and roots | 63f6ca64.webp | yes | no | yes |
| 1 | Bean B | bean | journal thumbnail | none | NO | no |  |
| 1 | Tomato | tomato | shelf | 0c7a39be.webp | yes | no | yes (cut-out) |
| 1 | Tomato | tomato | leaf | 6dbf9cf6.webp | yes | no |  |
| 1 | Tomato | tomato | stem and roots | f612b2f4.webp | yes | no | yes |
| 1 | Tomato | tomato | journal thumbnail | none | NO | no |  |
| 1 | Pepper | pepper | shelf | 1ab20bfa.webp | yes | no | yes (cut-out) |
| 1 | Pepper | pepper | leaf | 2d54e6e5.webp | yes | no |  |
| 1 | Pepper | pepper | stem and roots | a99934ee.webp | yes | no | yes |
| 1 | Pepper | pepper | journal thumbnail | none | NO | no |  |
| 2 | Tomato A | tomato | shelf | 30dde791.webp | yes | no | yes (cut-out) |
| 2 | Tomato A | tomato | leaf | 24810690.webp | yes | no |  |
| 2 | Tomato A | tomato | stem and roots | b82f169e.webp | yes | no | yes |
| 2 | Tomato A | tomato | journal thumbnail | none | NO | no |  |
| 2 | Tomato B | tomato | shelf | 78830aa2.webp | yes | no | yes (cut-out) |
| 2 | Tomato B | tomato | leaf | 2f7abd35.webp | yes | no |  |
| 2 | Tomato B | tomato | stem and roots | 915f6e2c.webp | yes | no | yes |
| 2 | Tomato B | tomato | journal thumbnail | none | NO | no |  |
| 2 | Tomato C | tomato | shelf | 0703984f.webp | yes | no | yes (cut-out) |
| 2 | Tomato C | tomato | leaf | 6433ad5c.webp | yes | no |  |
| 2 | Tomato C | tomato | stem and roots | c57d8509.webp | yes | no | yes |
| 2 | Tomato C | tomato | journal thumbnail | none | NO | no |  |
| 2 | Tomato D | tomato | shelf | b27a6e71.webp | yes | no | yes (cut-out) |
| 2 | Tomato D | tomato | leaf | 81f7f738.webp | yes | no |  |
| 2 | Tomato D | tomato | stem and roots | f6281ef4.webp | yes | no | yes |
| 2 | Tomato D | tomato | journal thumbnail | none | NO | no |  |
| 2 | Eggplant | eggplant | shelf | 43e63659.webp | yes | no | yes (cut-out) |
| 2 | Eggplant | eggplant | leaf | 57e951f2.webp | yes | no |  |
| 2 | Eggplant | eggplant | stem and roots | e018bccd.webp | yes | no | yes |
| 2 | Eggplant | eggplant | journal thumbnail | none | NO | no |  |
| 2 | Pepper B | pepper | shelf | 41b2bd16.webp | yes | no | yes (cut-out) |
| 2 | Pepper B | pepper | leaf | 203dd16a.webp | yes | no |  |
| 2 | Pepper B | pepper | stem and roots | db120b1c.webp | yes | no | yes |
| 2 | Pepper B | pepper | journal thumbnail | none | NO | no |  |
| 2 | Pepper A | pepper | shelf | 5dca1c3f.webp | yes | no | yes (cut-out) |
| 2 | Pepper A | pepper | leaf | 564737fa.webp | yes | no |  |
| 2 | Pepper A | pepper | stem and roots | 96491150.webp | yes | no | yes |
| 2 | Pepper A | pepper | journal thumbnail | none | NO | no |  |
| 2 | Rice B | rice | shelf | 0f996acf.webp | yes | no | yes (cut-out) |
| 2 | Rice B | rice | leaf | edbd14e2.webp | yes | no |  |
| 2 | Rice B | rice | stem and roots | 55720a78.webp | yes | no | yes |
| 2 | Rice B | rice | journal thumbnail | none | NO | no |  |
| 3 | Cucumber A | cucumber | shelf | 07cbe9b7.webp | yes | no | yes (cut-out) |
| 3 | Cucumber A | cucumber | leaf | 72591076.webp | yes | no |  |
| 3 | Cucumber A | cucumber | stem and roots | a80a4246.webp | yes | no | yes |
| 3 | Cucumber A | cucumber | journal thumbnail | none | NO | no |  |
| 3 | Cucumber B | cucumber | shelf | b85ef897.webp | yes | no | yes (cut-out) |
| 3 | Cucumber B | cucumber | leaf | 28403620.webp | yes | no |  |
| 3 | Cucumber B | cucumber | stem and roots | 7b5b0be3.webp | yes | no | yes |
| 3 | Cucumber B | cucumber | journal thumbnail | none | NO | no |  |
| 3 | Cucumber C | cucumber | shelf | d7146e8b.webp | yes | no | yes (cut-out) |
| 3 | Cucumber C | cucumber | leaf | bb34a99d.webp | yes | no |  |
| 3 | Cucumber C | cucumber | stem and roots | dae27625.webp | yes | no | yes |
| 3 | Cucumber C | cucumber | journal thumbnail | none | NO | no |  |
| 3 | Rice A | rice | shelf | 213936ee.webp | yes | no | yes (cut-out) |
| 3 | Rice A | rice | leaf | 30509d88.webp | yes | no |  |
| 3 | Rice A | rice | stem and roots | 41edbd30.webp | yes | no | yes |
| 3 | Rice A | rice | journal thumbnail | none | NO | no |  |
| 3 | Rice B | rice | shelf | d57f5e7b.webp | yes | no | yes (cut-out) |
| 3 | Rice B | rice | leaf | 995fd2e7.webp | yes | no |  |
| 3 | Rice B | rice | stem and roots | 44fa4779.webp | yes | no | yes |
| 3 | Rice B | rice | journal thumbnail | none | NO | no |  |
| 3 | Mango A | mango | shelf | 562f1fd9.webp | yes | no | yes (cut-out) |
| 3 | Mango A | mango | leaf | edffd5f2.webp | yes | no |  |
| 3 | Mango A | mango | stem and roots | 060e3658.webp | yes | no | yes |
| 3 | Mango A | mango | journal thumbnail | none | NO | no |  |
| 3 | Mango B | mango | shelf | 78785c88.webp | yes | no | yes (cut-out) |
| 3 | Mango B | mango | leaf | f638e1e1.webp | yes | no |  |
| 3 | Mango B | mango | stem and roots | 4f9bee9d.webp | yes | no | yes |
| 3 | Mango B | mango | journal thumbnail | none | NO | no |  |
| 3 | Pepper | pepper | shelf | d879599b.webp | yes | no | yes (cut-out) |
| 3 | Pepper | pepper | leaf | b3ccb56a.webp | yes | no |  |
| 3 | Pepper | pepper | stem and roots | 4373c99a.webp | yes | no | yes |
| 3 | Pepper | pepper | journal thumbnail | none | NO | no |  |
| 4 | Tomato A | tomato | shelf | 59d67435.webp | yes | no | yes (cut-out) |
| 4 | Tomato A | tomato | leaf | 941aba34.webp | yes | no |  |
| 4 | Tomato A | tomato | stem and roots | 898c569f.webp | yes | no | yes |
| 4 | Tomato A | tomato | journal thumbnail | none | NO | no |  |
| 4 | Tomato B | tomato | shelf | f63ac32e.webp | yes | no | yes (cut-out) |
| 4 | Tomato B | tomato | leaf | 02593f1a.webp | yes | no |  |
| 4 | Tomato B | tomato | stem and roots | 2a3002f6.webp | yes | no | yes |
| 4 | Tomato B | tomato | journal thumbnail | none | NO | no |  |
| 4 | Pepper A | pepper | shelf | 12a1a347.webp | yes | no | yes (cut-out) |
| 4 | Pepper A | pepper | leaf | 3d249f9d.webp | yes | no |  |
| 4 | Pepper A | pepper | stem and roots | 2049a69c.webp | yes | no | yes |
| 4 | Pepper A | pepper | journal thumbnail | none | NO | no |  |
| 4 | Rice A | rice | shelf | 98d28536.webp | yes | no | yes (cut-out) |
| 4 | Rice A | rice | leaf | fd3f819e.webp | yes | no |  |
| 4 | Rice A | rice | stem and roots | 05ed9eb6.webp | yes | no | yes |
| 4 | Rice A | rice | journal thumbnail | none | NO | no |  |
| 4 | Rice B | rice | shelf | e2ae5b60.webp | yes | no | yes (cut-out) |
| 4 | Rice B | rice | leaf | a14ee6fc.webp | yes | no |  |
| 4 | Rice B | rice | stem and roots | 780ef789.webp | yes | no | yes |
| 4 | Rice B | rice | journal thumbnail | none | NO | no |  |
| 4 | Corn A | corn | shelf | d535727a.webp | yes | no | yes (cut-out) |
| 4 | Corn A | corn | leaf | 773b4a71.webp | yes | no |  |
| 4 | Corn A | corn | stem and roots | 985d84fa.webp | yes | no | yes |
| 4 | Corn A | corn | journal thumbnail | none | NO | no |  |
| 4 | Corn B | corn | shelf | 8ea17b68.webp | yes | no | yes (cut-out) |
| 4 | Corn B | corn | leaf | c69c58d9.webp | yes | no |  |
| 4 | Corn B | corn | stem and roots | 1a8004eb.webp | yes | no | yes |
| 4 | Corn B | corn | journal thumbnail | none | NO | no |  |
| 4 | Eggplant | eggplant | shelf | 72a2c8bd.webp | yes | no | yes (cut-out) |
| 4 | Eggplant | eggplant | leaf | d41e3146.webp | yes | no |  |
| 4 | Eggplant | eggplant | stem and roots | 71442cc6.webp | yes | no | yes |
| 4 | Eggplant | eggplant | journal thumbnail | none | NO | no |  |
| 5 | Banana A (Cavendish) | banana | shelf | 1bc9bf33.webp | yes | no | yes (cut-out) |
| 5 | Banana A (Cavendish) | banana | leaf | bdad5ba9.webp | yes | no |  |
| 5 | Banana A (Cavendish) | banana | stem and roots | 5e55bbec.webp | yes | no | yes |
| 5 | Banana A (Cavendish) | banana | journal thumbnail | none | NO | no |  |
| 5 | Banana B (Cavendish) | banana | shelf | e3ec4bdf.webp | yes | no | yes (cut-out) |
| 5 | Banana B (Cavendish) | banana | leaf | b2dfe41d.webp | yes | no |  |
| 5 | Banana B (Cavendish) | banana | stem and roots | ad8160da.webp | yes | no | yes |
| 5 | Banana B (Cavendish) | banana | journal thumbnail | none | NO | no |  |
| 5 | Banana C (Lakatan) | banana | shelf | aebe7897.webp | yes | no | yes (cut-out) |
| 5 | Banana C (Lakatan) | banana | leaf | cc44fd5b.webp | yes | no |  |
| 5 | Banana C (Lakatan) | banana | stem and roots | 222fa73a.webp | yes | no | yes |
| 5 | Banana C (Lakatan) | banana | journal thumbnail | none | NO | no |  |
| 5 | Rice A ("resistant") | rice | shelf | ebf1f773.webp | yes | no | yes (cut-out) |
| 5 | Rice A ("resistant") | rice | leaf | ab2b01a2.webp | yes | no |  |
| 5 | Rice A ("resistant") | rice | stem and roots | 4384440c.webp | yes | no | yes |
| 5 | Rice A ("resistant") | rice | journal thumbnail | none | NO | no |  |
| 5 | Rice B | rice | shelf | 0716ae78.webp | yes | no | yes (cut-out) |
| 5 | Rice B | rice | leaf | 1d17f7b7.webp | yes | no |  |
| 5 | Rice B | rice | stem and roots | 2752e7a8.webp | yes | no | yes |
| 5 | Rice B | rice | journal thumbnail | none | NO | no |  |
| 5 | Rice C ("blast-resistant") | rice | shelf | 17b59ec7.webp | yes | no | yes (cut-out) |
| 5 | Rice C ("blast-resistant") | rice | leaf | 5bc90e0e.webp | yes | no |  |
| 5 | Rice C ("blast-resistant") | rice | stem and roots | a1163402.webp | yes | no | yes |
| 5 | Rice C ("blast-resistant") | rice | journal thumbnail | none | NO | no |  |
| 5 | Calamansi | citrus | shelf | 653b4b1c.webp | yes | no | yes (cut-out) |
| 5 | Calamansi | citrus | leaf | 9d0845d4.webp | yes | no |  |
| 5 | Calamansi | citrus | stem and roots | bf84d8d3.webp | yes | no | yes |
| 5 | Calamansi | citrus | journal thumbnail | none | NO | no |  |
| 5 | Banana D (Cavendish) | banana | shelf | 73e9e4b4.webp | yes | no | yes (cut-out) |
| 5 | Banana D (Cavendish) | banana | leaf | 4708d54b.webp | yes | no |  |
| 5 | Banana D (Cavendish) | banana | stem and roots | f3b2a2d0.webp | yes | no | yes |
| 5 | Banana D (Cavendish) | banana | journal thumbnail | none | NO | no |  |
| 5 | Corn | corn | shelf | 83877475.webp | yes | no | yes (cut-out) |
| 5 | Corn | corn | leaf | fc59a4d4.webp | yes | no |  |
| 5 | Corn | corn | stem and roots | 875f719e.webp | yes | no | yes |
| 5 | Corn | corn | journal thumbnail | none | NO | no |  |
| 5 | Mango | mango | shelf | f1f6631f.webp | yes | no | yes (cut-out) |
| 5 | Mango | mango | leaf | 301fe3f3.webp | yes | no |  |
| 5 | Mango | mango | stem and roots | bff8af22.webp | yes | no | yes |
| 5 | Mango | mango | journal thumbnail | none | NO | no |  |
