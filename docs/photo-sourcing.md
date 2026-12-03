# Photo sourcing (Module 3 Pest Identification)

The specimen cards use **real photographs**. This file records where they
came from, the rules they had to pass, and how to fetch them again.

Files, all in `frontend/public/images/entomology/module-3/`:

| File | What it is |
|---|---|
| `<slug>.webp` | the game photo, 1600–1800 px on the long side, WebP, under 350 KB |
| `thumbs/<slug>.webp` | the card thumbnail, 480 px |
| `photos-manifest.json` | what to fetch: source page, file or observation, expected species, crop |
| `credits.json` | what was fetched: author, licence, licence link, source page, changes |

The originals are cached outside the repository
(`<os temp>/agricore-entomology-originals`) and are never committed.

## Rules every photo passed

- **Licence:** CC0, public domain (including PD-USGov and PDM), CC BY or
  CC BY-SA only. NC, ND, unclear or missing licences are refused. The
  licence and author are read again from the source when fetching, not
  copied from a search result.
- **Sources:** open repositories only (Wikimedia Commons, iNaturalist
  research-grade observations). No Google Images, social media, stock sites
  or sites whose terms forbid downloading. Requests use the User-Agent
  `AgriCore-capstone/1.0 (educational; contact: project owner)`, a delay
  between requests (1.6 s for Commons), and honour `Retry-After`.
- **Quality:** at least 1600 px on the long side, no watermark, no text over
  the picture, no identifiable people.
- **Identification:** the species was checked against the file description
  or the observation's research-grade identification, and every picture was
  looked at by eye (contact sheets).

## Results

40 photos for 41 specimens (level 4 reuses the brown planthopper photo).
No fallback illustrations were needed.

| Source | Photos |
|---|---|
| Wikimedia Commons | 29 |
| iNaturalist (research grade, CC licensed) | 11 |

| Licence | Photos |
|---|---|
| CC BY 4.0 | 15 |
| CC BY-SA 4.0 | 13 |
| CC BY 3.0 | 2 |
| CC BY-SA 2.0 | 2 |
| CC0 | 2 |
| Public domain | 2 |
| CC BY-SA 3.0 | 1 |
| CC BY-SA 2.5 | 1 |
| CC BY 3.0 US | 1 |
| CC BY 2.0 | 1 |

Every photo's credit is shown under it in the game ("Photo: author · licence
· source"), and the full list is under **Photo credits** in the game menu and
in the Pest Dex.

## The escalation ladder

| Step | Used? | Notes |
|---|---|---|
| 1. Wikimedia Commons (API search by scientific and common name) | **Yes, 29 photos** | Worked. The API rate-limited bursts (HTTP 429, connection resets); slower requests, backoff and saved progress solved it. |
| 2. Other Wikimedia routes (Wikidata image, category pages) | Not needed | Commons search found enough. |
| 3. Openverse | Not needed | |
| 4. iNaturalist (research-grade observations, CC0/CC BY/CC BY-SA photos) | **Yes, 11 photos** | Used where Commons had no HD, correctly identified photo: two-spotted spider mite, oriental fruit fly, yellow stem borer (two), green leafhopper, the four rodents, six-spotted lady beetle, mirid bug. |
| 5. GBIF, USDA | Not needed | |
| 6. Plugins, a browser, libraries | Not needed | |

## Replaced or edited

- **Rejected for identification:** a Commons "Asian corn borer" photo was
  actually *Ostrinia nubilalis* (the European corn borer); a house mouse
  search returned an egret; the first rhinoceros beetle candidate was
  *Oryctes nasicornis*. Each was replaced with a correctly identified photo.
- **Rejected for a watermark:** a second brown planthopper photo. Level 4
  reuses the first brown planthopper photo instead.
- **Cropped** (recorded in `credits.json` as `changes`, and shown in the
  credit):
  - fall armyworm caterpillar: the image number printed in the corner;
  - Trichogramma: the panel letter and scale bar of the original figure.

## Fetching again

```
cd frontend
npm run fetch:entomology-photos              # only missing files
npm run fetch:entomology-photos -- --force   # everything again
npm run check:entomology-photos
```

The fetcher needs `sharp`. It is not a project dependency; install it
anywhere and point to it with `SHARP_DIR=<folder containing node_modules/sharp>`.
For each manifest entry it reads the licence and author again from the
source, refuses anything not allowed, downloads politely (cached), applies the
recorded crop, writes the WebP and thumbnail at the size limits, and rewrites
`credits.json`. Then re-run the install script so the levels carry the new
credits (see [pest-identification.md](pest-identification.md)).

To replace a photo, edit its entry in `photos-manifest.json` (Commons
`title` or iNaturalist `observation` and `photoId`), run the fetcher with
`--force`, look at the result, then run the checker.
