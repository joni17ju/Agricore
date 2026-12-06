# Photo labelling (Module 4)

Game type key: `photo-labelling` (label "Photo Labelling"). Students drag word cards into empty
boxes that point at parts of a real photo, press **Check**, and learn a fact for every right label.
A mission is 3 to 6 rounds, one photo per round.

**Module 4 has 5 levels**, all of them Photo Labelling (stored levels 1, 2, 3, 8 and 9). Its six old
decision-making "review" levels are kept with their attempts and XP but are unpublished, so the
Course Modules card, the levels screen and every count show 5. `backend/scripts/sync-playable-missions.js`
does this (dry run, `--apply`, `--restore`), and `npm run check:mission-counts` fails if a card, a
levels screen and the playable missions ever disagree.

The engine is data-driven: you add photos and small JSON files; no code changes are needed.

## 1. Where the files go

```
frontend/public/images/labelling/module-4/
  missions.json                  which rounds make up each Module 4 mission
  credits.json                   who took each photo, where it is from, its licence
  goosegrass-whole-plant.json    one round
  goosegrass-whole-plant.jpg     its photo, same base name
  ...
```

* One photo + one JSON file per round, **same base name**: `sedge-stem-cut.jpg` and `sedge-stem-cut.json`.
* Names: lowercase letters, digits and dashes only (`water-hyacinth-plant.jpg`, not `Water Hyacinth.JPG`).
* The JSON file's `"photo"` must name the photo file, and its `"id"` must equal the file name without `.json`.
* If your photo is a WebP, change `"photo"` to `name.webp`.

## 2. Photo guidelines

* **1600 to 1800 px on the long side**, JPG (quality about 80) or WebP, **under 400 KB**. Any shape works.
* Start from a sharp original of at least 1600 px. The parts to label must be easy to see. Plain backgrounds help.
* Licences allowed: **CC0, public domain, CC BY or CC BY-SA** (any version). Never NC (non-commercial),
  ND (no changes) or "all rights reserved". No faces you can recognise, watermarks, text on the photo or logos.
* Look at the photo yourself and check the plant by what you can see; do not trust the file name.
* Fill in `"credit"` (who took it and the site) and `"license"` in the round file. Both show small on the
  photo in the game and on the review after the level.
* Add the photo to **credits.json** (the checker refuses a photo without it):

```json
"nutsedge-tubers.jpg": {
  "weed": "Purple nutsedge (Cyperus rotundus)",
  "author": "Stefan.lefnaer",
  "title": "Cyperus rotundus sl56.jpg",
  "source": "https://commons.wikimedia.org/wiki/File:Cyperus_rotundus_sl56.jpg",
  "license": "CC BY-SA 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
  "original": "https://upload.wikimedia.org/...",
  "changes": "Resized to 1800 px."
}
```

## 3. A round file

```json
{
  "id": "nutsedge-whole-plant",
  "status": "ready",
  "title": "Purple nutsedge: the whole plant",
  "intro": "One sentence shown above the photo.",
  "photo": "nutsedge-whole-plant.jpg",
  "credit": "J. Dela Cruz, DOrSU",
  "license": "CC BY 4.0",
  "labels": [
    { "id": "tri-stem", "text": "Triangular, solid stem", "x": 45.2, "y": 40.1, "side": "auto", "fact": "Sedges have edges..." }
  ],
  "decoys": [ { "id": "node", "text": "Node (joint)" } ]
}
```

* `labels`: 2 to 8 per photo. `x` and `y` are **percentages of the photo** (0 = left/top, 100 = right/bottom),
  so they stay right at any screen size. Keep points at least **8% of the photo's long side** apart, so the
  pins do not sit under one finger on a phone (the checker warns about closer points). `side` puts the box `left`, `right`, `top`, `bottom`, or `auto`
  (left or right of the centre). `fact` is shown when the label is right (up to 280 characters).
* `decoys`: up to 3 cards that fit nowhere.
* `status`: `"pending photo"` until the photo is added and the points are placed; then `"ready"`.
  **Only ready rounds with a photo are ever installed.**

## 4. Place the points with the Calibrate tool

Do not guess percentages. With the dev servers running (`npm run dev` in `frontend` and `backend`):

1. Open **http://localhost:5173/labelling/calibrate?round=module-4/nutsedge-whole-plant**
   (in production the same page works for instructor accounts).
2. The round file and photo load. (If the photo is not in the folder yet, use **Use a photo from this computer**.)
3. Click the photo to add a point; drag a point to move it; type its text, side and fact in the list;
   delete points with the bin. Add decoys, the credit and the license.
4. **Preview arrows** shows the real game board.
5. **Copy JSON** or **Download**, and save it over the round file (`status` is set to `"ready"`).

## 5. Check the content

```
cd frontend
npm run check:labelling
```

It checks every JSON file (valid JSON, id = file name, photo exists, coordinates from 0 to 100, unique label
ids, no repeated card texts) and the photo licence in credits.json (only CC0, public domain, CC BY or CC BY-SA).
It warns about missing facts, photos over 400 KB, very large or small photos and points that are too close, and
says for each mission how many rounds are ready and whether it would switch (it needs 3).

## 6. Install

Commit and push the photos and JSON files first (the photos are served by the website), then:

```
cd backend
node scripts/install-photo-labelling.js           # dry run: shows what would change
node scripts/install-photo-labelling.js --apply   # backs up Module 4 to backend/backups/, then switches
```

* A mission switches to photo labelling only with **at least 3 ready rounds**; otherwise it is left exactly
  as it is ("waiting for photos"). Rerunning is safe; it refreshes missions after you edit their rounds.
* Only `gameType` and `scenarioData` change: attempts, completions and XP stay. Each round also carries the
  photo's `width` and `height`, so the game keeps the right space for the photo before it loads.
* A student who had the level open during the install is not scored against rounds they never saw: the next
  Check, Hint or submit answers 409 "This level was updated while you were playing. Please start it again."
  and the game shows a **Start the level again** button. A saved run from before the update is not resumed.
* Undo: `node scripts/install-photo-labelling.js --restore backups/module4-before-photo-labelling-<time>.json --apply`

## 7. How answers are protected

* Students never receive the answer key: for photo-labelling missions the API strips label texts, facts and the
  box-to-label mapping from every student response (`utils/missionView.js`). They get the photo and box positions.
* The word cards are dealt by the server when an attempt starts, with random ids. The card → label map is kept
  in the attempt's session (`missionSessions.labelling`), never sent.
* **Check** and **Hint** go to the server (`POST /api/missionAttempts/:attemptId/check` and `/hint`), which marks
  the boxes, counts tries and hints, and returns facts only for right boxes; the answers of a round are revealed
  only when it is solved or its tries are used up.
* The score is computed from the server's own record of the checks. A submission is refused if a round was not
  finished or its placements differ from what the server checked last; double submission counts once.

Scoring per round: solved = 100 − 20 per extra try − 10 per hint; answers revealed after the last try = up to 60
for the share right on the last try − 10 per hint. The mission score is the average; pass mark 70; XP only for
improvement, as for every mission.

## 8. In the game

* Photo rounds use a calm, plain light background (no cartoon field, no drawing). The photo is shown whole
  (`object-fit: contain`), with a soft placeholder while it loads.
* **Zoom** (on the photo) opens a closer view: + and - buttons, pinch, mouse wheel or keyboard (+, -, arrow
  keys, 0), drag to move, **Reset view** and **Close**. Numbered pins show where each box points. It does not
  change the board: cards are still placed by drag (mouse or touch), or by tap and the keyboard.

## 9. The Module 4 photos

Every photo is listed with its author, source page and licence in `module-4/credits.json`. These rounds are
still "pending photo" because no free photo was good enough: `grass-stem-cut`, `grass-seedling`,
`sedge-stem-cut`, `amaranth-seed-head`, `hyacinth-stalk-cut`. Every mission has at least 3 ready rounds without
them.

## Files

| Part | Where |
|---|---|
| Rules (identical copies) | `backend/utils/photoLabelling.js`, `frontend/src/utils/photoLabelling.js` |
| Student view without the key | `backend/utils/missionView.js` |
| Check / hint endpoints, card dealing | `backend/controllers/missionAttempt.controller.js` |
| Content loader, install, checker | `backend/utils/labellingContent.js`, `backend/scripts/install-photo-labelling.js`, `frontend/scripts/check-labelling.mjs` |
| Game, review, calibrate | `frontend/src/components/missions/labelling/`, `frontend/src/pages/LabellingCalibratePage.jsx` |
| Zoom view | `frontend/src/components/missions/labelling/PhotoZoom.jsx` |
| Photo credits | `frontend/public/images/labelling/module-4/credits.json` |
| Tests | `backend/test/photoLabelling.test.js`, `backend/test/photoLabellingAttempts.test.js`, `backend/test/module4Photos.test.js` |
