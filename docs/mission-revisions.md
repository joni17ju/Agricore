# Mission revisions audit (2026-12-18)

Read-only audit for the instructor revision notes: Module 2 Plant Clinic photos, zoom and journal, Module 3 Bug Lab, and "Review scenarios".

Earlier work that is reused (not duplicated):
- `frontend/src/components/common/ImageInspector.jsx`: the smooth photo inspector (drag, pinch, wheel, + and -, reset, double tap, 1x to 4x). Plant Clinic uses it in `clinic/ZoomScope.jsx`.
- `backend/content/plant-clinic/module-2.json` (game data), `photos-manifest.json` (where every photo came from), `plantClinicCredits.json` (built by `scripts/build-clinic-credits.js`).
- `npm run check:plant-clinic`: leaf photos only (real file, 1200 px or more, unique by SHA-1 and dHash, credits).
- `scripts/install-clinic-photos.js`: puts the content file into the database (backup, dry run, `--apply`, `--restore`, "nothing to change").
- `npm run check:pest-lab` (`scripts/lib/pestLabCheck.js`) and `scripts/install-pest-identification.js` for the Bug Lab.

## (a) Module 2 coverage: all 40 plants in all 5 levels

Every plant has three views: the shelf picture (a cut-out photo in a pot), the leaf photo (Closer Inspection) and the Stem and roots photo.

| View | Rows | Different files | Rows that share a file |
|---|---|---|---|
| Shelf picture | 40 | 13 | 37 |
| Leaf photo | 40 | 40 | 0 |
| Stem and roots | 40 | 14 | 36 |

Leaf photos are already all different (SHA-1 and dHash). Shelf pictures and Stem and roots photos are reused by every plant of the same crop, in every level (for example one tomato cut-out for 7 tomato plants, one rice root photo for 9 rice plants). Photos with many plants: Bean stem (78498cbb, 4 seedlings), Eggplant stem (648833d7, 3 seedlings), Calamansi stem (c6aafd0d, a pot of seedlings), Rice stem (5e19be64, a clump), Peanut shelf picture (f1587541, field rows). The Pepper (a99934ee) and Cucumber (347ec86a) "stem" photos show no roots.

Hashes: SHA-1 of the file bytes; dHash is a 64-bit difference hash of the picture (near duplicate when 10 bits or fewer differ).

| Level | Plant | Type | Status | View | File | Same file as (SHA-1) | Looks the same as (dHash <= 10) | Plants in photo |
|---|---|---|---|---|---|---|---|---|
| 1 | Peanut A | peanut | peanut-leaf-spot | Shelf picture | f1587541.webp | 1: L1 Peanut B plant | none | many (field rows) |
| 1 | Peanut A | peanut | peanut-leaf-spot | Leaf photo | c2cc7e7b.webp | none | none | one leaf |
| 1 | Peanut A | peanut | peanut-leaf-spot | Stem and roots | 9916888c.webp | 1: L1 Peanut B stem | none | one |
| 1 | Peanut B | peanut | healthy | Shelf picture | f1587541.webp | 1: L1 Peanut A plant | none | many (field rows) |
| 1 | Peanut B | peanut | healthy | Leaf photo | a813cffa.webp | none | none | one leaf |
| 1 | Peanut B | peanut | healthy | Stem and roots | 9916888c.webp | 1: L1 Peanut A stem | none | one |
| 1 | Bean A | bean | healthy | Shelf picture | e052065b.webp | 1: L1 Bean B plant | none | one |
| 1 | Bean A | bean | healthy | Leaf photo | d177ac27.webp | none | none | one leaf |
| 1 | Bean A | bean | healthy | Stem and roots | 78498cbb.webp | 1: L1 Bean B stem | none | many (4 seedlings) |
| 1 | Bean B | bean | bean-rust | Shelf picture | e052065b.webp | 1: L1 Bean A plant | none | one |
| 1 | Bean B | bean | bean-rust | Leaf photo | 4c44e443.webp | none | none | one leaf |
| 1 | Bean B | bean | bean-rust | Stem and roots | 78498cbb.webp | 1: L1 Bean A stem | none | many (4 seedlings) |
| 1 | Tomato | tomato | healthy | Shelf picture | 0c7a39be.webp | 6: L2 Tomato A plant; L2 Tomato B plant; L2 Tomato C plant ... | none | one |
| 1 | Tomato | tomato | healthy | Leaf photo | 6dbf9cf6.webp | none | none | one leaf |
| 1 | Tomato | tomato | healthy | Stem and roots | f612b2f4.webp | 4: L2 Tomato B stem; L2 Tomato C stem; L4 Tomato A stem ... | none | one |
| 1 | Pepper | pepper | healthy | Shelf picture | 1ab20bfa.webp | 2: L2 Pepper B plant; L3 Pepper plant | none | one |
| 1 | Pepper | pepper | healthy | Leaf photo | 2d54e6e5.webp | none | none | one leaf |
| 1 | Pepper | pepper | healthy | Stem and roots | a99934ee.webp | 4: L2 Pepper B stem; L2 Pepper A stem; L3 Pepper stem ... | none | one, no roots |
| 2 | Tomato A | tomato | bacterial-wilt | Shelf picture | 0c7a39be.webp | 6: L1 Tomato plant; L2 Tomato B plant; L2 Tomato C plant ... | none | one |
| 2 | Tomato A | tomato | bacterial-wilt | Leaf photo | 24810690.webp | none | none | one leaf |
| 2 | Tomato A | tomato | bacterial-wilt | Stem and roots | b82f169e.webp | none | none | one |
| 2 | Tomato B | tomato | healthy | Shelf picture | 0c7a39be.webp | 6: L1 Tomato plant; L2 Tomato A plant; L2 Tomato C plant ... | none | one |
| 2 | Tomato B | tomato | healthy | Leaf photo | 2f7abd35.webp | none | none | one leaf |
| 2 | Tomato B | tomato | healthy | Stem and roots | f612b2f4.webp | 4: L1 Tomato stem; L2 Tomato C stem; L4 Tomato A stem ... | none | one |
| 2 | Tomato C | tomato | water-stress | Shelf picture | 0c7a39be.webp | 6: L1 Tomato plant; L2 Tomato A plant; L2 Tomato B plant ... | none | one |
| 2 | Tomato C | tomato | water-stress | Leaf photo | 6433ad5c.webp | none | none | one leaf |
| 2 | Tomato C | tomato | water-stress | Stem and roots | f612b2f4.webp | 4: L1 Tomato stem; L2 Tomato B stem; L4 Tomato A stem ... | none | one |
| 2 | Tomato D | tomato | root-knot | Shelf picture | 0c7a39be.webp | 6: L1 Tomato plant; L2 Tomato A plant; L2 Tomato B plant ... | none | one |
| 2 | Tomato D | tomato | root-knot | Leaf photo | 81f7f738.webp | none | none | one leaf |
| 2 | Tomato D | tomato | root-knot | Stem and roots | f6281ef4.webp | none | none | one |
| 2 | Eggplant | eggplant | healthy | Shelf picture | 43e63659.webp | 1: L4 Eggplant plant | none | one |
| 2 | Eggplant | eggplant | healthy | Leaf photo | 57e951f2.webp | none | none | one leaf |
| 2 | Eggplant | eggplant | healthy | Stem and roots | 648833d7.webp | 1: L4 Eggplant stem | none | many (3 seedlings) |
| 2 | Pepper B | pepper | zinc-deficiency | Shelf picture | 1ab20bfa.webp | 2: L1 Pepper plant; L3 Pepper plant | none | one |
| 2 | Pepper B | pepper | zinc-deficiency | Leaf photo | 203dd16a.webp | none | none | one leaf |
| 2 | Pepper B | pepper | zinc-deficiency | Stem and roots | a99934ee.webp | 4: L1 Pepper stem; L2 Pepper A stem; L3 Pepper stem ... | none | one, no roots |
| 2 | Pepper A | pepper | mosaic-virus | Shelf picture | 5dca1c3f.webp | none | none | one |
| 2 | Pepper A | pepper | mosaic-virus | Leaf photo | 564737fa.webp | none | none | one leaf |
| 2 | Pepper A | pepper | mosaic-virus | Stem and roots | a99934ee.webp | 4: L1 Pepper stem; L2 Pepper B stem; L3 Pepper stem ... | none | one, no roots |
| 2 | Rice B | rice | healthy | Shelf picture | 0f996acf.webp | 7: L3 Rice A plant; L3 Rice B plant; L4 Rice A plant ... | none | one |
| 2 | Rice B | rice | healthy | Leaf photo | edbd14e2.webp | none | none | one leaf |
| 2 | Rice B | rice | healthy | Stem and roots | 5e19be64.webp | 7: L3 Rice A stem; L3 Rice B stem; L4 Rice A stem ... | none | many (rice clump) |
| 3 | Cucumber A | cucumber | powdery-mildew | Shelf picture | 07cbe9b7.webp | 2: L3 Cucumber B plant; L3 Cucumber C plant | none | one |
| 3 | Cucumber A | cucumber | powdery-mildew | Leaf photo | 72591076.webp | none | none | one leaf |
| 3 | Cucumber A | cucumber | powdery-mildew | Stem and roots | 347ec86a.webp | 2: L3 Cucumber B stem; L3 Cucumber C stem | none | one, no roots |
| 3 | Cucumber B | cucumber | powdery-mildew | Shelf picture | 07cbe9b7.webp | 2: L3 Cucumber A plant; L3 Cucumber C plant | none | one |
| 3 | Cucumber B | cucumber | powdery-mildew | Leaf photo | 28403620.webp | none | none | one leaf |
| 3 | Cucumber B | cucumber | powdery-mildew | Stem and roots | 347ec86a.webp | 2: L3 Cucumber A stem; L3 Cucumber C stem | none | one, no roots |
| 3 | Cucumber C | cucumber | healthy | Shelf picture | 07cbe9b7.webp | 2: L3 Cucumber A plant; L3 Cucumber B plant | none | one |
| 3 | Cucumber C | cucumber | healthy | Leaf photo | bb34a99d.webp | none | none | one leaf |
| 3 | Cucumber C | cucumber | healthy | Stem and roots | 347ec86a.webp | 2: L3 Cucumber A stem; L3 Cucumber B stem | none | one, no roots |
| 3 | Rice A | rice | rice-brown-spot | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice B plant; L4 Rice A plant ... | none | one |
| 3 | Rice A | rice | rice-brown-spot | Leaf photo | 30509d88.webp | none | none | one leaf |
| 3 | Rice A | rice | rice-brown-spot | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice B stem; L4 Rice A stem ... | none | many (rice clump) |
| 3 | Rice B | rice | healthy | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice A plant; L4 Rice A plant ... | none | one |
| 3 | Rice B | rice | healthy | Leaf photo | 995fd2e7.webp | none | none | one leaf |
| 3 | Rice B | rice | healthy | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice A stem; L4 Rice A stem ... | none | many (rice clump) |
| 3 | Mango A | mango | anthracnose | Shelf picture | 562f1fd9.webp | 2: L3 Mango B plant; L5 Mango plant | none | one |
| 3 | Mango A | mango | anthracnose | Leaf photo | edffd5f2.webp | none | none | one leaf |
| 3 | Mango A | mango | anthracnose | Stem and roots | 060e3658.webp | 2: L3 Mango B stem; L5 Mango stem | none | one |
| 3 | Mango B | mango | healthy | Shelf picture | 562f1fd9.webp | 2: L3 Mango A plant; L5 Mango plant | none | one |
| 3 | Mango B | mango | healthy | Leaf photo | f638e1e1.webp | none | none | one leaf |
| 3 | Mango B | mango | healthy | Stem and roots | 060e3658.webp | 2: L3 Mango A stem; L5 Mango stem | none | one |
| 3 | Pepper | pepper | healthy | Shelf picture | 1ab20bfa.webp | 2: L1 Pepper plant; L2 Pepper B plant | none | one |
| 3 | Pepper | pepper | healthy | Leaf photo | b3ccb56a.webp | none | none | one leaf |
| 3 | Pepper | pepper | healthy | Stem and roots | a99934ee.webp | 4: L1 Pepper stem; L2 Pepper B stem; L2 Pepper A stem ... | none | one, no roots |
| 4 | Tomato A | tomato | late-blight | Shelf picture | 0c7a39be.webp | 6: L1 Tomato plant; L2 Tomato A plant; L2 Tomato B plant ... | none | one |
| 4 | Tomato A | tomato | late-blight | Leaf photo | 941aba34.webp | none | none | one leaf |
| 4 | Tomato A | tomato | late-blight | Stem and roots | f612b2f4.webp | 4: L1 Tomato stem; L2 Tomato B stem; L2 Tomato C stem ... | none | one |
| 4 | Tomato B | tomato | healthy | Shelf picture | 0c7a39be.webp | 6: L1 Tomato plant; L2 Tomato A plant; L2 Tomato B plant ... | none | one |
| 4 | Tomato B | tomato | healthy | Leaf photo | 02593f1a.webp | none | none | one leaf |
| 4 | Tomato B | tomato | healthy | Stem and roots | f612b2f4.webp | 4: L1 Tomato stem; L2 Tomato B stem; L2 Tomato C stem ... | none | one |
| 4 | Pepper A | pepper | sunscald | Shelf picture | 12a1a347.webp | none | none | one |
| 4 | Pepper A | pepper | sunscald | Leaf photo | 3d249f9d.webp | none | none | one leaf |
| 4 | Pepper A | pepper | sunscald | Stem and roots | a99934ee.webp | 4: L1 Pepper stem; L2 Pepper B stem; L2 Pepper A stem ... | none | one, no roots |
| 4 | Rice A | rice | bacterial-leaf-blight | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice A plant; L3 Rice B plant ... | none | one |
| 4 | Rice A | rice | bacterial-leaf-blight | Leaf photo | fd3f819e.webp | none | none | one leaf |
| 4 | Rice A | rice | bacterial-leaf-blight | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice A stem; L3 Rice B stem ... | none | many (rice clump) |
| 4 | Rice B | rice | healthy | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice A plant; L3 Rice B plant ... | none | one |
| 4 | Rice B | rice | healthy | Leaf photo | a14ee6fc.webp | none | none | one leaf |
| 4 | Rice B | rice | healthy | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice A stem; L3 Rice B stem ... | none | many (rice clump) |
| 4 | Corn A | corn | corn-rust | Shelf picture | d535727a.webp | 2: L4 Corn B plant; L5 Corn plant | none | one |
| 4 | Corn A | corn | corn-rust | Leaf photo | 773b4a71.webp | none | none | one leaf |
| 4 | Corn A | corn | corn-rust | Stem and roots | 985d84fa.webp | 2: L4 Corn B stem; L5 Corn stem | none | one |
| 4 | Corn B | corn | healthy | Shelf picture | d535727a.webp | 2: L4 Corn A plant; L5 Corn plant | none | one |
| 4 | Corn B | corn | healthy | Leaf photo | c69c58d9.webp | none | none | one leaf |
| 4 | Corn B | corn | healthy | Stem and roots | 985d84fa.webp | 2: L4 Corn A stem; L5 Corn stem | none | one |
| 4 | Eggplant | eggplant | healthy | Shelf picture | 43e63659.webp | 1: L2 Eggplant plant | none | one |
| 4 | Eggplant | eggplant | healthy | Leaf photo | d41e3146.webp | none | none | one leaf |
| 4 | Eggplant | eggplant | healthy | Stem and roots | 648833d7.webp | 1: L2 Eggplant stem | none | many (3 seedlings) |
| 5 | Banana A (Cavendish) | banana | fusarium-wilt | Shelf picture | 1bc9bf33.webp | 3: L5 Banana B (Cavendish) plant; L5 Banana C (Lakatan) plant; L5 Banana D (Cavendish) plant | none | one |
| 5 | Banana A (Cavendish) | banana | fusarium-wilt | Leaf photo | bdad5ba9.webp | none | none | one leaf |
| 5 | Banana A (Cavendish) | banana | fusarium-wilt | Stem and roots | 5e55bbec.webp | none | none | one |
| 5 | Banana B (Cavendish) | banana | water-stress | Shelf picture | 1bc9bf33.webp | 3: L5 Banana A (Cavendish) plant; L5 Banana C (Lakatan) plant; L5 Banana D (Cavendish) plant | none | one |
| 5 | Banana B (Cavendish) | banana | water-stress | Leaf photo | b2dfe41d.webp | none | none | one leaf |
| 5 | Banana B (Cavendish) | banana | water-stress | Stem and roots | f3b2a2d0.webp | 2: L5 Banana C (Lakatan) stem; L5 Banana D (Cavendish) stem | none | one |
| 5 | Banana C (Lakatan) | banana | sigatoka | Shelf picture | 1bc9bf33.webp | 3: L5 Banana A (Cavendish) plant; L5 Banana B (Cavendish) plant; L5 Banana D (Cavendish) plant | none | one |
| 5 | Banana C (Lakatan) | banana | sigatoka | Leaf photo | cc44fd5b.webp | none | none | one leaf |
| 5 | Banana C (Lakatan) | banana | sigatoka | Stem and roots | f3b2a2d0.webp | 2: L5 Banana B (Cavendish) stem; L5 Banana D (Cavendish) stem | none | one |
| 5 | Rice A ("resistant") | rice | bacterial-leaf-blight | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice A plant; L3 Rice B plant ... | none | one |
| 5 | Rice A ("resistant") | rice | bacterial-leaf-blight | Leaf photo | ab2b01a2.webp | none | none | one leaf |
| 5 | Rice A ("resistant") | rice | bacterial-leaf-blight | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice A stem; L3 Rice B stem ... | none | many (rice clump) |
| 5 | Rice B | rice | healthy | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice A plant; L3 Rice B plant ... | none | one |
| 5 | Rice B | rice | healthy | Leaf photo | 1d17f7b7.webp | none | none | one leaf |
| 5 | Rice B | rice | healthy | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice A stem; L3 Rice B stem ... | none | many (rice clump) |
| 5 | Rice C ("blast-resistant") | rice | rice-blast | Shelf picture | 0f996acf.webp | 7: L2 Rice B plant; L3 Rice A plant; L3 Rice B plant ... | none | one |
| 5 | Rice C ("blast-resistant") | rice | rice-blast | Leaf photo | 5bc90e0e.webp | none | none | one leaf |
| 5 | Rice C ("blast-resistant") | rice | rice-blast | Stem and roots | 5e19be64.webp | 7: L2 Rice B stem; L3 Rice A stem; L3 Rice B stem ... | none | many (rice clump) |
| 5 | Calamansi | citrus | citrus-canker | Shelf picture | 653b4b1c.webp | none | none | one |
| 5 | Calamansi | citrus | citrus-canker | Leaf photo | 9d0845d4.webp | none | none | one leaf |
| 5 | Calamansi | citrus | citrus-canker | Stem and roots | c6aafd0d.webp | none | none | many (pot of seedlings) |
| 5 | Banana D (Cavendish) | banana | healthy | Shelf picture | 1bc9bf33.webp | 3: L5 Banana A (Cavendish) plant; L5 Banana B (Cavendish) plant; L5 Banana C (Lakatan) plant | none | one |
| 5 | Banana D (Cavendish) | banana | healthy | Leaf photo | 4708d54b.webp | none | none | one leaf |
| 5 | Banana D (Cavendish) | banana | healthy | Stem and roots | f3b2a2d0.webp | 2: L5 Banana B (Cavendish) stem; L5 Banana C (Lakatan) stem | none | one |
| 5 | Corn | corn | healthy | Shelf picture | d535727a.webp | 2: L4 Corn A plant; L4 Corn B plant | none | one |
| 5 | Corn | corn | healthy | Leaf photo | fc59a4d4.webp | none | none | one leaf |
| 5 | Corn | corn | healthy | Stem and roots | 985d84fa.webp | 2: L4 Corn A stem; L4 Corn B stem | none | one |
| 5 | Mango | mango | healthy | Shelf picture | 562f1fd9.webp | 2: L3 Mango A plant; L3 Mango B plant | none | one |
| 5 | Mango | mango | healthy | Leaf photo | 301fe3f3.webp | none | none | one leaf |
| 5 | Mango | mango | healthy | Stem and roots | 060e3658.webp | 2: L3 Mango A stem; L3 Mango B stem | none | one |

## (b) Module 2 zoom and journal today

- Closer Inspection (`clinic/ZoomScope.jsx`) shows the leaf photo in `ImageInspector`. The goal line says "Find the sick spot on the leaf. Tap it to circle it." A tap puts a red circle (mark); each mark is sent to `POST /api/missionAttempts/:id/clinic/mark`, which says "good", "near" or "miss". A Hint button (`clinic/spot-hint`, costs points) pulses a ring where to look.
- Scoring (`backend/utils/plantClinic.js`): `CLINIC_POINTS.marks` is 25 points, shared over the real symptom spots (`findings`) of the scoped plants; wrong marks cost `wrongMarkPenalty`; spot hints cost `hintPenalty`. Levels with no findings give the 25 points flat.
- Journal: each tool gives a clue (text, photo). "Add to journal" pins the clue on the plant's page in `clinic/Book.jsx` (desktop: a side panel; tablets and phones: a sheet opened from the Journal button in the dock). No animation; the button turns to "In the journal".

## (c) Module 3 Bug Lab today

- `pest/LensStage.jsx`: a round hand lens moved over the photo, zoom 1x to 8x with a slider, + and -, pinch or wheel. It moves the lens, not the photo, and re-renders on every pointer move (the "clunky zoom").
- Body parts are `features` with a `hotspot` (x, y, r in percent, and the zoom it needs). A ring shows only inside the lens and only at or above that zoom, so most parts have no visible circle until found. Parts without a hotspot are caption chips on the Field Card.
- The key question for a specimen needs one body part category (`needs`). When the found part unlocks the current question, the question layer opens by itself (`PestIdGame.jsx`); otherwise the student must press "Answer question".
- Body parts the key needs but that have no circle at all: **Level 6 Lady beetle, legs** (only a caption chip, so the "Count the legs" question stayed locked unless the student found the chip). All other needed parts have a hotspot, but every circle is hidden until the lens is on it at the right zoom (zoom 3 to 4 for some mouthparts).

| Level | Specimen | Parts the key needs |
|---|---|---|
| 1 | Field rat; Grasshopper; Wolf spider | covering, mouthparts; covering, legs; covering, legs |
| 2 | Rice bug; Fruit fly; Weevil | wings, mouthparts; wings; wings |
| 3 | Brown planthopper; Yellow stem borer; Fall armyworm | wings, mouthparts; wings; wings, legs |
| 4 | Rhinoceros beetle grub; Fall armyworm moth; Thrips | wings, legs; wings; wings |
| 5 | Field rat; House mouse; Tree sparrow | covering, mouthparts (all three) |
| 6 | Lady beetle; Lacewing; Lynx spider | covering, legs (no circle), wings; covering, legs, wings, body; covering, legs |

## (d) "Review scenarios"

A module's mission levels are split by game type in `frontend/src/utils/curriculum.js` (`kind: 'main'` or `'review'`, using `isMainGameLevel` in `constants/gameTypes.js`). Levels that play another game type are "review" levels.

| Place | What it does |
|---|---|
| `pages/student/ModuleMissionPage.jsx` | A second "Review scenarios" section on the level map with its own path of levels; the kicker "Level N · Review scenario". |
| `pages/student/MissionsPage.jsx` | The level dot gets `is-review` and the title "(review scenario)". |
| `pages/student/MissionPlayPage.jsx`, `missions/intro/introContent.js` | "Level N · Review" in the play header and the intro kicker. |
| `utils/curriculum.js`, `services/missionService.js` | Builds the review levels (after the main levels) and counts them toward the mission. |
| `constants/gameTypes.js` | Comment on `isMainGameLevel`. |
| `backend/test/moduleMission.test.js` | Test: "main game levels first, then review scenarios". |
| `backend/scripts/lib/gameInstall.js`, `playableSync.js` | Comments; `playableSync` unpublishes leftover review levels. |
| Docs | `AGRICORE-SYSTEM-DOCUMENTATION.md`, `AGRICORE-4A-AND-SYLLABUS-IMPLEMENTATION-BLUEPRINT.md`. |

There is no separate route or API endpoint for review scenarios: they are ordinary mission levels played at `/student/missions/:id/play`. Not related: "Review lessons" (Continue reading), the dashboard "Review Module N" link and the syllabus `/review` endpoint.
