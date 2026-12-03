# Plant Clinic (Module 2)

The Module 2 mission is a plant-clinic investigation game set in a sunny greenhouse. In each level, farmers send **client requests** (notification cards). The student does four things:

1. Picks plants off the greenhouse shelves.
2. Examines them with five tools.
3. Circles symptoms with the zoom scope.
4. Fills in a page of the **clinic journal** (a book) per plant, matching each client to their plant.

Submitting the journal ends the level.

This document explains the level data, how to add plants, symptoms, tool clues and photos, and how the game is scored and kept secure.

| Where | What |
|---|---|
| `backend/content/plant-clinic/module-2.json` | The 5 levels as installed, and `lessonNumbers` (level *n* goes on the first main-game level of lesson `lessonNumbers[n-1]`) |
| `backend/utils/plantClinic.js` and `frontend/src/utils/plantClinic.js` | The rules (identical copies; a test compares them): public view, tool uses, hints, validation, scoring, review |
| `backend/scripts/install-plant-clinic.js` | The install script (dry run by default, `--apply`, `--restore <backup>`) |
| `frontend/src/components/missions/clinic/` | The game (`PlantClinicGame.jsx`), notification requests (`Notifications.jsx`), the journal book (`Book.jsx`), art, zoom scope, tutorial, review and instructor preview |

## Levels and lessons

There is one level per Module 2 topic (lesson), with difficulty increasing from Level 1 to Level 5. Every level has at least one symptom that only shows at 20×.

| Level | Lesson | Topic | Client plants (problems) | Other plants | Plants | Clients |
|---|---|---|---|---|---|---|
| 1 | 1 | Plant Pathology: healthy vs diseased, the disease triangle | Cercospora leaf spot (peanut), bean rust (a pustule only at 20×) | Healthy peanut, bean, tomato, pepper | 6 | 2 |
| 2 | 3 | Causes: bacteria, nematodes, viruses, abiotic | Bacterial wilt (tomato), root-knot nematode (eggplant; yellowing at 20×), zinc deficiency (rice; a spot at 20×) | Water stress (tomato), mosaic virus (pepper), healthy plants | 8 | 3 |
| 3 | 4 | Disease cycle (the microscope arrives) | Powdery mildew still in its latent period (cucumber; 10× to 20×), sheath blight (rice), anthracnose (mango; 20×) | Powdery mildew (second cucumber), healthy plants | 8 | 3 |
| 4 | 5 | Epidemiology: weather, patterns, speed (Field Notes matter most) | Late blight (tomato; the real photos, 20×), bacterial leaf blight (rice), herbicide drift (tomato) | Corn rust, healthy plants | 8 | 3 |
| 5 | 6 | Variability: races, resistance breakdown, look-alikes | Fusarium wilt TR4 (banana), bacterial leaf blight on a "resistant" rice (ooze at 20×), blast on a "blast-resistant" rice (10× to 20×), Sigatoka (banana; 20×) | Water stress (banana), citrus canker with leafminer (the mixed case), healthy plants | 10 | 4 |

Lesson 2 keeps its decision-making review level ("Is It Really a Disease?"), which this game does not touch.

## The screen

The game is one fixed grid that fills the window under the mission top bar; the page itself never scrolls and no panel overlaps another. The layout is chosen in one place, `components/missions/clinic/clinicLayout.js`, which writes `data-layout` on the game; `clinic.css` arranges the screen from that attribute only.

| Layout | When | Arrangement |
|---|---|---|
| desktop | 1024 px wide and more | Tools (88 px) \| shelves (about 40% of the height) over the stage \| requests over the journal (`clamp(340px, 30vw, 460px)`) |
| tablet | 768 to 1023 px wide | One column: shelves, stage, the tools as a row, then a dock with **Requests** and **Journal** |
| phone | under 768 px wide | Shelves as a strip that scrolls sideways, stage, tools bar, dock |
| landscape | a phone held sideways (height 520 px or less) | Tools strip \| shelves strip over the stage \| **Requests** and **Journal** buttons |

- **Top bar:** the level name (shortened with "…" when needed), progress, **Hint** and **?** (tutorial). Below 1280 px, and on every layout but desktop, Hint, the tutorial and sound go into one **More** menu, so the bar never runs off the screen.
- **Shelves:** every plant fits the shelf box (the number per row and their size are worked out from the box); name tags wrap to two lines and show the full name as a tooltip.
- **Stage:** the round table (or the zoom scope) is scaled to fit its box. The observation note (the last clue, with **Add to journal**) sits beside it on a wide stage and under it on a narrow one; a long clue scrolls inside the note.
- **Requests:** a compact bar (bell with the number of open requests, **Requests**, **See all (n)**) over one card: the request matched to the plant on the table, or the first one still open. **See all** or the card opens every request in a popover over the side column (desktop) or a sheet (tablet and phone), with a backdrop, a close button, Escape to close and focus kept inside. An open card shows the whole message, the field history and **Diagnose this** (which opens the journal on that client's page).
- **Journal:** a book with a cover (the AgriCore sprout and shield), ribbon bookmarks with ticks for finished pages, a summary page, then one page per examined plant: the notes and sketch, then the diagnosis form, with handwritten-style answers and a DONE or SENT stamp. The page area is the only part that scrolls. The two pages sit side by side only when the book is at least 640 px wide (a tablet sheet); otherwise they are stacked. The footer stays at the bottom: a one-line "Still to answer" that opens to the full list, the page arrows (with a page-flip sound) and **Submit diagnosis**. On desktop the book closes to a bar, and the side column narrows to give the stage more room.
- **Sheets** (tablet and phone): slide up from the bottom (80% of the height; from the right on a phone held sideways), with a drag handle, a close button and a backdrop. Only one is open at a time.
- Tap targets are at least 44 px; the screen uses `dvh`, safe-area insets and `overscroll-behavior` so the address bar, notches and pull-to-refresh do not move it.

### Checking the layout

```sh
cd frontend
npm run check:plant-clinic-layout                   # every size below, levels 1 and 5
npm run check:plant-clinic-layout -- --sizes 1366x768,390x844 --shots ../tmp-shots
```

The check is self-contained: it starts the backend on an in-memory database (with a throwaway student and the five levels from `module-2.json`) and Vite, then drives headless Chrome (`puppeteer-core`; set `CHROME_PATH` if Chrome is not found). It never touches the live site. At 1920×1080, 1680×1050, 1536×864, 1440×900, 1366×768, 1280×720, 1024×768, 820×1180, 768×1024, 412×915, 390×844, 360×740, 320×568, 844×390 and 740×360 it examines a plant, opens the journal on its page, opens the requests and the More menu, and checks that:

- the page and the panels have no sideways scrollbar (the phone shelves strip excepted) and the page does not scroll;
- every panel and control is inside the window and at least 44 px;
- no panels overlap, and the note is never over the plant;
- the top bar fits and nothing is cut in its buttons or in a name tag;
- the journal has one scrolling area and its Submit button is visible;
- the popover and sheets stay inside the window, the popover at most 70% high, with focus inside.

It exits with code 1 if anything fails.

## The tools

| Tool | What it shows | Limit |
|---|---|---|
| Closer Inspection (Zoom) | The zoom scope (1×, 2×, 3×, 5×, 10×, 20×) over one leaf. Tap to put a red circle on a symptom; a symptom appears only from its `minZoom`. | None |
| Underside | The leaf turned over (fuzz, rust, powder, ooze) | Per level (`toolLimits.underside`) |
| Stem & Roots | The cut stem and the roots (galls, brown strands, ooze, dry roots) | Per level (`toolLimits.stem`) |
| Microscope | A micrograph view (from Level 3) | Per level (`toolLimits.microscope`) |
| Field Notes | The field history: weather, spread, variety, what the farmer did | None |

The earlier Smell, Touch and Compare tools were removed; the server refuses them.

How tools behave:

- A tool used again on the same plant is free.
- A tool with no clue for a plant says "Nothing unusual."
- Using a tool turns the journal to that plant's page.
- A **Hint** names a plant worth examining. Each hint costs `hintPenalty` points (at most `hintsPerLevel` hints).

## The tutorial

The game uses the same guided spotlight tutorial component as Module 5 (`components/missions/ipmfarm/CoachTour.jsx`). Its steps are in `components/missions/clinic/clinicTour.js`.

- **Practice plant:** the tutorial adds a built-in *practice tomato* to the shelf. Its clues are worked out in the browser from `DEMO_DATA`, so nothing in the tutorial calls the server, spends a tool use or a hint, or reaches the submitted journal. The server also refuses the practice plant if it is ever sent. The practice plant and its page are removed when the tutorial ends.
- **Steps (15 on Level 1; 16 where the level has the microscope):**
  1. The goal.
  2. The client requests (the **Requests** button of the dock on tablets and phones).
  3. The shelves: **tap the practice tomato**.
  4. The examination table.
  5. The tools and their remaining uses.
  6. Closer Inspection: **press Zoom**.
  7. Circling a symptom: **zoom to 2× and tap the spot**.
  8. Underside.
  9. Stem & Roots: **press Stem & Roots**.
  10. Microscope (only where the level has it).
  11. Field Notes.
  12. The sticky note: **Add to journal**.
  13. The journal book: **open it**.
  14. The diagnosis page: **pick Sick**.
  15. Hints and their penalty (where the top bar is compact, the **More** menu opens to show the Hint).
  16. How scoring and passing (70%) work.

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
  "toolLimits": { "underside": 3, "stem": 2 },
  "toolPar": 6,                               // tool uses that still earn full efficiency points
  "hintPenalty": 5, "hintsPerLevel": 3, "wrongMarkPenalty": 2,
  "symptomOptions": [{ "id": "leaf-spots", "label": "Leaf spots or lesions (dead tissue)" }],
  "diseaseOptions": [{ "id": "bean-rust", "name": "Bean rust" }],   // include decoys
  "requests": [
    { "id": "q1", "from": "Aling Nena", "role": "peanut grower", "avatar": "nena",
      "text": "My peanut leaves have small brown spots…",
      "history": "The field history shown when the card is opened.", "answer": { "plantId": "p1" } }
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
        "notes": "Field Notes: rain every afternoon this week…"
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
  - `stem` visuals: `healthy`, `galls`, `dry`, `rotten`, `ooze` (cut stem in water), `brown-inside` (cross-section with brown strands).
  - `microscope` visuals: `empty`, `virus-none`, `sporangia`, `conidia-chain`, `conidia-pear`, `conidia-sickle`, `conidia-needle`, `rust-spores`, `bacteria`, `nematode`, `acervulus`, `sclerotia`. Give `image` to show a real micrograph instead of the drawing.
  - `scope` and `notes` are text only.
- **Requests**: each request must point to a different sick plant, and has a `history` (shown on the open card). `avatar` is one of the Module 1 characters: `mila`, `ramon`, `nena`, `jun`.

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

Level 4 (late blight) already uses the existing `round-1-base.jpg` and `round-1-reveal.jpg`.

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

- Level *n* goes on the **first** main-game level (identification, inspection or plant clinic) of lesson `lessonNumbers[n-1]`. Each keeps its `_id`, lesson, level number and max XP, so attempts, progress and XP stay linked.
- **Other main-game levels** of Module 2 are set `isPublished: false`. They are kept with all their attempts and XP, but students no longer see or start them, and they are not counted in the level map, module progress, "Next level", module clearing or the dashboard. Instructors still see them, marked "Unpublished".
- Review levels of another game type (such as the decision-making "Is It Really a Disease?") are not touched.
- **A lesson without a main level:** a level is added for it.
- **Rerunning:** changes nothing ("Everything is already installed").
- **Deleting:** it never deletes anything.
- **`--restore`:** puts back each mission's game type, scenario data, published flag and max XP from the backup.
- **XP:** the script never changes max XP. In the live install every kept level already had student XP, so each keeps its 150 XP, and the Module 2 main game now offers 5 × 150 = 750 XP instead of 8 × 150 = 1,200. No student loses earned XP: XP from the unpublished levels stays in their totals.
