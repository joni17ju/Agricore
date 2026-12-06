# Module cover images

One cover photo per module. It appears on each card of the student Course Modules page, behind the module page header and on the instructor's module cards. Files are served from the site root, so `public/images/modules/module-1-cover.jpg` is requested as `/images/modules/module-1-cover.jpg`. That path is also stored in each module's `coverImage`.

| Module | Files |
|---|---|
| 1 · Introduction to Crop Protection | `module-1-cover.jpg`, `module-1-cover-sm.jpg` |
| 2 · Plant Pathology | `module-2-cover.jpg`, `module-2-cover-sm.jpg` |
| 3 · Agricultural Entomology | `module-3-cover.jpg`, `module-3-cover-sm.jpg` |
| 4 · Weed Science | `module-4-cover.jpg`, `module-4-cover-sm.jpg` |
| 5 · Integrated Pest Management | `module-5-cover.jpg`, `module-5-cover-sm.jpg` |

- 16:9, 1600 × 900 px, under 300 KB, with a 640 × 360 copy (`-sm`).
- Credits and licences are in `credits.json`. The app reads it to show the "Photo credits" line, so keep it up to date.
- Check everything with `npm run check:module-covers` (from `backend/`).

How to replace a cover is in `docs/module-covers.md`. A module without a photo falls back to a green gradient with its game icon.
