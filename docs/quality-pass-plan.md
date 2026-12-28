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
| D1 | Plant Clinic shelf: clean cut-outs standing in one drawn pot, no white cards. | clinicShelf.test.js, cut-out sheet on dark and light |
| D2 | Examination area: the same plant in the same pot. | clinicShelf.test.js |
| D3 | Stem & Roots: no limit, a real stem and roots photo for every plant in all 5 levels. | clinicShelf.test.js, check:plant-clinic |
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
