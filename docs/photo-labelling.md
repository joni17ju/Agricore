# Photo labelling (Module 4)

Game type key: `photo-labelling` (label "Photo Labelling"). Students drag word cards into empty
boxes that point at parts of a real photo, press **Check**, and learn a fact for every right label.
A mission is 3 to 6 rounds, one photo per round.

The engine is data-driven: you add photos and small JSON files; no code changes are needed.

## 1. Where the files go

```
frontend/public/images/labelling/module-4/
  missions.json                  which rounds make up each Module 4 mission (already written)
  goosegrass-whole-plant.json    one round (already written, "pending photo")
  goosegrass-whole-plant.jpg     ← the photo you add, same base name
  ...
```

* One photo + one JSON file per round, **same base name**: `sedge-stem-cut.jpg` and `sedge-stem-cut.json`.
* Names: lowercase letters, digits and dashes only (`water-hyacinth-plant.jpg`, not `Water Hyacinth.JPG`).
* The JSON file's `"photo"` must name the photo file, and its `"id"` must equal the file name without `.json`.
* If your photo is a WebP, change `"photo"` to `name.webp`.

## 2. Photo guidelines

* About **1600 px on the long side**, JPG (quality ~80) or WebP, **under 400 KB**. Any aspect ratio works.
* The parts to label should be clearly visible and not too small. Plain backgrounds help.
* Use your own photos, or photos whose license allows use in a course (for example CC BY or CC BY-SA),
  and fill in `"credit"` (who took it / the source) and `"license"`. Both are shown small under the photo.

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
  so they stay right at any screen size. `side` puts the box `left`, `right`, `top`, `bottom`, or `auto`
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

It validates every JSON file (valid JSON, id = file name, photo exists, coordinates 0–100, unique label ids,
no repeated card texts), warns about missing credits, facts, oversized (> 400 KB) or very large/small photos,
and says for each mission how many rounds are ready and whether it would switch (it needs 3).

## 6. Install

Commit and push the photos and JSON files first (the photos are served by the website), then:

```
cd backend
node scripts/install-photo-labelling.js           # dry run: shows what would change
node scripts/install-photo-labelling.js --apply   # backs up Module 4 to backend/backups/, then switches
```

* A mission switches to photo labelling only with **at least 3 ready rounds**; otherwise it is left exactly
  as it is ("waiting for photos"). Rerunning is safe; it refreshes missions after you edit their rounds.
* Only `gameType` and `scenarioData` change: attempts, completions and XP stay.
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

## Files

| Part | Where |
|---|---|
| Rules (identical copies) | `backend/utils/photoLabelling.js`, `frontend/src/utils/photoLabelling.js` |
| Student view without the key | `backend/utils/missionView.js` |
| Check / hint endpoints, card dealing | `backend/controllers/missionAttempt.controller.js` |
| Content loader, install, checker | `backend/utils/labellingContent.js`, `backend/scripts/install-photo-labelling.js`, `frontend/scripts/check-labelling.mjs` |
| Game, review, calibrate | `frontend/src/components/missions/labelling/`, `frontend/src/pages/LabellingCalibratePage.jsx` |
| Tests | `backend/test/photoLabelling.test.js`, `backend/test/photoLabellingAttempts.test.js` |
