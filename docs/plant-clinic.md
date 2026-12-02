# Plant Clinic (Module 2)

The Module 2 mission is a plant-clinic investigation game. In each level, farmers bring **client requests** (on the clipboard). The student does four things:

1. Picks plants off the greenhouse shelves.
2. Examines them with tools.
3. Circles symptoms with the zoom scope.
4. Fills in a journal page per plant, matching each client to their plant.

Submitting the journal ends the level.

This document explains the level data, how to add plants, symptoms, tool clues and photos, and how the game is scored and kept secure.

| Where | What |
|---|---|
| `backend/content/plant-clinic/module-2.json` | The 8 levels as installed (level *n* goes on the *n*th main-game level of Module 2) |
| `backend/utils/plantClinic.js` and `frontend/src/utils/plantClinic.js` | The rules (identical copies; a test compares them): public view, tool uses, hints, validation, scoring, review |
| `backend/scripts/install-plant-clinic.js` | The install script (dry run by default, `--apply`, `--restore <backup>`) |
| `frontend/src/components/missions/clinic/` | The game, art, zoom scope, journal, review and instructor preview |

## Levels and lessons

Each level stays linked to its Module 2 topic (lesson), so levels practise one topic each, with difficulty increasing from Level 1 to Level 8.

| Level | Topic | Plants and problems | Clients |
|---|---|---|---|
| 1 | Plant Pathology: healthy vs diseased | Cercospora leaf spot of peanut, bean rust, healthy peanut, bean, pepper, tomato | 2 |
| 2 | Causes: biotic vs abiotic | Zinc deficiency (rice), rice blast, water stress (cucumber), nitrogen deficiency, healthy rice, cucumber, corn, tomato | 3 |
| 3 | Causes: pathogen groups (the microscope arrives) | Mosaic virus (pepper), bacterial wilt (tomato), root-knot nematode (eggplant), water-stress decoy, healthy plants | 3 |
| 4 | Disease cycle: inoculum, incubation, reproduction | Powdery mildew (one cucumber still in its latent period, visible only at 10× to 20×), rice sheath blight (sclerotia), rice blast, healthy plants | 2 |
| 5 | Disease cycle: penetration, spread, survival | Mango anthracnose, banana leaf spot (Sigatoka), citrus canker (entry through leafminer wounds), healthy plants | 3 |
| 6 | Epidemiology: weather and patterns | Late blight (tomato; uses the real photos), bacterial leaf blight (rice, after a typhoon), herbicide drift (abiotic, one edge of the field), bacterial-wilt decoy, healthy plants | 3 |
| 7 | Epidemiology: wind and vectors | Corn rust, rice tungro (green leafhopper), nitrogen deficiency, bean rust, healthy plants | 4 |
| 8 | Variability: races, pathovars, formae speciales | Fusarium wilt TR4 (Cavendish), bacterial leaf blight on a "resistant" variety, rice blast breaking resistance, Sigatoka and water-stress decoys | 4 |

## The tools

| Tool | What it shows | Limit |
|---|---|---|
| Closer Inspection | The zoom scope (1×, 2×, 3×, 5×, 10×, 20×) over one leaf. Tap to put a red circle on a symptom. | None |
| Smell, Touch | A text clue | Per level (`toolLimits`) |
| Underside | The leaf turned over | Per level |
| Roots | The plant lifted out of its pot, or the cut stem | Per level |
| Microscope | A micrograph view (from Level 3) | Per level |
| Compare | The plant beside a healthy one | Per level |

How tools behave:

- A tool used again on the same plant is free.
- A tool with no clue for a plant says "Nothing unusual."
- A **Hint** names a plant worth examining. Each hint costs `hintPenalty` points (at most `hintsPerLevel` hints).

## The tutorial

The game uses the same guided spotlight tutorial component as Module 5 (`components/missions/ipmfarm/CoachTour.jsx`). Its steps are in `components/missions/clinic/clinicTour.js`.

- **Practice plant:** the tutorial adds a built-in *practice tomato* to the shelf. Its clues are worked out in the browser from `DEMO_DATA`, so nothing in the tutorial calls the server, spends a tool use or a hint, or reaches the submitted journal. The server also refuses the practice plant if it is ever sent. The practice plant and its page are removed when the tutorial ends.
- **Steps (17):**
  1. The goal.
  2. The client requests clipboard.
  3. The shelves: **tap the practice tomato**.
  4. The examination table.
  5. The tools and their remaining uses.
  6. Closer Inspection: **press Zoom**.
  7. Circling a symptom: **zoom to 2× and tap the spot**.
  8. Smell: **press Smell**.
  9. Touch.
  10. Underside.
  11. Roots.
  12. Microscope (only where the level has it).
  13. Compare.
  14. The note card: **Add to journal**.
  15. The journal: **pick Sick**.
  16. Finishing the page (symptoms, cause, disease, match to a client, Submit diagnosis).
  17. Hints and their penalty; how scoring and passing (70%) work.

  Hands-on steps (in bold) wait for the action, tick when done, and offer **Show me** after 4 seconds.
- **Keys and buttons:** Enter or → go to the next step, ← goes back, Escape skips. **Skip tutorial** is always shown.
- **When it opens:**
  - Automatically the first time a student starts Level 1.
  - Later levels show only what is new in them: Level 3 introduces the microscope, with a link to replay the full tutorial.
  - Completion is remembered per account in this browser, like Module 5.
  - It can be replayed from the **?** button in the top bar or from the intro's **How to play (tutorial)**.
  - A resumed level does not open it.

## Data format (one level's `scenarioData`)

```jsonc
{
  "title": "Plant Clinic: First Day at the Clinic",
  "instructions": "…",
  "topic": "Plant Pathology: telling healthy plants from diseased plants",
  "tools": { "microscope": false },          // a tool set to false is hidden; the microscope must be true to appear
  "toolLimits": { "smell": 3, "touch": 3, "underside": 4, "roots": 2, "compare": 2, "microscope": 3 },
  "toolPar": 8,                               // tool uses that still earn full efficiency points
  "hintPenalty": 5, "hintsPerLevel": 3, "wrongMarkPenalty": 2,
  "symptomOptions": [{ "id": "leaf-spots", "label": "Leaf spots or lesions (dead tissue)" }],
  "diseaseOptions": [{ "id": "bean-rust", "name": "Bean rust" }],   // include decoys
  "requests": [
    { "id": "q1", "from": "Aling Nena", "role": "peanut grower", "avatar": "nena",
      "text": "My peanut leaves have small brown spots…", "answer": { "plantId": "p1" } }
  ],
  "plants": [
    {
      "id": "p1", "tag": "Peanut A", "crop": "peanut", "shelf": 0,
      "art": { "look": "healthy", "spots": [
        { "id": "s1", "x": 38, "y": 40, "r": 5, "look": "brown-spot", "minZoom": 1 },
        { "id": "d1", "x": 78, "y": 46, "r": 3, "look": "tear", "minZoom": 1 }
      ] },
      "photo": { "base": "/images/inspection/module-2/…-base.jpg", "reveal": "/images/inspection/module-2/…-reveal.jpg" },
      "diagnosis": { "status": "sick", "cause": "fungus", "disease": "peanut-leaf-spot",
                     "pathogen": "Cercospora arachidicola (a fungus)", "symptoms": ["leaf-spots", "chlorosis"] },
      "findings": [{ "spot": "s1", "name": "Brown leaf spot with a yellow halo" }],
      "tools": {
        "scope": "What the zoom scope note says.",
        "underside": { "text": "…", "visual": "spots-through" },
        "touch": "The spots feel dry and papery."
      },
      "why": "Shown on the result screen.",
      "tip": "A management tip from the lesson."
    }
  ]
}
```

### Field reference

- **`crop`**: `tomato`, `pepper`, `eggplant`, `bean`, `peanut`, `rice`, `corn`, `cucumber`, `mango`, `citrus`, `banana`. This chooses the drawing and the leaf shape.
- **`art.look`**: the whole plant. One of `healthy`, `wilted`, `yellow`, `mottled`, `stunted`, `pale`, `scorched`.
- **`art.spots`**: what is drawn on the leaf, in percent of the leaf (0 to 100).
  - `minZoom` is the magnification at which the spot appears. Below it the leaf looks healthy, and the server does not count a circle there.
  - Spots that are **not** listed in `findings` are harmless marks (decoys such as `tear`, `insect-bite`, `dust`, `water-drop`). A circle on one costs `wrongMarkPenalty`.
  - Spot looks: `brown-spot`, `dark-lesion`, `diamond`, `white-powder`, `orange-pustule`, `water-soaked`, `canker`, `yellow-streak`, `necrotic-edge`, `dusty-brown`, `mosaic-patch`, `ooze-drop`, `tear`, `insect-bite`, `dust`, `water-drop`.
- **`diagnosis.cause`**: `fungus`, `oomycete`, `bacterium`, `virus`, `nematode` or `abiotic`. Healthy plants have `{ "status": "healthy" }` only.
- **`tools.<tool>`**: a text, or `{ text, visual, image }`. Leave a tool out to get "Nothing unusual."
  - `underside` visuals: `clean`, `white-fuzz`, `rust`, `powder`, `spots-through`, `ooze`.
  - `roots` visuals: `healthy`, `galls`, `dry`, `rotten`, `ooze` (cut stem in water), `brown-inside` (cross-section with brown strands).
  - `microscope` visuals: `empty`, `virus-none`, `sporangia`, `conidia-chain`, `conidia-pear`, `conidia-sickle`, `conidia-needle`, `rust-spores`, `bacteria`, `nematode`, `acervulus`, `sclerotia`. Give `image` to show a real micrograph instead of the drawing.
  - `compare` visuals: `same`, `different`.
- **Requests**: each request must point to a different sick plant. `avatar` is one of the Module 1 characters: `mila`, `ramon`, `nena`, `jun`.

The mission editor (instructor, Missions) opens Plant Clinic levels in its JSON view and checks them with the same rules (`validateClinicScenario`). "Preview as student" plays the draft locally.

## Adding plants, symptoms and clues

1. Add the plant to `plants`. Give it an `id` (letters, digits, dashes), a `tag`, a `crop`, a `shelf` (0 to 2) and its `art`.
2. Draw its symptoms as `art.spots`. Use small radii (1.2 to 2.5) and a `minZoom` of 5, 10 or 20 for symptoms that should only show up close.
3. List the real symptoms in `findings` (by spot id), and the checklist symptoms in `diagnosis.symptoms`.
4. Write the clues in `tools`, plus `why` and `tip`.
5. To make it a client's plant, add a request whose `answer.plantId` is the plant.
6. Check the data:
   - **Content file:** `node scripts/install-plant-clinic.js` from `backend/`. The dry run validates every level.
   - **One mission:** the mission editor.

## Adding real photos (optional)

The game is complete with drawings; photos replace them without any code change.

1. Put two photos of the **same leaf** in `frontend/public/images/inspection/module-2/`, following the existing base and reveal convention:
   - `…-base.jpg`: the leaf edited to look healthy;
   - `…-reveal.jpg`: the original with symptoms.
2. Add `"photo": { "base": "/images/inspection/module-2/…-base.jpg", "reveal": "/images/inspection/module-2/…-reveal.jpg" }` to the plant.
3. Set the spots' `x`, `y` and `r` in percent of the photo.

How the photo is shown:

- The zoom scope shows the base photo, and the reveal photo through a circle at each spot once its magnification is reached.
- If a photo does not load, the drawing is used.
- The photo is stretched to the square scope, so square photos look best.

Level 6 (late blight) already uses the existing `round-1-base.jpg` and `round-1-reveal.jpg`.

## Scoring and security

The answer key stays on the server:

- **What students receive:** `publicClinic()`. This is the plants, spots, requests and the answer lists, with no diagnosis, no list of which spots are symptoms, and no clues.
- **Tool clues:** come from `POST /api/missionAttempts/:attemptId/clinic/tool`, one use at a time. The server counts uses in the attempt's session and enforces the limits, safely when two requests arrive at once.
- **Hints:** come from `POST /api/missionAttempts/:attemptId/clinic/hint`.
- **Submitting:** `POST /api/missionAttempts` with `{ pages }`. The server refuses unfinished journals, unknown plants, causes, diseases or symptoms, a client answered twice, a second submission, another account's attempt, and submissions without a started attempt.

A level's score (0 to 100, pass mark 70) is made of:

| Part | Points |
|---|---|
| Right plant for each client | 15 |
| Right cause | 10 |
| Right disease | 20 |
| Healthy or sick calls on every page | 10 |
| Symptoms ticked on the clients' plants | 10 |
| Symptoms circled on the clients' plants | 25 |
| Using the tools efficiently (`toolPar`) | 10 |

The first three parts are averaged over the clients. The cause and disease count for the plant the student matched to the client.

What lowers the score:

- **Wrong circles:** −2 each, at most −10. These are circles on healthy tissue, on a harmless mark, or below a symptom's magnification.
- **Hints:** −5 each.
- **Circles on unexamined plants:** they count only on plants the student put under the zoom scope.

XP follows the usual rule: only improvements earn XP.

The result screen reviews every page: what was right, the correct diagnosis and pathogen, the symptoms circled on the leaf (with the magnification each one needed), and the "Why?" and management tip.

## Installing

From `backend/`:

```sh
node scripts/install-plant-clinic.js            # dry run: shows the mapping and validates the content
node scripts/install-plant-clinic.js --apply    # backs up every Module 2 mission to backups/, then installs
node scripts/install-plant-clinic.js --restore backups/module2-before-plant-clinic-<time>.json --apply
```

How the script behaves:

- The main-game levels of Module 2 (identification, inspection or plant clinic) are converted in topic and level order. Each keeps its `_id`, lesson, level number and max XP, so attempts, progress and XP stay linked.
- Review levels of another game type (such as the decision-making "Is It Really a Disease?") are not touched.
- **Fewer than 8 main levels:** the rest are added.
- **More than 8:** the extras are left as they are.
- **Rerunning:** changes nothing.
- **Deleting:** it never deletes anything.
