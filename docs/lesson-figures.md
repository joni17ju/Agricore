# Lesson figures ("Figures and photos")

Each lesson can carry figures (pictures or videos), stored in `lessons.mediaAssets`. They appear at the end of the lesson under the heading **Figures and photos**.

- Students see only figures that have a real picture or video. An empty figure is never shown, and a lesson whose figures are all empty shows no Figures and photos section. The API also drops empty figures for students (`backend/utils/lessonMedia.js`), so they never reach the browser.
- Instructors see every figure on the lesson's **Figures and photos** tab. An empty figure is marked "Not shown to students until you add a photo".

## Credits

The shipped files are in `frontend/public/images/lessons/<module>/<topic>-<slug>.jpg`. Each is 1600 px wide, JPEG quality about 82 and under 300 KB. Their credits are in `frontend/public/images/lessons/credits.json`. Both licences below require credit, so the credit line is stored on the figure (`credit`, `creditUrl`) and shown under it, in the lesson and in the enlarged view.

| Module · topic | Figure | What it shows | Author | Licence | Source |
|---|---|---|---|---|---|
| 2 · 1 Plant Pathology | Symptoms and signs | Cercospora leaf spot on a sugar beet leaf: brown spots with a yellow halo (symptoms) and dark fungal fruiting bodies inside the spot (signs) | Ayman Esh | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cercospora_beticola_spot_on_sugar_beet_leaf_2.JPG) |
| 2 · 5 Disease Epidemiology | Disease triangle | The plant disease triangle: susceptible host, pathogen and conducive environment | Johannes Rössel | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Plant_Disease_Triangle.svg) |

Changes to the originals:

- The leaf photo was only resized.
- The diagram was rendered from SVG to JPEG, and its label "Conductive" was corrected to "Conducive". The credit line says so, as CC BY-SA asks for changes to be indicated.

## Figures still empty, and why

The database holds 16 figures; 2 are filled. The other 14 stay empty and are hidden from students until an instructor adds a photo. A wrong picture would teach the wrong thing, so an item was left empty unless an openly licensed picture (CC0, public domain, CC BY or CC BY-SA, at least 1200 px wide, no close-up faces, logos, watermarks or text overlays) truly matched its title and caption. Sources were searched in this order: Wikimedia Commons, US-government public-domain sources, Openverse, iNaturalist.

| Module · topic | Figure | Why it is empty |
|---|---|---|
| 1 · 1 | Population and food demand | The matching photos (Philippine rice stalls and markets) show brand names or recognisable faces. |
| 1 · 2 | Video (production cycle) | A video slot; a still photo cannot honestly fill it. Paste a YouTube or Vimeo link. |
| 1 · 3 | Groups of crop pests | No single open picture shows insects, pathogens, weeds and vertebrate pests together. |
| 1 · 4 | Animation (economic threshold) | An animation slot; no openly licensed animation found. |
| 2 · 3 | Fungal, bacterial and viral symptoms | No one picture shows all three side by side. |
| 2 · 4 | Animation (disease cycle) | An animation slot. |
| 3 · 1 | Insect orders and mouthparts | The best open diagram shows chewing, lapping, siphoning and piercing-sucking mouthparts, but the caption promises rasping-sucking, and no diagram shows the orders. |
| 3 · 5 | Trap Barrier System | No photo of a rice Trap Barrier System under an allowed licence. |
| 3 · 6 | Video (natural enemies) | A video slot. |
| 4 · 1 | Parts of a grass weed | The open ligule and leaf photos are of lawn grasses and do not show the whole plant with its roots. |
| 4 · 2 | Grass, sedge and broadleaf | No single open picture shows the three weed groups for comparison. |
| 5 · 1 | Field damage patterns | No open aerial or field photo clearly shows the damage patterns the caption describes. |
| 5 · 2 | Animation (pest resurgence) | An animation slot. |
| 5 · 3 | The IPM toolbox | A concept figure; no open picture shows the toolbox as described. |

## Adding a photo (instructors)

1. Open the lesson in the editor and choose the **Figures and photos** tab.
2. On an empty figure, choose **Add photo** and pick a JPG, PNG or WebP image under the upload limit (1.5 MB). Photos wider than 1600 px are scaled down to 1600 px before saving.
3. Fill in the title and caption. If the photo is not your own, add the **Photo credit**, for example "Photo: J. Cruz, CC BY 4.0".
4. The figure is saved straight away, and students see it the next time they open the lesson.

**Add a figure** adds a new one: **Upload an image**, or **Paste a video link** (YouTube or Vimeo only). Use the arrows to change the order and **Remove** to delete a figure; removing asks for confirmation.

## Shipping a new photo with the app

1. Pick a photo with an allowed licence (CC0, public domain, CC BY or CC BY-SA; never NC or ND). It must be at least 1200 px wide and truly match the figure's title and caption.
2. Export it at 1600 px wide, JPEG quality about 82, under 300 KB. Save it as `frontend/public/images/lessons/<module>/<topic>-<slug>.jpg`.
3. Add an entry to `credits.json`: file, module, lesson, title, author, source, licence, licence URL, original file URL, changes and the credit line.
4. Add the figure to `LESSON_FIGURES` in `backend/scripts/lib/lessonFigures.js`. Add `url`, `credit` and `creditUrl` to the same item in the seed data, `frontend/src/data/lessons.js`.
5. From `backend/`, run the checker:

   ```
   npm run check:lesson-figures             # files, credits, seed data, code and database
   npm run check:lesson-figures -- --no-db  # without the database
   ```

## Installing into the database

Run these from `backend/`. The script changes only `url`, `credit` and `creditUrl` of the listed figures. It matches each figure by module, assetId, placeholderKey and title, and keeps a figure an instructor has already filled.

```
node scripts/install-lesson-figures.js                 # dry run: shows what would change
node scripts/install-lesson-figures.js --apply         # backs up every lesson's mediaAssets to backups/, then writes
node scripts/install-lesson-figures.js                 # again: "Everything is already installed."
node scripts/install-lesson-figures.js --restore backups/lesson-figures-before-<time>.json --apply
```

`--restore` puts `url`, `credit` and `creditUrl` back exactly as they were in the backup. Backups are not committed.
