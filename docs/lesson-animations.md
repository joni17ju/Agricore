# Lesson animations ("Watch and learn")

Date: 2026-12-16. Data: `backend/content/animations.js`. Script: `backend/scripts/migrate-lesson-animations.js`.

## How far the videos were checked

Important: nobody has watched these videos from start to end. Each was checked from its title, its description, its length, three still frames and the owner's name. So every row below says **Yes** under "needs instructor confirmation". Please watch each video once before the live migration. To drop one, delete its line in the data file (or use "Remove the card" in the lesson editor).

All 27 cards use the owner's own player (all YouTube on youtube-nocookie.com; the one accurate Vimeo animation, CSIRO rust, refuses to play on other sites). Nothing is downloaded or re-hosted. Hosted files: 0 (a scripted Wikimedia Commons search, 6 queries per lesson, found only live footage or off-topic clips). Added app media size: 0 bytes. Candidates were judged from one contact sheet of still frames, the title, the owner's description and the length; lectures, talking heads, slide readings and live footage were left out.

## The player

Every card has the same frame, caption, controls and credit. Source order: a hosted file with an open licence (no logo, no overlay, our controls only), then Vimeo (title, byline and portrait turned off, our controls through Vimeo's postMessage API), then YouTube. Nothing loads from a video site before the student taps Play. When a video ends it goes back to the start and our poster returns, so end screens and "More videos" never show.

YouTube title and logo overlay: the old player options that hid it (showinfo, and modestbranding for the logo) were retired by YouTube in 2018 and 2023 and now do nothing. With controls=0 the title and channel appear for a few seconds at the start and fade during play. Libraries such as Plyr, Vidstack, react-player and lite-youtube-embed use the same official player, so they cannot remove it either; the ones that seem to hide it do so by scaling or covering the frame, which YouTube's terms do not allow. So the overlay stays as YouTube shows it, and hosted or Vimeo sources are preferred where an accurate one exists.

## Chosen animations

| Module, lesson | Animation and source | Author | Licence | Source type | Length | Needs instructor confirmation |
| --- | --- | --- | --- | --- | --- | --- |
| M1 L1 World Population and Food Supply | [Food by the Numbers](https://www.youtube.com/watch?v=CB9Enh6yP0w) | National Geographic | embedded from owner | YouTube | 102 s | Yes |
| M1 L2 Role of Crop Protection | [How to Protect Plants and Crops from Pests and Disease](https://www.youtube.com/watch?v=V2NK7KjBkDw) | Animal and Plant Health Agency (UK), Jammy Custard Animation | embedded from owner | YouTube | 214 s | Yes (UK rules) |
| M1 L3 Definition of Pests | [Pest Control](https://www.youtube.com/watch?v=g6LMw9I6rxU) | FuseSchool | embedded from owner | YouTube | 257 s | Yes (definition names animals mostly) |
| M1 L4 Economic Importance of Pests | [Understanding global food security and nutrition](https://www.youtube.com/watch?v=QJG7HmQyYcY) | BMLEH | embedded from owner | YouTube | 252 s | Yes (closest: food security, not pest losses only) |
| M1 L5 Disciplines in Crop Protection | [Integrated Pest Management](https://www.youtube.com/watch?v=GNjYBRgKVRg) | Indústria Brasileira de Árvores | embedded from owner | YouTube | 153 s | Yes (closest: forest IPM) |
| M2 L1 Plant Pathology | [Plant Disease](https://www.youtube.com/watch?v=05ITJlgPcR0) | FuseSchool | embedded from owner | YouTube | 363 s | Yes |
| M2 L2 Concepts of Plant Diseases | [Plant Disease](https://www.youtube.com/watch?v=05ITJlgPcR0) | FuseSchool | embedded from owner | YouTube | 363 s | Yes (no environment side of the triangle) |
| M2 L3 Causes of Plant Diseases | [Plant Disease](https://www.youtube.com/watch?v=05ITJlgPcR0) | FuseSchool | embedded from owner | YouTube | 363 s | Yes (living causes only) |
| M2 L5 Disease Epidemiology | [Phytoplasma infection model](https://www.youtube.com/watch?v=foyks_aruxs) | John Innes Centre | embedded from owner | YouTube | 40 s | Yes (model, no narration) |
| M2 L6 Variability of Plant Pathogens | [Evolution of plant pathogenic bacteria](https://www.youtube.com/watch?v=nCZZfXBU2Wg) | Science Animated for UWE Bristol | embedded from owner | YouTube | 112 s | Yes |
| M3 L1 Arthropod Pests | [Arthropods](https://www.youtube.com/watch?v=9ytn8Ain_xA) | EarthPen | embedded from owner | YouTube | 400 s | Yes |
| M3 L3 Recognizing Insect Orders | [Arthropods](https://www.youtube.com/watch?v=9ytn8Ain_xA) | EarthPen | embedded from owner | YouTube | 400 s | Yes (closest: no insect order animation found) |
| M3 L5 Vertebrate Pests | [How to control rice-field rats](https://www.youtube.com/watch?v=H3x0P21Wcgw) | IRRI | embedded from owner | YouTube | 499 s | Yes |
| M3 L6 Natural Enemies | [Pest Control](https://www.youtube.com/watch?v=g6LMw9I6rxU) | FuseSchool | embedded from owner | YouTube | 257 s | Yes (only part is on natural enemies) |
| M4 L3 Effects of Weeds | [Competition in Plants](https://www.youtube.com/watch?v=yGCFhiulDko) | Launchpad Learning | embedded from owner | YouTube | 104 s | Yes (woodland example) |
| M4 L5 Crop-Weed Competition | [Competition in Plants](https://www.youtube.com/watch?v=yGCFhiulDko) | Launchpad Learning | embedded from owner | YouTube | 104 s | Yes (woodland example) |
| M5 L1 Pest Problem Diagnosis | [Plant Disease](https://www.youtube.com/watch?v=05ITJlgPcR0) | FuseSchool | embedded from owner | YouTube | 363 s | Yes (closest: signs of disease) |
| M5 L2 Pest Management Concepts | [Integrated Pest Management](https://www.youtube.com/watch?v=GNjYBRgKVRg) | Indústria Brasileira de Árvores | embedded from owner | YouTube | 153 s | Yes (forest IPM) |
| M5 L3 Pest Management Strategies | [Pest Control](https://www.youtube.com/watch?v=g6LMw9I6rxU) | FuseSchool | embedded from owner | YouTube | 257 s | Yes |
| M5 L4 Planning Pest Management Programs | [Integrated Pest Management](https://www.youtube.com/watch?v=GNjYBRgKVRg) | Indústria Brasileira de Árvores | embedded from owner | YouTube | 153 s | Yes (forest IPM) |
| M2 L4 Disease Cycle | [Phytophthora disease cycle](https://www.youtube.com/watch?v=Rdq4Lohi3XQ) | Department of Horticulture, Oregon State University | embedded from owner | YouTube | 65 s | Yes |
| M3 L2 Why Insects Succeed | [Complete and Incomplete Metamorphosis](https://www.youtube.com/watch?v=6TGNIMEPS2k) | sci-ology | embedded from owner | YouTube | 72 s | Yes |
| M3 L4 Representative Insect Pests | [The Life Cycle of a Fall ArmyWorm](https://www.youtube.com/watch?v=xmD8Uqywm3o) | CropLife Philippines (source named: CABI) | embedded from owner | YouTube | 92 s | Yes |
| M4 L1 Weed Science | [The Weed Seed Bank](https://www.youtube.com/watch?v=j8vD_VUGXYI) | Bayer Crop Protection U.S. | embedded from owner | YouTube | 90 s | Yes (made by a company) |
| M4 L4 Reproduction and Establishment | [Dispersal of Seeds](https://www.youtube.com/watch?v=ZRHcKEGNyVY) | Macmillan Education India | embedded from owner | YouTube | 113 s | Yes |
| M4 L6 Change in Weed Population | [What is Herbicide Resistance?](https://www.youtube.com/watch?v=aqfC-tVOnCc) | Saskatchewan Pulse Growers | embedded from owner | YouTube | 96 s | Yes (Canada, pulse crops) |
| M4 L7 Invasive Species | [Invasive Species Cartoon Animation](https://www.youtube.com/watch?v=cm5kgrf1g1M) | UMN IGERT | embedded from owner | YouTube | 120 s | Yes (examples not Philippine) |

Many are longer than the preferred 90 seconds; shorter accurate animations were not found. The reason in the last column is also kept in the data file (confirm). Science sources for the new rows: FAO food security (https://www.fao.org/hunger/en/), FAO Integrated Pest Management (https://www.fao.org/pest-and-pesticide-management/ipm/integrated-pest-management/en/), APS disease triangle (https://www.apsnet.org/edcenter/foreducators/TeachingNotes/Pages/DiseaseTriangle.aspx), UC IPM natural enemies (https://ipm.ucanr.edu/natural-enemies/), IRRI Rice Knowledge Bank rats (http://www.knowledgebank.irri.org/).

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

M4 L2 Classification of Weeds: no animation of weed classes (life cycle, leaf type, habitat) was found, only live talks and garden videos. It is listed in SKIPPED in the checker.

## Running it on the live database

From `backend/` (dry run first). Add `--module N` to apply one module:

```
node --env-file=.env scripts/migrate-lesson-animations.js
node --env-file=.env scripts/migrate-lesson-animations.js --apply
node --env-file=.env scripts/migrate-lesson-animations.js --restore backups/<file>.json
node --env-file=.env scripts/migrate-lesson-animations.js --restore backups/<file>.json --apply
```
