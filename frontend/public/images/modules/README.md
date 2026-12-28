# Module cover images

One cover photo per module. It appears on each card of the student Course Modules page, behind the module page header and on the instructor's module cards. Files are served from the site root, so `public/images/modules/module-1-cover.webp` is requested as `/images/modules/module-1-cover.webp`. That path is also stored in each module's `coverImage`.

| Module | Files |
|---|---|
| 1 · Introduction to Crop Protection | `module-1-cover.webp`, `module-1-cover-sm.webp` |
| 2 · Plant Pathology | `module-2-cover.jpg`, `module-2-cover-sm.jpg` |
| 3 · Agricultural Entomology | `module-3-cover.jpg`, `module-3-cover-sm.jpg` |
| 4 · Weed Science | `module-4-cover.webp`, `module-4-cover-sm.webp` |
| 5 · Integrated Pest Management | `module-5-cover.webp`, `module-5-cover-sm.webp` |

- 16:9, 1920 × 1080 px, under 400 KB, with a 640 × 360 copy (`-sm`).
- Credits and licences are in `credits.json`. Every cover is CC0 (attribution not required), so students see no credit; the old covers and their credits are kept there under `history` and in `docs/credits.md`. Use only CC0, public domain or your own photos here, or a credit must be shown again.
- Check everything with `npm run check:module-covers` (from `backend/`).

How to replace a cover is in `docs/module-covers.md`. A module without a photo falls back to a green gradient with its game icon.
