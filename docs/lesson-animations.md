# Lesson animations ("Watch and learn")

Date: 2026-12-16. Data: `backend/content/animations.js`. Script: `backend/scripts/migrate-lesson-animations.js`.

## How far the videos were checked

Important: nobody has watched these videos from start to end. Each was checked from its title, its description, its length, three still frames and the owner's name. So every row below says **Yes** under "needs instructor confirmation". Please watch each video once before the live migration. To drop one, delete its line in the data file (or use "Remove the card" in the lesson editor).

All 7 videos use the owner's own YouTube player on youtube-nocookie.com. Nothing is downloaded or re-hosted. Hosted files: 0 (no free-licence animation on Wikimedia Commons was accurate enough). Added app media size: 0 bytes.

## The player

Every card has the same frame, caption, controls and credit. Source order: a hosted file with an open licence (no logo, no overlay, our controls only), then Vimeo (title, byline and portrait turned off, our controls through Vimeo's postMessage API), then YouTube. Nothing loads from a video site before the student taps Play. When a video ends it goes back to the start and our poster returns, so end screens and "More videos" never show.

YouTube title and logo overlay: the old player options that hid it (showinfo, and modestbranding for the logo) were retired by YouTube in 2018 and 2023 and now do nothing. With controls=0 the title and channel appear for a few seconds at the start and fade during play. Libraries such as Plyr, Vidstack, react-player and lite-youtube-embed use the same official player, so they cannot remove it either; the ones that seem to hide it do so by scaling or covering the frame, which YouTube's terms do not allow. So the overlay stays as YouTube shows it, and hosted or Vimeo sources are preferred where an accurate one exists.

## Chosen animations

| Module, lesson | Animation and source | Author | Licence | Length | Needs instructor confirmation |
| --- | --- | --- | --- | --- | --- |
| M2 L4 Disease Cycle | [Phytophthora disease cycle](https://www.youtube.com/watch?v=Rdq4Lohi3XQ) | Department of Horticulture, Oregon State University | embedded from owner | 65 s | Yes |
| M3 L2 Why Insects Succeed | [Complete and Incomplete Metamorphosis](https://www.youtube.com/watch?v=6TGNIMEPS2k) | sci-ology | embedded from owner | 72 s | Yes |
| M3 L4 Representative Insect Pests | [The Life Cycle of a Fall ArmyWorm](https://www.youtube.com/watch?v=xmD8Uqywm3o) | CropLife Philippines (source named: CABI) | embedded from owner | 92 s | Yes |
| M4 L1 Weed Science | [The Weed Seed Bank](https://www.youtube.com/watch?v=j8vD_VUGXYI) | Bayer Crop Protection U.S. | embedded from owner | 90 s | Yes (made by a company) |
| M4 L4 Reproduction and Establishment | [Dispersal of Seeds](https://www.youtube.com/watch?v=ZRHcKEGNyVY) | Macmillan Education India | embedded from owner | 113 s | Yes |
| M4 L6 Change in Weed Population | [What is Herbicide Resistance?](https://www.youtube.com/watch?v=aqfC-tVOnCc) | Saskatchewan Pulse Growers | embedded from owner | 96 s | Yes (Canada, pulse crops) |
| M4 L7 Invasive Species | [Invasive Species Cartoon Animation](https://www.youtube.com/watch?v=cm5kgrf1g1M) | UMN IGERT | embedded from owner | 120 s | Yes (examples not Philippine) |

Four are longer than the preferred 90 seconds (92, 96, 113 and 120 seconds).

## Match tables

"Expected" means the title, description or frames point to the claim, but it was not confirmed by watching. "Not taught" means the video is not expected to cover it. No contradiction was found in what could be checked.

### M2 L4 Disease Cycle

| Lesson claim | Video | Note |
| --- | --- | --- |
| Inoculum reaches a host, then penetration and infection | Expected | |
| The pathogen grows in the host, reproduces and spreads | Expected | |
| Secondary cycles repeat in a season (polycyclic diseases) | Expected | Phytophthora is a polycyclic example |
| The pathogen survives between seasons in residue, soil, seed, weeds | Not confirmed | |
| Every step for every pathogen | Not taught | Nursery example of one pathogen |

Science source: **not verified by web search** (the search tool refused the query). The instructor should check it against a plant pathology text.

### M3 L2 Why Insects Succeed (growth and development)

| Lesson claim | Video | Note |
| --- | --- | --- |
| Incomplete metamorphosis has three stages with a nymph | Expected | |
| Complete metamorphosis has egg, larva, pupa, adult | Expected | |
| Wing buds grow with each molt | Not confirmed | |
| Management consequence | Not taught | |

Science sources: https://ask.ifas.ufl.edu/publication/IN758 and https://travis-tx.tamu.edu/2023/01/23/insect-life-cycles-by-wizzie-brown/

### M3 L4 Fall armyworm

| Lesson claim | Video | Note |
| --- | --- | --- |
| Species is the fall armyworm on corn | Expected | |
| The larva feeds on the leaves | Expected | |
| Arrival in the Philippines in 2019 and DA management tools | Not taught | |
| Day counts per stage (not in the lesson) | Shown in the video | Check: warm weather values are egg 2 to 3 days, larva about 14, pupa 8 to 9, adult about 10 |

Science source: https://ask.ifas.ufl.edu/publication/IN255

### M4 L1 Weed seed bank

| Lesson claim | Video | Note |
| --- | --- | --- |
| Seeds are stored in the soil and keep emerging | Expected | |
| Prevent seed set to manage the seed bank | Expected | |
| Stale seedbed against purple nutsedge (PhilRice) | Not taught | Video is from the U.S. |

Science sources: https://crops.extension.iastate.edu/blog/bob-hartzler/harvest-weed-seed-control and https://blog-crop-news.extension.umn.edu/2022/09/weed-management-continues-at-harvest.html

### M4 L4 Seed dispersal

| Lesson claim | Video | Note |
| --- | --- | --- |
| Wind and water carry seeds | Expected | |
| Animals carry seeds on fur or by eating them | Expected | |
| People and machinery (contaminated seed, tools, tractors) | Partly expected | General plant video, not weeds only |
| Clean seed and equipment prevent spread | Not taught | |

Science source: https://extension.psu.edu/introduction-to-weeds-and-herbicides

### M4 L6 Herbicide resistance

| Lesson claim | Video | Note |
| --- | --- | --- |
| Repeated use of one tactic selects weeds it does not control | Expected | |
| Herbicide selection pressure leads to resistant biotypes | Expected | |
| Species shifts and other causes (tillage, crop rotation) | Not taught | Resistance only |
| Canadian pulse crop herbicide choices | Region specific | Not Philippine practice |

Science sources: https://courses.ems.psu.edu/geog3/node/1186 and https://crops.extension.iastate.edu/post/herbicide-program-development-using-many-sites-action

### M4 L7 Invasive species

| Lesson claim | Video | Note |
| --- | --- | --- |
| Definition of an invasive species | Expected | |
| People move species on purpose or by accident | Expected | |
| Trade, climate and land use change | Not confirmed | |
| Philippine examples | Not taught | Made in Minnesota |

Science source: https://ask.ifas.ufl.edu/publication/FR439

## Lessons skipped

No lesson is left without a card once all modules below are applied. Lessons without an accurate video have an original animation.

## Running it on the live database

From `backend/` (dry run first). Add `--module N` to apply one module:

```
node --env-file=.env scripts/migrate-lesson-animations.js
node --env-file=.env scripts/migrate-lesson-animations.js --apply
node --env-file=.env scripts/migrate-lesson-animations.js --restore backups/<file>.json
node --env-file=.env scripts/migrate-lesson-animations.js --restore backups/<file>.json --apply
```
