# Lesson page spacing

All numbers are pixels, measured on the Module 1 Lesson 4 Activity question (a match card, 2 questions) by `check:responsive` (page `lesson-match`, the `checkLessonSpacing` function). The raw numbers are written to `backend/reports/lesson-spacing.json`.

## Causes

1. **Blank space under the card (100 to 137 px).** All question cards sat in one grid cell, so the area was as tall as the tallest card. A short card left empty space under it, before the dots.
2. **Blank space under the dots (about 116 px).** An empty row for the Back and Next buttons (48 px, held on purpose) plus the section margin (32 px), the section padding (40 px) and the 20 px row gap of the page grid.
3. **Two row sticky bar (78 to 97 px).** Tabs on one row, progress bar and XP on a second row.

## Fixes

- Only the current card takes room. Other cards stay mounted but are `display: none`. The area animates its height in about 200 ms (instant with reduced motion). The page above never moves.
- The Back and Next row is drawn only when it has a button.
- One spacing scale in `four-a-steps.css`: `--lesson-gap-end` (24 px, 14 px on phones) from the last element to the divider and `--lesson-gap-start` (30 px, 24 px on phones) from the divider to the next title.
- From 1024 px the step bar is one row: tabs on the left, a thin progress bar with "Lesson XP" inline on the right, solid background and a soft shadow. Phones keep their compact bar.
- Section headings get the same scroll margin as the cards, so jumps never land under the bar.

## Before

| Screen | Card to dots | Dots to divider | Divider to next title | End of questions to next title | Sticky bar | Question area vs card |
|---|---|---|---|---|---|---|
| 360x740 | 117 | 116 | 41 | 93 | 78 | 526 vs 522 |
| 412x915 | 104 | 116 | 41 | 93 | 78 | 463 vs 459 |
| 768x1024 | 135 | 116 | 41 | 93 | 97 | 446 vs 442 |
| 1024x768 | 135 | 116 | 41 | 93 | 97 | 446 vs 442 |
| 1366x768 | 137 | 116 | 41 | 93 | 97 | 471 vs 467 |

## After

| Screen | Card to dots | Dots to divider | Divider to next title | End of questions to next title | Sticky bar | Question area vs card |
|---|---|---|---|---|---|---|
| 360x740 | 12 | 14 | 25 | 39 | 78 | 421 vs 417 |
| 412x915 | 12 | 14 | 25 | 39 | 78 | 371 vs 367 |
| 768x1024 | 12 | 24 | 31 | 55 | 97 | 322 vs 318 |
| 1024x768 | 12 | 24 | 31 | 55 | 54 | 322 vs 318 |
| 1366x768 | 12 | 24 | 31 | 55 | 54 | 346 vs 342 |

Targets: card to dots at most 20; dots to divider at most 32; bar at most 56 on laptops; end of questions to the next title at most 56 (laptop) and 40 (phone).
