# Module cover photos

Each course module card on the Course Modules page (`/student/modules`) shows a cover photo. The same photo appears behind the module page header and on the instructor's module cards. The photos are in `frontend/public/images/modules/`, and each module stores the path in `modules.coverImage`, for example `/images/modules/module-1-cover.jpg`.

| Module | Title | Photo | Author | Licence | Source |
|---|---|---|---|---|---|
| 1 | Introduction to Crop Protection | A farmer in her green rice fields, Bohol, Philippines | Øyvind Holmstad | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:A_farmer_woman_in_the_middle_of_her_rice_fields_in_Bohol_-_Philippines.jpg) |
| 2 | Plant Pathology | Banana leaf with black leaf streak (black Sigatoka) | Plant pests and diseases (Flickr) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Banana-_Black_leaf_streak_(Black_sigatoka)_-_27812169681.jpg) |
| 3 | Agricultural Entomology | Southern green stink bug nymph (*Nezara viridula*) on a leaf | Bernard Spragg. NZ | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Green_vegetable_bug.(Nezara_viridula)_(13121625294).jpg) |
| 4 | Weed Science | Yellow nutsedge (*Cyperus esculentus*) in a carrot field | Josef Schlaghecken | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Erdmandelgras_(Cyperus_esculentus)_in_M%C3%B6hren,_Josef_Schlaghecken.jpg) |
| 5 | Integrated Pest Management | A ladybird beetle (a natural enemy) moving towards aphids | Hedwig Storch | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Marienk%C3%A4fer_%2B_Blattlaus-3504.jpg) |

Every photo was cropped to 16:9 and resized. The CC BY and CC BY-SA licences require credit, so:

- the Course Modules page shows a "Photo credits" line under the cards;
- each module page shows its cover's credit under the header.

Both are read from `frontend/public/images/modules/credits.json`.

## Files

- `module-N-cover.jpg`: 1600 × 900 px, JPEG quality about 82 (module 4 is quality 72, lightly softened, to stay under 300 KB). Each file is under 300 KB.
- `module-N-cover-sm.jpg`: a 640 × 360 px copy that phones and small cards load through `srcset`.
- `credits.json`: one entry per cover with the module, title, author, source page, licence, licence URL and original file URL.

If a photo cannot load, the card falls back to the green gradient with the game icon. The 16:9 box keeps the card the same height while the photo loads.

## Replacing a cover

1. Pick a photo with an allowed licence: CC0, public domain, CC BY or CC BY-SA. Never use NC, ND or "all rights reserved". It should be at least 1600 px wide and have no close-up face, logo, watermark or text.
2. Crop it to 16:9, export it at 1600 × 900, and also export a 640 × 360 copy. Keep the full-size file under 300 KB.
3. Save both files under the same names, `module-N-cover.jpg` and `module-N-cover-sm.jpg`, and update the module's entry in `credits.json`.
4. Run the checker from `backend/`:

   ```
   npm run check:module-covers
   ```

   It checks the files, sizes, credits and licences. It also checks that the seed data and the database store the same path. Use `-- --no-db` to skip the database.

Instructors can also upload a cover from a module's page. An uploaded cover takes priority and is kept by the install script. Removing it brings back the shipped photo.

## Installing the paths in the database

Run these from `backend/`. The script changes only `coverImage` (all five modules) and `description` (Modules 2 and 3).

```
node scripts/install-module-covers.js                 # dry run: shows what would change
node scripts/install-module-covers.js --apply         # backs up the modules to backups/, then writes
node scripts/install-module-covers.js                 # again: "Everything is already installed."
node scripts/install-module-covers.js --restore backups/modules-before-covers-<time>.json --apply
```

`--restore` puts `coverImage` and `description` back exactly as they were in the backup. Backups are not committed. The seed data in `frontend/src/data/modules.js` holds the same paths and descriptions, so a re-seed keeps them. The list itself is in `backend/scripts/lib/moduleCovers.js`.
