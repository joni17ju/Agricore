# Mission and lesson quality pass: plan

Started 2026-12-29. One line per acceptance item. A line is ticked only with evidence (a test or a measured check, plus screenshots that were looked at).

## Plan

| Item | What will change | Evidence |
| --- | --- | --- |
| A1 | Label levels: the level description moves out of the one line header into its own card that wraps ("Read more" on phones). Every "..." in the mission screens is checked and fixed or listed as decorative. | labelLevels.test.js, check:mission-fit (clipped text) |
| A2 | Label levels: photo, boxes and lines fit one screen with no scrolling. Phones: numbered pins and numbered boxes in a grid. Lines end on a visible dot. | labelLevels.test.js (bounding boxes), check:mission-fit |
| B1 | check:image-quality measures every student image; every flagged image is replaced, made again from the original file, or shown no larger than its own size. | check:image-quality with 0 flagged |
| B2 | Pictures with labels baked in: every one is listed; small labels are rebuilt as live text or redrawn. | check:image-quality (small baked in text), docs/quality-pass-images.md |
| C1 | Bug Lab: no ring, glow or circle at the start. | bugLabFind.test.js, check:pest-lab |
| C2 | Bug Lab: a correct tap marks the part with a dashed circle and a check, fills the Field Card row and opens the question. A wrong tap says "Not here. Keep looking." | bugLabFind.test.js |
| C3 | Bug Lab: the "What is it?" panel is not on the page until the first part is found. | bugLabFind.test.js |
| C4 | Bug Lab: "Show me" pulses a ring on one part for 3 seconds. It stays free, as now. | bugLabFind.test.js |
| C5 | Bug Lab: zoom is kept when panels open; keyboard use with a movable focus ring. | bugLabFind.test.js |
| D1 | Plant Clinic shelf: clean cut-outs standing in one drawn pot, no white cards. | clinicPhotos.test.js, check:responsive (plant-clinic-form), cut-out sheet on dark and light |
| D2 | Examination area: the same plant in the same pot. | clinicPhotos.test.js, screenshots |
| D3 | Stem & Roots: no limit, a real stem and roots photo for every plant in all 5 levels. | plantClinicAssets.test.js, check:plant-clinic |
| D4 | Each stem and roots photo matches its crop, is sharp and has alt text. | check:plant-clinic, photo sheet |
| E1 | Every mission screen fits at 7 sizes. | check:mission-fit |
| E2 | One work area plus at most one panel at 360x740; header 56 px or less. | check:mission-fit |
| F1 | "Play again" on the Missions page, intro, level picker and level end when passed. | playAgain.test.js |

## What the audit found (before)

- Label levels: components/missions/labelling (LabelBoard, PhotoLabellingGame). `.lab-top__intro` is one line with "..." on laptops and is hidden on phones. On phones boxes 3 to 5 sit under the word tray and the page scrolls.
- Bug Lab: components/missions/pest (LensStage). Every hidden part has a yellow ring from the start, a 15 second nudge ring, and texts that say "tap its glowing ring". The key panel ("What is it?" or "Who is this bug?") is on screen from the start. Show me is free (it does not touch the score or the speed bonus).
- Plant Clinic: components/missions/clinic. The shelf shows photo cut-outs in white cards. Stem & Roots has a use limit (dots under the tool). Photo data: backend/content/plant-clinic.
- Fit: Module 5 scrolls, a tour card covers most of a phone screen, and labels are cut off ("PESTS VS ACTIO"). Another session is changing the shared play layout, the farm game and the intro at the same time; this task builds on its result.
- Labels: utils/missionsOverview.js (Missions page), MissionIntro.jsx (intro), ModuleMissionPage.jsx (level picker), ModuleDetailPage.jsx ("Review the levels"), LevelActions.jsx ("Retry level").

## Decisions

- Work happens in a clean copy of origin/main, so the uncommitted model edits in the main folder are never committed.
- The local test app uses the same 25 levels as the live site (5 + 5 + 6 + 5 + 4), in an in-memory database. No script of this task was run on live.
- Lesson diagrams (Unit 3): drawn as SVG files with real text and shown through the normal picture tag. The address stored in the lessons did not change, so no lesson version and no database data changes, and `scripts/upgrade-lesson-images.js` is not needed. Every figure is listed in docs/quality-pass-images.md.
- "Figure N." was removed from inside the pictures, because the caption already says it. The teaching content is the same.
- World population table: the old picture said "retrieving data" for Tanzania, so the new one says "no number in source".
- Population chart: the old line had few numbers. The new one uses well known world estimates, and the future part is a dashed line.
- Causes of disease and insect and mite figures: the old photos had no known author and were tiny. They were replaced by free photos of the same subjects (names and licenses in docs/credits.md, shown to students only behind the small (i) button).
- Enlarge view: zoom in, zoom out and Fit, 1 to 4 times, Esc and a close button.
- Module covers: the same photos, exported again at 1920 px from the originals. The file limit went from 300 KB to 400 KB.
- The `--db` part of check:image-quality only reads, and only the database in IMAGE_CHECK_DB_URI.
- Bug Lab (Unit 4): when the part found is not the one the next question is about, the panel still opens by itself. It says what was found and which part to find next, because the order of the questions is set by the server and must not change.
- Bug Lab: the ring that pulsed by itself after 15 seconds and Ma'am Mila's bubble over the photo were removed. The line under the photo says what to do.
- Bug Lab: Show me stays free, as before. It no longer changes the zoom.
- Bug Lab: at 1x the whole photo shows, with the zoom buttons beside or under it, so nothing lies over the photo.
- "Header at most 56 px" is the bar at the top of the game page.
- Plant Clinic (Unit 5): 15 shelf plants were cut out again from the original photos (8 of them from a new photo of the same crop), and 5 were already clean. The shelf and the examination table use the same picture and the same drawn pot.
- Stem & Roots has no use limit any more, also for levels saved with one. Its uses still count for the efficiency part of the score (`toolPar`), as before. The microscope keeps its limit.
- The Stem & Roots photo shows in the round glass with its name above it. The glass is never wider than the photo can fill sharply.
- The two wilts (Level 2 Tomato, Level 5 Banana) keep the photo of the cut stem: the brown streaks inside are the clue, and the answer depends on them.
- The old Level 5 corn root photo showed roots damaged by aluminium, but that plant is healthy. It was replaced by healthy prop roots.
- No free photo of eggplant roots was on the photo sites. The two used come from an open access paper (CC BY 4.0). They are about 500 px, so the glass is smaller for them.
- Peanut: one picture made of two real photos, the pods of a pulled up plant and the nodules on the roots.
- On phones held sideways the zoom buttons stand beside the photo. The shelf looks the same with or without a tool (changed in Unit 6, so a tool never moves the table). Short phones get one line names and slightly smaller pots all the time, so the open photo still fills about half of the screen.
- The old photo files stay in the folder until the live levels are updated with scripts/update-plant-clinic-assets.js.
- Play again (Unit 7): a level counts as passed when its best score is a pass, so the end screen of a failed replay also says Play again. Retry level stays only for a level that was never passed.
- A cleared mission's Play again opens its level list, because the student picks which level to replay. The big button there starts Level 1.
- A saved, unfinished try keeps its Resume button first, with Play again beside it.
- One screen (Unit 6): the mission page is always exactly the height of the screen. While a level is played only panels inside the game scroll. The intro and the result are reading pages: they scroll inside the same frame, and their main button stays in view.
- The tutorials are part of the levels: the practice tomato of the Plant Clinic has real photos too (its own leaf photo, and the Level 4 seedling for the pot and the roots), and in the Bug Lab tutorial the "What is it?" panel also stays away until the first part is found.
- Another session pushed its own mission fit work first (docs/mission-fit.md). Its map view store, "Fit" button, 3D scene rule and check are kept. The farm layout and the page shell come from this task, because they also cover a phone held sideways.
- Farm: Objectives, Challenges and Map key are three buttons and one list shows at a time. On phones the list opens over the map and the panel is a bottom sheet. The plot buttons say only the name, the health and the last scouting day.
- Label levels on phones: when a round is lost, a box shows only the right label with a cross on its corner. The answers of the student are in "See results".
- Bug Lab field defence on phones: the drawn plants are left out, so the pests, their names, the instructions and the cards fit together.
- Plant Clinic journal: "Still needed" says the first missing item and how many more. A tap shows them all.
- The small moving picture on a mission intro is left out of the 14 px rule: it is a picture of the game, not text to read.
- "..." in the mission screens: none is left. The student menu, the lesson outline and file names in lists still shorten very long names (decorative, the full name is on the page itself).
- The size of the photo may change by itself only when a round ends, never when a tool is pressed.
