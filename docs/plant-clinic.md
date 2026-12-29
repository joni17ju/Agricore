# Plant Clinic (Module 2)

The Module 2 mission is a plant-clinic investigation game set in a sunny greenhouse. In each level, farmers send **client requests** (notification cards). The student does four things:

1. Picks plants off the greenhouse shelves.
2. Examines them with five tools.
3. Looks closely at each leaf with the zoom scope (observe only: nothing is tapped on the leaf).
4. Fills in a page of the **clinic journal** (a book) per plant, matching each client to their plant, and **submits each page on its own**.

A submitted page is locked and its client's request is crossed out. When the last client is crossed out, the level **completes by itself**: a short "All clients helped!" celebration, then the **result panel**.

## Submitting page by page

- **Submit diagnosis** sits in the footer of each plant's page. It is enabled when the page is complete: Healthy or Sick and a choice in **Match to client request** (a client, or None for a plant no client asked about), and for a sick plant also the symptoms, the likely cause and the disease. A client can bring a plant that turns out to be healthy, so a Healthy page can answer a client too. The footer says exactly what is still needed.
- Pressing it opens a confirmation ("Submit this diagnosis? You cannot change it after you submit.", **Review** or **Submit**). On Submit, the page goes to the server and is **locked**: the form is read-only, a SUBMITTED stamp lands on the page, the bookmark gets a check, and the plant on the shelf gets a **Diagnosed** badge. Nothing says yet whether it was right.
- A client can be matched to only one submitted page: in the selector, clients already answered are disabled and marked **Answered**. A healthy page needs no client.
- **The counting rule** (one function, `clinicProgress()` in `utils/plantClinic.js`, used by the browser and the server): a client is answered when ONE submitted page is matched to them, whatever the page says (Healthy or Sick, right or wrong). The top bar ("1/2 diagnosed"), the bell, the crossed-out requests, the completion check and the automatic completion all use it. Pages matched to no client are extra practice: they are scored as before but do not count and never block the level.
- **Older attempts:** a Healthy page submitted before Healthy pages could answer a client has no client match. Progress is always counted from the submitted pages. On Resume, such a page shows its match selector once (**Save the client match**). The server accepts that one change and nothing else, so the attempt can still be completed.
- **Crossing out:** the matched request turns gray, a line is drawn across its message (instantly under reduced motion), its chip reads **Answered** with a check, and it moves to the bottom of the list. The bell count and the top bar progress ("1/2 diagnosed") go down and up; the bell rings once and a toast says "Diagnosis submitted for Jun". The line only means the client was answered, not that the answer was right.
- **Completing the level:** submitting the last client's page plays a short "All clients helped!" celebration (about 1.5 seconds, a stamp and soft confetti; a tap or any key skips it; still under reduced motion) while the server completes the level, then the result panel opens. No click is needed. Draft pages that were never submitted do not count.
- **If completing fails** (no network, a server error), the message "We could not load your results. Try again." offers **Retry**, and **Finish level** stays in the top bar and on the summary page as a fallback. The submitted pages stay locked on the server, and completing is idempotent: a retry after a lost reply returns the same result and never records a second attempt; a server error leaves the attempt open so the retry can complete it.
- Locked pages stay locked after a refresh or Resume. On Resume the game also asks the server for the locked pages (`GET /api/missionAttempts/:attemptId/clinic`), so they come back even when the browser's saved copy is gone.

## Results on every journal page

When the level completes the server returns, for the first time, each page's verdicts and the correct answers.

### The result panel

A big panel in the game's style: up to min(1180 px, 94% of the width) and 92% of the height on laptops and desktops, nearly the whole screen on tablets, and a full-screen sheet on phones (in landscape too). It opens on a **one-screen summary**; the details of each diagnosis are one tap away. The end buttons sit in a sticky bar at the bottom.

**The summary** (no scrolling from 1366×768 up):

- *Left:* the score ring (180 px; 130 to 150 px on laptop-height windows), Passed or Not yet with the pass mark, stars, XP earned, best score, the feedback line, and why there is no new XP when there is none. The score and totals count up gently (instantly under reduced motion).
- *Right:* three big tiles (Correct, Wrong, Guesses) and one card per diagnosis: the plant, its name, "for <client>", the "x of 5 correct" badge, "points · XP", and a small check or cross for each part. Each card is a button ("Peanut A, 2 of 5 correct, 19 of 45 points, open details").
- *Under them:* the whole-level line (tool use, hints, score), the clients as small crossed-out names with "Solved correctly" or "Needs another look" (only where there is room), and one short "What to improve" line.
- *Buttons:* Play again (Retry level until the level is passed), Review my journal, Next level (or Finish module and Continue), Back to module missions. The primary one is highlighted: Next level or Finish module when passed, Retry level when not.
- *Phones:* the ring beside its facts, the three tiles, the cards as a one-column list (the ring, the totals and the first two diagnoses fit on a 390×844 screen), and a two-by-two button bar.

**The details** (a drawer inside the panel; a full page with a back arrow on phones):

- The points part by part, with a check, a cross, or an amber mark when partly right.
- Each hidden symptom (found or missed) and any circles on healthy tissue.
- Your answer beside the correct one, only for the wrong fields.
- Guess or Lucky guess, the leaf with the missed symptoms dashed, Why?, the XP share and the full tips.
- Previous and next arrows, and **Back to summary**. Escape closes the details first, then the panel.

The full content of each part:

- **Header:** "Level complete", the level name, the score as a ring, Passed or Not yet (pass mark 70%), stars (one for passing, two from 85%, three from 95%), the XP earned and the best score.
- **Summary strip:** "Correct: x, Wrong: y, Guesses: z" and a message based on the result.
- **Feedback** at the top, different for passed and not passed (for example "Great diagnosing! You found the hidden symptoms." or "Good start. Use Closer Inspection and the Microscope to catch hidden signs, then try again.").
- **Points and XP:** each diagnosis shows its points out of its possible points, part by part (Healthy or Sick call, symptoms ticked, likely cause, disease name, client match), and a line for each hidden symptom (found: +points; missed: 0), plus circles on healthy tissue (a small penalty). Tool use and hints are counted for the whole level.
  - These parts are the same server scoring as before, rounded to whole points so they add up exactly to the score (`breakdown.points`). There are no new weights.
  - **XP earned** is the XP the attempt added to the account (only improvements earn XP). Each diagnosis's share of it is proportional to its points and rounded so the shares add up exactly (`xpShares()`, display only).
  - With 0 XP the panel says why ("No new XP this time: beat your best score of 84% to earn more." or "No XP this time: score 70% or more to earn XP.") and the XP earned on the level so far.
- **Your diagnoses:** a row per submitted plant: thumbnail, name, the client it answered, its badge ("4 of 5 correct") and a check or cross per field. A row opens to your answer beside the correct answer, the Guess or Lucky guess tags, the "Why?" and the leaf with the missed symptoms dashed.
- **Your clients:** each request, still crossed out, with "Solved correctly" (right plant, cause and disease) or "Needs another look".
- **What to improve:** two or three tips from what went wrong (circling symptoms, matching clients, telling causes apart, guesses, tool use) and the lesson's management tips.
- **Buttons** (the shared end-of-level row, once): **Review my journal** (closes the panel and opens the book on its summary page), **Play again** (**Retry level** until the level is passed; a fresh attempt, the best score is kept), **Next level** when passed and another level is open (otherwise disabled with "Score 70 or more to unlock level N."), **Finish module** and **Continue to Module 3** only after the last level when unlocked, and **Back to module missions**. When not passed, Retry level is the main button.
- Closing it (the close button or Escape) gives focus to **Results** in the top bar, which reopens it. After a refresh, the intro offers **See my results**, which opens the panel from the server's result (`GET /api/missionAttempts/:attemptId/clinic/result`); a completed level cannot be played again except with Retry level. The exit dialog does not show once the level is completed, and the shell's separate result screen is not used for this game.

### The journal after completion

The book's pages show the same server data:

- Each field shows its points beside its check or cross, the notes page lists each hidden symptom with its points, and the summary page shows the points and the XP earned: the same numbers as the panel.
- **Each page:** a badge in the corner ("4 of 5 correct", green when all are right, amber for half or more, red below), a check or a cross beside each field (Healthy or sick, Symptoms, Likely cause, Disease, Client match), the correct answer in a green tag beside each wrong field, a "Why?" line from the lesson, and on the leaf the symptoms that were missed as dashed circles beside the student's red circles.
- **Guess:** a field answered on a page with **no clue pinned from any tool for that plant** (so also when no tool was used). A right guess is a **Lucky guess**, with the tip "Use the tools to be sure". Guess tags are for learning only and do not change the score.
- **Symptoms field:** marked right only when the ticks are exactly the plant's symptoms. The score still gives partial credit for them, as before.
- **The summary page:** every plant with its badge, the totals "Correct: x, Wrong: y, Guesses: z", a message, and **See level results**, which reopens the result panel.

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
- **Journal:** a book with a cover (the AgriCore sprout and shield), ribbon bookmarks with ticks for finished pages, a summary page, then one page per examined plant: the notes and sketch, then the diagnosis form, with handwritten-style answers and a SUBMITTED stamp once the page is submitted. The page area is the only part that scrolls. The two pages sit side by side only when the book is at least 640 px wide (a tablet sheet); otherwise they are stacked. The footer stays at the bottom: a one-line "Still needed" for that page (or how many clients are answered, on the summary), the page arrows (with a page-flip sound) and that page's own **Submit diagnosis**. On desktop the book closes to a bar, and the side column narrows to give the stage more room.
- **Sheets** (tablet and phone): slide up from the bottom (80% of the height; from the right on a phone held sideways), with a drag handle, a close button and a backdrop. Only one is open at a time.
- Tap targets are at least 44 px; the screen uses `dvh`, safe-area insets and `overscroll-behavior` so the address bar, notches and pull-to-refresh do not move it.

### Checking the layout

```sh
cd frontend
npm run check:plant-clinic-layout                   # every size below, levels 1 and 5
npm run check:plant-clinic-layout -- --sizes 1366x768,390x844 --shots ../tmp-shots
```

The check is self-contained: it starts the backend on an in-memory database (with a throwaway student and the five levels from `module-2.json`) and Vite, then drives headless Chrome (`puppeteer-core`; set `CHROME_PATH` if Chrome is not found). It never touches the live site. At 1920×1080, 1680×1050, 1536×864, 1440×900, 1366×768, 1280×720, 1024×768, 820×1180, 768×1024, 412×915, 390×844, 360×740, 320×568, 844×390 and 740×360 it examines a plant, opens the journal on its page, fills and submits it (the confirmation), opens the requests (with that client crossed out) and the More menu, then submits the other clients' pages (the level completes by itself), checks the result panel, opens the results in the book, and checks that:

- the page and the panels have no sideways scrollbar (the phone shelves strip excepted) and the page does not scroll;
- every panel and control is inside the window and at least 44 px;
- no panels overlap, and the note is never over the plant;
- the top bar fits and nothing is cut in its buttons or in a name tag;
- the journal has one scrolling area and its Submit button is visible;
- the result badge, field marks and answer tags stay inside the page and never cover the plant's name tag;
- the result panel is a dialog inside the window with one scroll area, its buttons in a bar below the content, 44 px buttons, and one panel and one button row;
- the popover and sheets stay inside the window, the popover at most 70% high, with focus inside.

It exits with code 1 if anything fails.

## The tools

| Tool | What it shows | Limit |
|---|---|---|
| Closer Inspection (Zoom) | A real leaf photo in the zoom viewer (1× to 4×), to observe only. Drag to move, pinch, wheel, the + and - buttons, Reset or a double tap to zoom. The observation card under the photo ("Bean A · Leaf: ...") gives the clue to pin with Add to journal. | None |
| Stem & Roots | A real photo of the stem and roots of the same kind of plant, in the round examination glass, with the same zoom as the leaf | None (its uses still count for `toolPar`) |
| Microscope | A micrograph view (from Level 3) | Per level (`toolLimits.microscope`) |
| Field Notes | The field history: weather, spread, variety, what the farmer did | None |

The earlier Smell, Touch, Compare and Underside tools were removed; the server refuses them. The signs the Underside used to show (spores, rust powder, aphid skins) are in the zoom clue or the Field Notes instead, so every level can still be solved.

How tools behave:

- A tool used again on the same plant is free.
- A tool with no clue for a plant says "Nothing unusual."
- Using a tool turns the journal to that plant's page.
- A **Hint** names a plant worth examining. Each hint costs `hintPenalty` points (at most `hintsPerLevel` hints).
- The **Hint** button on the zoom viewer uses the same hints (same cost, same count): it pulses the area of a sick spot once and zooms there, or says the leaf may be healthy.

## The zoom viewer

The leaf photo shows in `ImageInspector` (`frontend/src/components/common/ImageInspector.jsx`), which `ZoomScope` wraps.

- One finger or the mouse drags the photo; two fingers pinch; the wheel zooms toward the pointer. Zoom goes from 1× to 4×.
- A double tap switches between 1× and 2.5×. The +, - and Reset buttons are at least 44 px.
- At 1× the photo covers the view and gives a little (elastic) when dragged; zoomed in, it can not be dragged past its edges.
- Keys: arrows move, + and - zoom, 0 resets.
- Pointer events with `setPointerCapture`. Only the photo has `touch-action: none`, so the page still scrolls outside it.
- A drag always moves the photo; a tap does nothing on the leaf.
- Nothing is drawn on the photo: no hotspots, no rings.
- The first time, a hint says "Drag to move. Pinch or use + and - to zoom."
- On phones the viewer is about 55 to 60 dvh tall.

Why the old lens did not drag: it clamped its centre with `half = 50 / zoom`, which pinned the centre at 50, 50 at 1×, and the lens had no `touch-action` rule, so the browser took the touch as a page scroll.

## Feedback

- There is no goal line over the photo and no "find the spots" hint.
- "Add to journal": the clue chip flies into the journal (on phones into the Journal button), the journal bounces, its clue counter pops and the new entry glows; the button turns to "Added". With reduced motion only the entry glows. Sounds follow the mute switch.
- A row of leaf icons in the top bar shows how many requests are diagnosed.
- The result panel shows "Leaves you got right": the leaf photos of the pages that were all right.
- No timers or lives, unlimited tries. Scoring did not change.

## The tutorial

The game uses the same guided spotlight tutorial component as Module 5 (`components/missions/ipmfarm/CoachTour.jsx`). Its steps are in `components/missions/clinic/clinicTour.js`.

- **Practice plant:** the tutorial adds a built-in *practice tomato* to the shelf. Its clues are worked out in the browser from `DEMO_DATA`, so nothing in the tutorial calls the server, spends a tool use or a hint, or reaches the submitted journal. The server also refuses the practice plant if it is ever sent. The practice plant and its page are removed when the tutorial ends.
- **Practice client:** while the tutorial runs, a *Practice client* request is added to the list; the practice page answers it, and submitting it only locks the page in the browser.
- **Steps (18 on Level 1; 19 where the level has the microscope):**
  1. The goal.
  2. The client requests (the **Requests** button of the dock on tablets and phones).
  3. The shelves: **tap the practice tomato**.
  4. The examination table.
  5. The tools and their remaining uses.
  6. Closer Inspection: **press Zoom**.
  7. Circling a symptom: **zoom to 2× and tap the spot**.
  8. Stem & Roots: **press Stem & Roots**.
  9. Microscope (only where the level has it).
  10. Field Notes.
  11. The sticky note: **Add to journal**.
  12. The journal book: **open it**.
  13. The diagnosis page: **pick Sick**.
  14. Fill the page: **tick a symptom, choose the cause and disease, match the Practice client**.
  15. **Submit diagnosis**, then **Submit** in the confirmation (a demo: nothing is sent or scored).
  16. The Practice client is crossed out and the bell counts one fewer.
  17. The results: they appear by themselves once every client is done, and reopen from Results at the top.
  18. Hints and their penalty (where the top bar is compact, the **More** menu opens to show the Hint).
  19. How scoring and passing (70%) work.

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
  "toolLimits": { "stem": 2 },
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
  - With a real leaf photo, the spots are hotspot regions: one forgiving ellipse (`rx`, `ry`) per symptom, at most 2 per leaf, each at least 8 (a 48 px target on a 360 px screen), and a circle counts within 3 of the edge. They stay on the server.
  - A drawn leaf can also have harmless marks that are not in `findings` (`tear`, `insect-bite`, `dust`, `water-drop`). A circle on one costs `wrongMarkPenalty`.
  - Spot looks: `brown-spot`, `dark-lesion`, `diamond`, `white-powder`, `orange-pustule`, `water-soaked`, `canker`, `yellow-streak`, `necrotic-edge`, `dusty-brown`, `mosaic-patch`, `ooze-drop`, `tear`, `insect-bite`, `dust`, `water-drop`.
- **`diagnosis.cause`**: `fungus`, `oomycete`, `bacterium`, `virus`, `nematode` or `abiotic`. Healthy plants have `{ "status": "healthy" }` only.
- **`tools.<tool>`**: a text, or `{ text, visual, image }`. Leave a tool out to get "Nothing unusual."
  - `stem` visuals: `healthy`, `galls`, `dry`, `rotten`, `ooze` (cut stem in water), `brown-inside` (cross-section with brown strands).
  - `microscope` visuals: `empty`, `virus-none`, `sporangia`, `conidia-chain`, `conidia-pear`, `conidia-sickle`, `conidia-needle`, `rust-spores`, `bacteria`, `nematode`, `acervulus`, `sclerotia`. Give `image` to show a real micrograph instead of the drawing.
  - `scope` and `notes` are text only.
- **Requests**: each request must point to a different sick plant, and has a `history` (shown on the open card). `avatar` is one of the Module 1 characters: `mila`, `ramon`, `nena`, `jun`.

The mission editor (instructor, Missions) opens Plant Clinic levels in its JSON view and checks them with the same rules (`validateClinicScenario`). "Preview as student" plays the draft locally.

## Adding plants, symptoms and clues

1. Add the plant to `plants`. Give it an `id` (letters, digits, dashes), a `tag`, a `crop`, a `shelf` (0 to 2) and its `art`.
2. Mark its symptoms as `art.spots`: at most 2 hotspot regions on the leaf photo (the cluster seen at 1×, and the one symptom that needs 20×), each with `rx` and `ry` of at least 8.
3. List the real symptoms in `findings` (by spot id), and the checklist symptoms in `diagnosis.symptoms`.
4. Write the clues in `tools`, plus `why` and `tip`.
5. To make it a client's plant, add a request whose `answer.plantId` is the plant.
6. Check the data:
   - **Content file:** `node scripts/install-plant-clinic.js` from `backend/`. The dry run validates every level.
   - **One mission:** the mission editor.

## Real plant photos

The plants are real photographs: a cut-out of the whole plant stands in the drawn pot, and real close-ups show in the tools. The scene, the pots, the tools, the requests, the journal and the scoring are the same as with drawings.

### What each plant can have

In a plant's data, `photos` holds up to three views and their credits:

```json
"photos": {
  "plant": { "src": "/images/inspection/module-2/c/0c7a39be.webp", "small": "/images/inspection/module-2/c/0c7a39be-s.webp", "w": 1542, "h": 1600, "anchor": [0.33, 1], "scale": 1, "flip": false },
  "leaf": { "src": "/images/inspection/module-2/c/941aba34.webp", "small": "/images/inspection/module-2/c/941aba34-s.webp", "w": 1600, "h": 1600 },
  "stem": { "src": "/images/inspection/module-2/c/b82f169e.webp", "small": "/images/inspection/module-2/c/b82f169e-s.webp", "w": 1600, "h": 1600 },
  "credits": [{ "view": "plant", "author": "…", "licence": "CC BY-SA 4.0", "licenceUrl": "…", "source": "…" }]
}
```

- **plant:** a transparent cut-out (WebP with alpha). `anchor` is where the stem base is, as a fraction of the picture (x, y). `scale` makes a plant smaller (0.74 for a stunted plant). `flip` mirrors it, so two plants from the same photo look different.
- **leaf:** the square close-up the hand lens (Closer Inspection) shows. The hotspot regions (`x`, `y`, `rx`, `ry`) are percent of this photo.
- **stem:** the close-up Stem & Roots shows (a cut stem or the roots). Every plant has one; healthy plants of a crop share one real healthy photo.
- A view with no photo uses the drawing. So does a photo that cannot load.

### How a cut-out sits in the pot

- The picture fits a box above the pot (up to 104 by 100 units of the 120 by 150 drawing), times `scale`.
- Its anchor is put on the soil line (x 60, y 106), just behind the pot's front rim. The pot is drawn after the plant, so the rim hides where the photo was cut.
- A soft contact shadow sits on the soil under the plant.
- A very light warm colour grade and a thin soft light edge (an SVG filter) help the photo sit in the drawn scene.
- A neutral placeholder shows until the photo has loaded. The shelf uses the small file (600 px); the examination table uses the full one.
- Only the next plant's full photo is loaded ahead; the others load when they are opened.

### No answers before submitting

- File names are 8 random letters and digits (for example `c7f3a1e9.webp`). They never name the disease.
- Students get the whole-plant cut-out with the level (`publicClinic`). A leaf, stem or roots photo comes only in the reply of the tool that shows it, like the clue text.
- Alt text is neutral: the plant's name tag (for example "Tomato D"), "Leaf of the client's plant" and "Stem and roots of the client's plant".
- Credits are sent only with the results after the level (the review rows). The full list of which file shows what, with its source, is in `backend/content/plant-clinic/photos-manifest.json`, which is never served.
- Every plant has a real whole plant, leaf and stem photo, and the plants of a crop share one whole-plant cut-out (mirrored or smaller) wherever the symptom does not show on the whole plant, so a photo rarely singles out a sick plant.
- The hotspot regions of a photo leaf are never sent to the browser; the review rings come with the results.

### Photo rules

- Real photographs only: no 3D, no AI made or AI edited pictures, no drawings.
- Licences: CC0, public domain, CC BY or CC BY-SA. Never NC, ND or "all rights reserved".
- No faces, watermarks, text, labels or logos in the picture. Crop or erase them.
- The symptom must be clearly visible and match the level's diagnosis.
- Leaf photos: at least 1200 px on the long side, square or 4:3 (either way), WebP of about 150 to 300 KB (at most 400 KB), with a 600 px small copy. Other views: at most 150 KB.
- Every card has its own leaf photo. No two cards share a photo, and no two photos are the same or nearly the same (checked by SHA-1 and a perceptual hash, plain and mirrored).
- Hotspots are made from the photo by image processing (a lesion colour mask grown from the symptom positions, then a padded ellipse) and checked on one overlay contact sheet. The smallest real features count only from 2×.

### Checking

```bash
cd backend
npm run check:inspection-photos
npm run check:plant-clinic
```

`check:plant-clinic` checks the leaf photos of every card: a real file of at least 1200 px on the long side and under 400 KB with its small copy, no shared photo, no exact or near duplicate, the credits file up to date with allowed licences only, and no card on a retired photo.

It checks that every file exists, its size (at most 150 KB) and pixel size, square close-ups, transparent cut-outs, the anchor, the manifest entry and licence, the credits, opaque names, no unused files, and that nothing a student gets before submitting names the answer. It also checks that every plant has a real plant, leaf and stem photo, that no Underside tool data is left, that each leaf has at most 2 hotspots of at least 8, that no original photo name appears in the public data or client code, and that no answer (pathogen, finding or explanation) is in the frontend source or built bundle.

### Installing the photos

```bash
cd backend
node scripts/install-clinic-photos.js            # dry run
node scripts/install-clinic-photos.js --apply    # backup in backups/, then update
node scripts/install-clinic-photos.js --restore backups/module2-before-clinic-photos-<time>.json --apply
```

It only updates levels that are already Plant Clinic levels, keeping their ids, level numbers, max XP, attempts and progress. A second run says "Everything is already installed: nothing to change." A play that was started before the update and has pages that name a replaced plant or disease is restarted with a clear message.

### Clients changed to match the photos

No good free photo was found for four clients, so they were changed within the same cause group and lesson:

| Level | Before | Now | Why |
|---|---|---|---|
| 2 | Eggplant A, root-knot nematode | Tomato D, root-knot nematode | The galled roots photo is of tomato. |
| 2 | Rice A, zinc deficiency | Pepper B, zinc deficiency (yellow between green veins) | No free photo of zinc deficient rice. |
| 3 | Rice A, sheath blight | Rice A, rice brown spot (fungus; survives on seed and stubble) | No clear free sheath blight photo. |
| 4 | Tomato C, herbicide drift | Pepper A, sunscald (abiotic, no spread) | No free photo of herbicide injury. |

Rice blast in Level 5 now shows node blast (black, rotted joints on the stem).

### Clients, plants and sources

Each diagnosis was checked against an extension, university or government fact sheet. Two clients need an instructor to confirm the case before the course runs.

| Level | Client | Plant | Condition | Symptom shown | Checked against | Note |
|---|---|---|---|---|---|---|
| 1 | Aling Nena | Peanut A | Cercospora leaf spot of peanut | Brown leaf spot with a yellow halo | [source](https://content.ces.ncsu.edu/early-leaf-spot-of-peanut-1) |  |
| 1 | Jun | Bean B | Bean rust | Rust-brown pustules | [source](https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/bean-rust) |  |
| 2 | Jun | Tomato A | Bacterial wilt | The leaves are green but limp. No spots, no powder, no fuzz. | [source](https://content.ces.ncsu.edu/bacterial-wilt-of-tomatoes) |  |
| 2 | none | Tomato C | Water stress (drought) | The stem is clean inside; healthy white roots in soil that is dry and cracked. | [source](https://extension.umd.edu/resource/wilting-vegetable-plants) |  |
| 2 | Mang Ramon | Tomato D | Root-knot nematode | The leaves are a little pale and small for the plant's age. No spots, no fuzz, no powder. | [source](https://content.ces.ncsu.edu/root-knot-nematode-of-tomato) |  |
| 2 | Mang Ramon | Pepper B | Zinc deficiency | Yellow leaf tissue between green veins | [source](https://content.ces.ncsu.edu/the-importance-of-zinc-in-vegetable-crop-nutrition-in-north-carolina) | needs instructor confirmation |
| 2 | none | Pepper A | Mosaic virus | Light and dark green mosaic on a puckered leaf | [source](https://ipm.ucanr.edu/agriculture/peppers/potyvirus-mosaic-diseases/) |  |
| 3 | none | Cucumber A | Powdery mildew | White powdery mildew colonies | [source](https://extension.umn.edu/diseases/powdery-mildew-cucurbits) |  |
| 3 | Aling Nena | Cucumber B | Powdery mildew | Faint first white powdery patches | [source](https://extension.umn.edu/diseases/powdery-mildew-cucurbits) |  |
| 3 | Mang Ramon | Rice A | Rice brown spot | Oval brown spot with a grey centre | [source](https://apps.lucidcentral.org/ppp_v9/pdf/web_full/rice_brown_leaf_spot_427.pdf) |  |
| 3 | Jun | Mango A | Mango anthracnose | Dark anthracnose lesion | [source](https://www.ctahr.hawaii.edu/nelsons/mango/Mango%20anthracnose.htm) |  |
| 4 | Jun | Tomato A | Late blight | Large brown dead area (blight) | [source](https://content.ces.ncsu.edu/tomato-late-blight) |  |
| 4 | Aling Nena | Pepper A | Sunscald (sun and heat injury) | The leaves facing the sun are bleached pale, almost white and papery. No spots with rings, no fuzz and no powder. | [source](https://extension.umd.edu/resource/sunscald-vegetable-leaves) |  |
| 4 | Mang Ramon | Rice A | Bacterial leaf blight of rice | Long yellow-white stripe on the leaf | [source](https://dbmp.philrice.gov.ph/CPD/BLB/BLB.html) |  |
| 4 | none | Corn A | Corn rust | Rust pustules | [source](https://crops.extension.iastate.edu/common-rust) |  |
| 5 | Jun | Banana A (Cavendish) | Fusarium wilt of banana (Panama disease) | Yellowing and dying from the leaf edge | [source](https://apps.lucidcentral.org/ppp_v9/pdf/web_full/banana_fusarium_wilt_176.pdf) |  |
| 5 | none | Banana B (Cavendish) | Water stress (drought) | Dry soil; the trunk is clean inside, with no brown strands. | [source](https://extension.umd.edu/resource/wilting-vegetable-plants) |  |
| 5 | Aling Nena | Banana C (Lakatan) | Banana leaf spot (Sigatoka) | Dark streaks on the leaf | [source](https://apps.lucidcentral.org/ppp_v9/pdf/web_full/banana_black_sigatoka_002.pdf) |  |
| 5 | Mang Ramon | Rice A ("resistant") | Bacterial leaf blight of rice | Blighted yellow-white leaf | [source](https://dbmp.philrice.gov.ph/CPD/BLB/BLB.html) |  |
| 5 | Mang Ramon | Rice C ("blast-resistant") | Rice blast | Black, rotted joint (node) on the stem | [source](https://www.philrice.gov.ph/wp-content/uploads/2023/02/Major-diseases-of-the-rice-plant-in-the-Philippines.pdf) | needs instructor confirmation |
| 5 | none | Calamansi | Citrus canker | Raised corky canker with a yellow halo | [source](https://www.aphis.usda.gov/plant-pests-diseases/citrus-diseases/citrus-canker) |  |

The Level 2 Pepper A close-up is a pepper with tomato chlorotic spot virus (spread by thrips), while its notes mention aphid skins. Both are mosaic viruses, but an instructor may want to confirm the wording.

### Photo credits

The full list is `backend/content/plant-clinic/plantClinicCredits.json` (made by `node scripts/build-clinic-credits.js`; `--check` tells if it is out of date). It stays on the server because photo titles name the diseases.

- In the game, "Photo credits" (in the top bar, or the More menu on small screens) says where the photos come from.
- Each photo's author and licence show with the results, after the level.

| File | View | Used for | Author | Licence | Source |
|---|---|---|---|---|---|
| `02593f1a` | leaf | L4 Tomato B | zebedeugalinha, some rights reserved (CC BY) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/photos/476534311) |
| `1d17f7b7` | leaf | L5 Rice B | Вячеслав Юсупов, some rights reserved (CC BY) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/photos/334082074) |
| `203dd16a` | leaf | L2 Pepper B | Dacnoh | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Capsicum_annuum_clorosis.jpg) |
| `24810690` | leaf | L2 Tomato A | Clemson University, USDA Cooperative Extension Slide Series | [Public domain](https://creativecommons.org/publicdomain/mark/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Ralstonis_wilt_symptom.jpg) |
| `28403620` | leaf | L3 Cucumber B | Schlaghecken Josef | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Zucchini_Echter-Mehltau_Schlaghecken.jpg) |
| `2d54e6e5` | leaf | L1 Pepper | Dacnoh | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Capsicum_annuum_clorosis.jpg) |
| `2f7abd35` | leaf | L2 Tomato B | Henry Heatly from Chicago, United States of America | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) | [source](https://commons.wikimedia.org/wiki/File:Mr._Stripey_Heirloom_Tomato_leaf.jpg) |
| `301fe3f3` | leaf | L5 Mango | Forest &amp; Kim Starr | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) | [source](https://commons.wikimedia.org/wiki/File:Starr_080117-2182_Mangifera_indica.jpg) |
| `30509d88` | leaf | L3 Rice A | William M. Brown Jr., Bugwood.org | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Helminthosporium_oryzae_at_Oryza_sativa_(01).jpg) |
| `3d249f9d` | leaf | L4 Pepper A | Schlaghecken Josef | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg) |
| `4708d54b` | leaf | L5 Banana D (Cavendish) | Pkraemer | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Leaf_of_a_banana_tree.jpg) |
| `4c44e443` | leaf | L1 Bean B | Jan Sheppard | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/observations/181404426) |
| `564737fa` | leaf | L2 Pepper A | USDAgov | [Public domain](https://creativecommons.org/publicdomain/mark/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Pepper_infected_with_the_tomato_chlorotic_spot_virus_(TCSV)_used_by_U_S_Department_of_Agriculture_(USDA)_Agricultural_Research_Service_(ARS)_scientists_from_the_U_S_Horticultural_Research_Laboratory,_in_Fort_(20210225-ARS-LSC-1552).jpg) |
| `57e951f2` | leaf | L2 Eggplant | Forest and Kim Starr | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Starr-090801-3514-Solanum_melongena-leaf-Olinda-Maui_(24877575671).jpg) |
| `5bc90e0e` | leaf | L5 Rice C ("blast-resistant") | Donald Groth, Louisiana State University AgCenter, Bugwood.org | [Public domain](https://creativecommons.org/publicdomain/mark/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Rice_blast_symptoms.jpg) |
| `6433ad5c` | leaf | L2 Tomato C | Clemson University, USDA Cooperative Extension Slide Series | [Public domain](https://creativecommons.org/publicdomain/mark/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Ralstonis_wilt_symptom.jpg) |
| `6dbf9cf6` | leaf | L1 Tomato | Kolforn (Kolforn) I'd appreciate if you could mail me (Kolforn@gmail.com) if you want to use this picture out of the Wik | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:2017-12-21_Moneymaker_tomato_plant_(Solanum_lycopersicum),_Albufeira.JPG) |
| `72591076` | leaf | L3 Cucumber A | Rasbak | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Sphaerotheca_fusca_on_Cucumber_leaves.jpg) |
| `773b4a71` | leaf | L4 Corn A | Senna Bryce Robeson | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/observations/180535915) |
| `81f7f738` | leaf | L2 Tomato D | Goldlocki | [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/) | [source](https://commons.wikimedia.org/wiki/File:Tomate_Blatt_Kalimangel.jpg) |
| `941aba34` | leaf | L4 Tomato A | Scot Nelson from Honolulu, Hawaii, USA | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Tomato_late_blight_leaf_sporulating_lesions_1_(5816170621).jpg) |
| `995fd2e7` | leaf | L3 Rice B | Joseph McPhail, some rights reserved (CC BY) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/photos/234094096) |
| `9d0845d4` | leaf | L5 Calamansi | vinicius_s_domingues | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/observations/330055544) |
| `a14ee6fc` | leaf | L4 Rice B | Aditya Rao, some rights reserved (CC BY) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/photos/492154473) |
| `a813cffa` | leaf | L1 Peanut B | Ira Gershenhorn | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://www.inaturalist.org/observations/14531248) |
| `ab2b01a2` | leaf | L5 Rice A ("resistant") | Donald Groth, Louisiana State University AgCenter, Bugwood.org | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Bacterial_blight_of_rice.jpeg) |
| `b2dfe41d` | leaf | L5 Banana B (Cavendish) | Pkraemer | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Leaf_of_a_banana_tree.jpg) |
| `b3ccb56a` | leaf | L3 Pepper | Forest and Kim Starr | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Starr-070906-8923-Capsicum_annuum-flowers_and_leaves-Kula_Ace_Hardware_and_Nursery-Maui_(24798902751).jpg) |
| `bb34a99d` | leaf | L3 Cucumber C | Mjeltsch | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Cucumber_leave.jpg) |
| `bdad5ba9` | leaf | L5 Banana A (Cavendish) | Plant pests and diseases | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Banana_(Variety-_Koa_e_Kea)-_Fusarium_wilt_(Panama_disease)_-_40318106271.jpg) |
| `c2cc7e7b` | leaf | L1 Peanut A | Crap Fou | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/observations/230990642) |
| `c69c58d9` | leaf | L4 Corn B | Forest and Kim Starr | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Starr-080914-9918-Zea_mays-leaf-Makawao-Maui_(24899276416).jpg) |
| `cc44fd5b` | leaf | L5 Banana C (Lakatan) | Plant pests and diseases | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Banana-_Black_leaf_streak_(black_Sigatoka).jpg) |
| `d177ac27` | leaf | L1 Bean A | Datadoggieein | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Pinto_Bean_Plant.jpg) |
| `d41e3146` | leaf | L4 Eggplant | Joydeep | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Solanum_melongena_leaf_03_09_2012.jpg) |
| `edbd14e2` | leaf | L2 Rice B | 余世文 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://www.inaturalist.org/observations/275434427) |
| `edffd5f2` | leaf | L3 Mango A | Swarochi Tathagath | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [source](https://www.inaturalist.org/observations/137280243) |
| `f638e1e1` | leaf | L3 Mango B | Elayabharathi Saravanan | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Mango_leaf_2.jpg) |
| `fc59a4d4` | leaf | L5 Corn | Forest and Kim Starr | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Starr-080914-9918-Zea_mays-leaf-Makawao-Maui_(24899276416).jpg) |
| `fd3f819e` | leaf | L4 Rice A | Donald Groth, Louisiana State University AgCenter, Bugwood.org | [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Bacterial_blight_of_rice.jpeg) |
| `07cbe9b7` | plant | L3 Cucumber A, L3 Cucumber B, L3 Cucumber C | Philafrenzy | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Dar_cucumber_seedling.jpg) |
| `0c7a39be` | plant | L1 Tomato, L2 Tomato A, L2 Tomato B, L2 Tomato C, L2 Tomato D, L4 Tomato A, L4 Tomato B | Ljiljana Sundać | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Paradajz_u_saksiji_07.jpg) |
| `0f996acf` | plant | L2 Rice B, L3 Rice A, L3 Rice B, L4 Rice A, L4 Rice B, L5 Rice A ("resistant"), L5 Rice B, L5 Rice C ("blast-resistant") | 余世文 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://www.inaturalist.org/observations/275434427) |
| `12a1a347` | plant | L4 Pepper A | Schlaghecken Josef | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg) |
| `1ab20bfa` | plant | L1 Pepper, L2 Pepper B, L3 Pepper | Jeff Kwapil | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Hungarian_wax_pepper_plant.jpg) |
| `1bc9bf33` | plant | L5 Banana A (Cavendish), L5 Banana B (Cavendish), L5 Banana C (Lakatan), L5 Banana D (Cavendish) | Banana patrol (Wikimedia Commons user) | [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/) | [source](https://commons.wikimedia.org/wiki/File:Homegrown_small_banana.JPG) |
| `43e63659` | plant | L2 Eggplant, L4 Eggplant | Tiia Monto | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Solanum_melongena.png) |
| `562f1fd9` | plant | L3 Mango A, L3 Mango B, L5 Mango | SYFTV1 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Mango_sprout.jpg) |
| `5dca1c3f` | plant | L2 Pepper A | USDAgov | [Public domain](https://creativecommons.org/publicdomain/mark/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Pepper_infected_with_the_tomato_chlorotic_spot_virus_(TCSV)_used_by_U_S_Department_of_Agriculture_(USDA)_Agricultural_Research_Service_(ARS)_scientists_from_the_U_S_Horticultural_Research_Laboratory,_in_Fort_(20210225-ARS-LSC-1552).jpg) |
| `653b4b1c` | plant | L5 Calamansi | H. Zell | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Citrofortunella_mitis_001.JPG) |
| `d535727a` | plant | L4 Corn A, L4 Corn B, L5 Corn | swords | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://www.inaturalist.org/observations/334914399) |
| `e052065b` | plant | L1 Bean A, L1 Bean B | Datadoggieein | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Pinto_Bean_Plant.jpg) |
| `f1587541` | plant | L1 Peanut A, L1 Peanut B | Ibn Dagara | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Groundnuts_farm.jpg) |
| `060e3658` | stem | L3 Mango A, L3 Mango B, L5 Mango | Cold surfer | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Mangoseed4tree.jpg) |
| `347ec86a` | stem | L3 Cucumber A, L3 Cucumber B, L3 Cucumber C | Original uploader was ExplicitImplicity at en.wikipedia | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | [source](https://commons.wikimedia.org/wiki/File:Cucumber_leaf.jpg) |
| `5e19be64` | stem | L2 Rice B, L3 Rice A, L3 Rice B, L4 Rice A, L4 Rice B, L5 Rice A ("resistant"), L5 Rice B, L5 Rice C ("blast-resistant") | Desmanthus4food | [CC BY-SA 3.0 US](https://creativecommons.org/licenses/by-sa/3.0/us/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Rice_rhizome.JPG) |
| `5e55bbec` | stem | L5 Banana A (Cavendish) | Scot Nelson | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Banana_(variety-_Koa_e%27_Kea)-_Fusarium_wilt_(Panama_disease).jpg) |
| `648833d7` | stem | L2 Eggplant, L4 Eggplant | Michael Bemmerl | [CC BY 3.0 DE](https://creativecommons.org/licenses/by/3.0/de/deed.en) | [source](https://commons.wikimedia.org/wiki/File:Four_solanum_melongena_seedlings.jpg) |
| `78498cbb` | stem | L1 Bean A, L1 Bean B | B. Domangue | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Navy_Bean_Seed_to_Seedling_Germination.jpg) |
| `985d84fa` | stem | L4 Corn A, L4 Corn B, L5 Corn | Jamain | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | [source](https://commons.wikimedia.org/wiki/File:Prop_roots_of_maize_J2.jpg) |
| `9916888c` | stem | L1 Peanut A, L1 Peanut B | Deodandem | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Peanut_Nodules_2.jpg) |
| `a99934ee` | stem | L1 Pepper, L2 Pepper B, L2 Pepper A, L3 Pepper, L4 Pepper A | Salicyna | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:Capsicum_annuum_2020-05-21_8784.jpg) |
| `b82f169e` | stem | L2 Tomato A | Clemson University, USDA Cooperative Extension Slide Series, Bugwood.org | [Public domain](https://creativecommons.org/publicdomain/mark/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Ralstonia_solanacearum_symptoms.jpg) |
| `c6aafd0d` | stem | L5 Calamansi | George Shuklin (talk) | [CC BY-SA 1.0](https://creativecommons.org/licenses/by-sa/1.0) | [source](https://commons.wikimedia.org/wiki/File:Citrus_reticulata_in_flowerpot.jpg) |
| `f3b2a2d0` | stem | L5 Banana B (Cavendish), L5 Banana C (Lakatan), L5 Banana D (Cavendish) | Obsidian Soul | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [source](https://commons.wikimedia.org/wiki/File:Banana_corm.jpg) |
| `f612b2f4` | stem | L1 Tomato, L2 Tomato B, L2 Tomato C, L4 Tomato A, L4 Tomato B | AgroFidanishtjaHavolli | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | [source](https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling_roots.jpg) |
| `f6281ef4` | stem | L2 Tomato D | division, CSIRO | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) | [source](https://commons.wikimedia.org/wiki/File:CSIRO_ScienceImage_6949_Roots_of_tomato_plant_affected_with_rootknot_nematodes.jpg) |

## Scoring and security

The answer key stays on the server:

- **What students receive:** `publicClinic()`. This is the plants, requests and the answer lists, with no diagnosis, no hotspot regions for photo leaves, no list of which spots are symptoms, and no clues.
- **Tool clues:** come from `POST /api/missionAttempts/:attemptId/clinic/tool`, one use at a time. The server counts uses in the attempt's session and enforces the limits, safely when two requests arrive at once.
- **Hints:** come from `POST /api/missionAttempts/:attemptId/clinic/hint`.
- **Submitting a page:** `POST /api/missionAttempts/:attemptId/clinic/page` with `{ plantId, page }` (`submitClinicPage()` in `utils/plantClinic.js`). The page is stored, locked, in the attempt's session record. Sending the same page again changes nothing; a different page for a locked plant (`page_locked`), a second page for the same client (`request_taken`), unfinished or unknown answers, a clue "pinned" from a tool the server never answered for that plant (`page_tampered`), another account's attempt and an ended attempt are refused. The reply says only that it was recorded: no verdict.
- **Finishing:** `POST /api/missionAttempts` (sent automatically after the last page; a repeat for a completed attempt returns the same result with `repeat: true`). When pages were submitted one by one, the server scores **its own locked pages** and ignores what the browser sends; it refuses to finish until every client has a submitted page, and an unfinished level is never saved. (A play with no page submitted that way is an older single-submit journal and is checked as before: unfinished journals, unknown ids, a client answered twice, a second submission, another account's attempt and submissions without a started attempt are refused.)
- **Results:** the verdicts, the correct answers and the totals are part of the scored result (`breakdown.review` and `breakdown.fields`), sent only with it.

A level's score (0 to 100, pass mark 70) is made of:

| Part | Points |
|---|---|
| Right plant for each client | 15 |
| Right cause | 10 |
| Right disease | 20 |
| Healthy or sick calls on every page | 10 |
| Symptoms ticked on the clients' plants | 10 |
| Symptoms observed on the clients' plants (Closer Inspection used on the plant; pages saved before 2026-12-18 score from their circles) | 25 |
| Using the tools efficiently (`toolPar`) | 10 |

The first three parts are averaged over the clients. The cause and disease count for the plant the student matched to the client.

What lowers the score:

- **Wrong circles:** −2 each, at most −10. These are circles on healthy tissue, on a harmless mark, or below a symptom's magnification.
- **Hints:** −5 each.
- **Circles on unexamined plants:** they count only on plants the student put under the zoom scope.

XP follows the usual rule: only improvements earn XP.

The scoring did not change with page-by-page submission: the same answers give the same score as the single submission did (a test checks this).

The result screen reviews every page: its badge, each field right or wrong with the correct answer and any Guess tag, the correct diagnosis and pathogen, the symptoms circled on the leaf (with the magnification each one needed), and the "Why?" and management tip.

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
