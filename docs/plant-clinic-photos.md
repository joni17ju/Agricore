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

### After (2026-12-18)

40 plants, 160 views (shelf, leaf, Stem and Roots, journal photo): 160 real photos, 0 duplicates (file hash and picture hash; closest pair at distance 11), one shared source pair left (Level 2 Tomato A and Tomato C leaf, see SKIPPED), every Stem and Roots photo one plant, every photo credited in `plantClinicCredits.json` and in the game's Photo credits list. `npm run check:plant-clinic` checks all of this on every build.

Replaced per level (the journal photo is new for every plant):

| Level | Shelf | Leaf | Stem and Roots | Journal photo | Which |
|---|---|---|---|---|---|
| 1 | 4 | 2 | 3 | 6 | Peanut A and B shelf, Peanut B stem, Bean A shelf and leaf (now a real common bean, *Phaseolus vulgaris*), Bean B shelf, Tomato stem, Pepper leaf and stem |
| 2 | 3 | 1 | 3 | 8 | Tomato B shelf and stem, Tomato D shelf, Eggplant stem, Pepper B shelf and stem, Rice B leaf |
| 3 | 2 | 0 | 2 | 8 | Rice A and Rice B shelf (they shared one source photo), Cucumber B stem, Mango A stem |
| 4 | 1 | 1 | 1 | 8 | Corn A stem, Corn B shelf and leaf (the leaf shared a source with Level 5 Corn) |
| 5 | 0 | 1 | 6 | 10 | Banana C, Banana D, Rice A, Rice B, Rice C and Calamansi stem, Banana D leaf (it shared a source with Banana B) |

Sizes: every leaf and Stem and Roots photo is at least 1200 px on the long side (WebP, at most 300 KB, with a 600 px copy). Shelf pictures are cut-outs shown at most about 260 px tall, so the rule for them is at least 600 px on the long side (twice the shown size); 16 kept cut-outs are between 721 and 1199 px. Journal photos are 192 px squares shown at 96 px or less.

Needs instructor check (also marked in `plantClinicCredits.json`):

- Level 2 Tomato C leaf (water stress): the photo shows a wilted tomato; it is a different crop of the same wilted plant photo as the Tomato A (bacterial wilt) leaf. A drought stressed tomato leaf photo would fit better.
- Level 2 Pepper A leaf and shelf (mosaic virus): curled, puckered pepper leaves; please confirm they fit the mosaic virus (spread by aphids) story.

SKIPPED: a separate photo for Level 2 Tomato C leaf. No free, large photo of a drought stressed tomato leaf was found on Wikimedia Commons or iNaturalist; the current photo stays and is marked for instructor check.

### Before (2026-12-18, a516790)

40 plants, 160 views: 120 real photos, 0 duplicates by hash. All 40 journal thumbnails were drawings. Shared source photos (two crops of one photo): 12 groups. Species doubts: Bean A (a pinto bean seedling that looks like a squash seedling), L1 Pepper stem, L2 Tomato B stem (a pot of seedlings), L4 Tomato A shelf. The full table of that version is in git history.

### Full table (after)

| Level | Plant | Type | View | File | Real photo | Duplicate | One plant |
|---|---|---|---|---|---|---|---|
| 1 | Peanut A | peanut | shelf | 89216fc4.webp | yes | no | yes (cut-out) |
| 1 | Peanut A | peanut | leaf | c2cc7e7b.webp | yes | no |  |
| 1 | Peanut A | peanut | stem and roots | 9916888c.webp | yes | no | yes |
| 1 | Peanut A | peanut | journal thumbnail | 86562b56.webp | yes | no |  |
| 1 | Peanut B | peanut | shelf | 4a0287d1.webp | yes | no | yes (cut-out) |
| 1 | Peanut B | peanut | leaf | a813cffa.webp | yes | no |  |
| 1 | Peanut B | peanut | stem and roots | 1c78e9d5.webp | yes | no | yes |
| 1 | Peanut B | peanut | journal thumbnail | 452eefd5.webp | yes | no |  |
| 1 | Bean A | bean | shelf | 977dcf5f.webp | yes | no | yes (cut-out) |
| 1 | Bean A | bean | leaf | 75aa3172.webp | yes | no |  |
| 1 | Bean A | bean | stem and roots | dd3fe63c.webp | yes | no | yes |
| 1 | Bean A | bean | journal thumbnail | 29236b0d.webp | yes | no |  |
| 1 | Bean B | bean | shelf | 9cf5634e.webp | yes | no | yes (cut-out) |
| 1 | Bean B | bean | leaf | 4c44e443.webp | yes | no |  |
| 1 | Bean B | bean | stem and roots | 63f6ca64.webp | yes | no | yes |
| 1 | Bean B | bean | journal thumbnail | 61431ac9.webp | yes | no |  |
| 1 | Tomato | tomato | shelf | 0c7a39be.webp | yes | no | yes (cut-out) |
| 1 | Tomato | tomato | leaf | 6dbf9cf6.webp | yes | no |  |
| 1 | Tomato | tomato | stem and roots | dab69b5c.webp | yes | no | yes |
| 1 | Tomato | tomato | journal thumbnail | dd49db68.webp | yes | no |  |
| 1 | Pepper | pepper | shelf | 1ab20bfa.webp | yes | no | yes (cut-out) |
| 1 | Pepper | pepper | leaf | 51f4133b.webp | yes | no |  |
| 1 | Pepper | pepper | stem and roots | 09780c8c.webp | yes | no | yes |
| 1 | Pepper | pepper | journal thumbnail | 298d73d5.webp | yes | no |  |
| 2 | Tomato A | tomato | shelf | 30dde791.webp | yes | no | yes (cut-out) |
| 2 | Tomato A | tomato | leaf | 24810690.webp | yes | no |  |
| 2 | Tomato A | tomato | stem and roots | b82f169e.webp | yes | no | yes |
| 2 | Tomato A | tomato | journal thumbnail | 1af6ee23.webp | yes | no |  |
| 2 | Tomato B | tomato | shelf | 6769e188.webp | yes | no | yes (cut-out) |
| 2 | Tomato B | tomato | leaf | 2f7abd35.webp | yes | no |  |
| 2 | Tomato B | tomato | stem and roots | 28e31a62.webp | yes | no | yes |
| 2 | Tomato B | tomato | journal thumbnail | 9f4eab77.webp | yes | no |  |
| 2 | Tomato C | tomato | shelf | 0703984f.webp | yes | no | yes (cut-out) |
| 2 | Tomato C | tomato | leaf | 6433ad5c.webp (needs instructor check) | yes | no |  |
| 2 | Tomato C | tomato | stem and roots | c57d8509.webp | yes | no | yes |
| 2 | Tomato C | tomato | journal thumbnail | 4c045c14.webp | yes | no |  |
| 2 | Tomato D | tomato | shelf | 70931fe8.webp | yes | no | yes (cut-out) |
| 2 | Tomato D | tomato | leaf | 81f7f738.webp | yes | no |  |
| 2 | Tomato D | tomato | stem and roots | f6281ef4.webp | yes | no | yes |
| 2 | Tomato D | tomato | journal thumbnail | 6ad4ee27.webp | yes | no |  |
| 2 | Eggplant | eggplant | shelf | 43e63659.webp | yes | no | yes (cut-out) |
| 2 | Eggplant | eggplant | leaf | 57e951f2.webp | yes | no |  |
| 2 | Eggplant | eggplant | stem and roots | b4a77475.webp | yes | no | yes |
| 2 | Eggplant | eggplant | journal thumbnail | 6e34c467.webp | yes | no |  |
| 2 | Pepper B | pepper | shelf | 1786c4ec.webp | yes | no | yes (cut-out) |
| 2 | Pepper B | pepper | leaf | 203dd16a.webp | yes | no |  |
| 2 | Pepper B | pepper | stem and roots | 6f182577.webp | yes | no | yes |
| 2 | Pepper B | pepper | journal thumbnail | 423921dd.webp | yes | no |  |
| 2 | Pepper A | pepper | shelf | 5dca1c3f.webp (needs instructor check) | yes | no | yes (cut-out) |
| 2 | Pepper A | pepper | leaf | 564737fa.webp (needs instructor check) | yes | no |  |
| 2 | Pepper A | pepper | stem and roots | 96491150.webp | yes | no | yes |
| 2 | Pepper A | pepper | journal thumbnail | 9e1efdf1.webp | yes | no |  |
| 2 | Rice B | rice | shelf | 0f996acf.webp | yes | no | yes (cut-out) |
| 2 | Rice B | rice | leaf | 32116fea.webp | yes | no |  |
| 2 | Rice B | rice | stem and roots | 55720a78.webp | yes | no | yes |
| 2 | Rice B | rice | journal thumbnail | ca580511.webp | yes | no |  |
| 3 | Cucumber A | cucumber | shelf | 07cbe9b7.webp | yes | no | yes (cut-out) |
| 3 | Cucumber A | cucumber | leaf | 72591076.webp | yes | no |  |
| 3 | Cucumber A | cucumber | stem and roots | a80a4246.webp | yes | no | yes |
| 3 | Cucumber A | cucumber | journal thumbnail | 67bcc0ed.webp | yes | no |  |
| 3 | Cucumber B | cucumber | shelf | b85ef897.webp | yes | no | yes (cut-out) |
| 3 | Cucumber B | cucumber | leaf | 28403620.webp | yes | no |  |
| 3 | Cucumber B | cucumber | stem and roots | 9723664d.webp | yes | no | yes |
| 3 | Cucumber B | cucumber | journal thumbnail | 80fb7d84.webp | yes | no |  |
| 3 | Cucumber C | cucumber | shelf | d7146e8b.webp | yes | no | yes (cut-out) |
| 3 | Cucumber C | cucumber | leaf | bb34a99d.webp | yes | no |  |
| 3 | Cucumber C | cucumber | stem and roots | dae27625.webp | yes | no | yes |
| 3 | Cucumber C | cucumber | journal thumbnail | a0f9a67b.webp | yes | no |  |
| 3 | Rice A | rice | shelf | 7b4f16d0.webp | yes | no | yes (cut-out) |
| 3 | Rice A | rice | leaf | 30509d88.webp | yes | no |  |
| 3 | Rice A | rice | stem and roots | 41edbd30.webp | yes | no | yes |
| 3 | Rice A | rice | journal thumbnail | 574c89bc.webp | yes | no |  |
| 3 | Rice B | rice | shelf | 4a6e3417.webp | yes | no | yes (cut-out) |
| 3 | Rice B | rice | leaf | 995fd2e7.webp | yes | no |  |
| 3 | Rice B | rice | stem and roots | 44fa4779.webp | yes | no | yes |
| 3 | Rice B | rice | journal thumbnail | 6d847544.webp | yes | no |  |
| 3 | Mango A | mango | shelf | 562f1fd9.webp | yes | no | yes (cut-out) |
| 3 | Mango A | mango | leaf | edffd5f2.webp | yes | no |  |
| 3 | Mango A | mango | stem and roots | 31d9a34d.webp | yes | no | yes |
| 3 | Mango A | mango | journal thumbnail | f379d530.webp | yes | no |  |
| 3 | Mango B | mango | shelf | 78785c88.webp | yes | no | yes (cut-out) |
| 3 | Mango B | mango | leaf | f638e1e1.webp | yes | no |  |
| 3 | Mango B | mango | stem and roots | 4f9bee9d.webp | yes | no | yes |
| 3 | Mango B | mango | journal thumbnail | 3b7db3e1.webp | yes | no |  |
| 3 | Pepper | pepper | shelf | d879599b.webp | yes | no | yes (cut-out) |
| 3 | Pepper | pepper | leaf | b3ccb56a.webp | yes | no |  |
| 3 | Pepper | pepper | stem and roots | 4373c99a.webp | yes | no | yes |
| 3 | Pepper | pepper | journal thumbnail | dac0112e.webp | yes | no |  |
| 4 | Tomato A | tomato | shelf | 59d67435.webp | yes | no | yes (cut-out) |
| 4 | Tomato A | tomato | leaf | 941aba34.webp | yes | no |  |
| 4 | Tomato A | tomato | stem and roots | 898c569f.webp | yes | no | yes |
| 4 | Tomato A | tomato | journal thumbnail | 1e1e4bde.webp | yes | no |  |
| 4 | Tomato B | tomato | shelf | f63ac32e.webp | yes | no | yes (cut-out) |
| 4 | Tomato B | tomato | leaf | 02593f1a.webp | yes | no |  |
| 4 | Tomato B | tomato | stem and roots | 2a3002f6.webp | yes | no | yes |
| 4 | Tomato B | tomato | journal thumbnail | 6497248d.webp | yes | no |  |
| 4 | Pepper A | pepper | shelf | 12a1a347.webp | yes | no | yes (cut-out) |
| 4 | Pepper A | pepper | leaf | 3d249f9d.webp | yes | no |  |
| 4 | Pepper A | pepper | stem and roots | 2049a69c.webp | yes | no | yes |
| 4 | Pepper A | pepper | journal thumbnail | 37204b4a.webp | yes | no |  |
| 4 | Rice A | rice | shelf | 98d28536.webp | yes | no | yes (cut-out) |
| 4 | Rice A | rice | leaf | fd3f819e.webp | yes | no |  |
| 4 | Rice A | rice | stem and roots | 05ed9eb6.webp | yes | no | yes |
| 4 | Rice A | rice | journal thumbnail | cd0f4a5d.webp | yes | no |  |
| 4 | Rice B | rice | shelf | e2ae5b60.webp | yes | no | yes (cut-out) |
| 4 | Rice B | rice | leaf | a14ee6fc.webp | yes | no |  |
| 4 | Rice B | rice | stem and roots | 780ef789.webp | yes | no | yes |
| 4 | Rice B | rice | journal thumbnail | a6a4a713.webp | yes | no |  |
| 4 | Corn A | corn | shelf | d535727a.webp | yes | no | yes (cut-out) |
| 4 | Corn A | corn | leaf | 773b4a71.webp | yes | no |  |
| 4 | Corn A | corn | stem and roots | 928e6a4c.webp | yes | no | yes |
| 4 | Corn A | corn | journal thumbnail | 23369d91.webp | yes | no |  |
| 4 | Corn B | corn | shelf | 76194ff4.webp | yes | no | yes (cut-out) |
| 4 | Corn B | corn | leaf | 1e349752.webp | yes | no |  |
| 4 | Corn B | corn | stem and roots | 1a8004eb.webp | yes | no | yes |
| 4 | Corn B | corn | journal thumbnail | 1afb2e14.webp | yes | no |  |
| 4 | Eggplant | eggplant | shelf | 72a2c8bd.webp | yes | no | yes (cut-out) |
| 4 | Eggplant | eggplant | leaf | d41e3146.webp | yes | no |  |
| 4 | Eggplant | eggplant | stem and roots | 71442cc6.webp | yes | no | yes |
| 4 | Eggplant | eggplant | journal thumbnail | 7a567e0c.webp | yes | no |  |
| 5 | Banana A (Cavendish) | banana | shelf | 1bc9bf33.webp | yes | no | yes (cut-out) |
| 5 | Banana A (Cavendish) | banana | leaf | bdad5ba9.webp | yes | no |  |
| 5 | Banana A (Cavendish) | banana | stem and roots | 5e55bbec.webp | yes | no | yes |
| 5 | Banana A (Cavendish) | banana | journal thumbnail | b810b4d5.webp | yes | no |  |
| 5 | Banana B (Cavendish) | banana | shelf | e3ec4bdf.webp | yes | no | yes (cut-out) |
| 5 | Banana B (Cavendish) | banana | leaf | b2dfe41d.webp | yes | no |  |
| 5 | Banana B (Cavendish) | banana | stem and roots | ad8160da.webp | yes | no | yes |
| 5 | Banana B (Cavendish) | banana | journal thumbnail | 23678127.webp | yes | no |  |
| 5 | Banana C (Lakatan) | banana | shelf | aebe7897.webp | yes | no | yes (cut-out) |
| 5 | Banana C (Lakatan) | banana | leaf | cc44fd5b.webp | yes | no |  |
| 5 | Banana C (Lakatan) | banana | stem and roots | a860223c.webp | yes | no | yes |
| 5 | Banana C (Lakatan) | banana | journal thumbnail | 59bdb391.webp | yes | no |  |
| 5 | Rice A ("resistant") | rice | shelf | ebf1f773.webp | yes | no | yes (cut-out) |
| 5 | Rice A ("resistant") | rice | leaf | ab2b01a2.webp | yes | no |  |
| 5 | Rice A ("resistant") | rice | stem and roots | 5700a388.webp | yes | no | yes |
| 5 | Rice A ("resistant") | rice | journal thumbnail | 9ffc8efa.webp | yes | no |  |
| 5 | Rice B | rice | shelf | 0716ae78.webp | yes | no | yes (cut-out) |
| 5 | Rice B | rice | leaf | 1d17f7b7.webp | yes | no |  |
| 5 | Rice B | rice | stem and roots | 27bc1605.webp | yes | no | yes |
| 5 | Rice B | rice | journal thumbnail | 7426f137.webp | yes | no |  |
| 5 | Rice C ("blast-resistant") | rice | shelf | 17b59ec7.webp | yes | no | yes (cut-out) |
| 5 | Rice C ("blast-resistant") | rice | leaf | 5bc90e0e.webp | yes | no |  |
| 5 | Rice C ("blast-resistant") | rice | stem and roots | f7433696.webp | yes | no | yes |
| 5 | Rice C ("blast-resistant") | rice | journal thumbnail | 1d8db67b.webp | yes | no |  |
| 5 | Calamansi | citrus | shelf | 653b4b1c.webp | yes | no | yes (cut-out) |
| 5 | Calamansi | citrus | leaf | 9d0845d4.webp | yes | no |  |
| 5 | Calamansi | citrus | stem and roots | 2989bd11.webp | yes | no | yes |
| 5 | Calamansi | citrus | journal thumbnail | 5f9fecea.webp | yes | no |  |
| 5 | Banana D (Cavendish) | banana | shelf | 73e9e4b4.webp | yes | no | yes (cut-out) |
| 5 | Banana D (Cavendish) | banana | leaf | 0bf69437.webp | yes | no |  |
| 5 | Banana D (Cavendish) | banana | stem and roots | 2c8e318e.webp | yes | no | yes |
| 5 | Banana D (Cavendish) | banana | journal thumbnail | 6111724f.webp | yes | no |  |
| 5 | Corn | corn | shelf | 83877475.webp | yes | no | yes (cut-out) |
| 5 | Corn | corn | leaf | fc59a4d4.webp | yes | no |  |
| 5 | Corn | corn | stem and roots | 875f719e.webp | yes | no | yes |
| 5 | Corn | corn | journal thumbnail | d9f18e37.webp | yes | no |  |
| 5 | Mango | mango | shelf | f1f6631f.webp | yes | no | yes (cut-out) |
| 5 | Mango | mango | leaf | 301fe3f3.webp | yes | no |  |
| 5 | Mango | mango | stem and roots | bff8af22.webp | yes | no | yes |
| 5 | Mango | mango | journal thumbnail | 3ae49161.webp | yes | no |  |
