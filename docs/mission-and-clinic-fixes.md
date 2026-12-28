# Missions, dashboard and Plant Clinic fixes (2026-12-28)

For the instructor and developers. It records what was checked and changed, and the
"source list": the symptoms, signs and diseases the Module 2 lessons teach. The
Plant Clinic may use only terms from this list.

## Where things live

| Part | Files |
| --- | --- |
| Student dashboard cards (Next Mission, Achievements, Leaderboard, Active Objectives, Weekly Activity) | frontend/src/components/student/DashboardWidgets.jsx, frontend/src/pages/student/StudentDashboard.jsx, frontend/src/components/student/student.css |
| Missions page and unlock rule | frontend/src/pages/student/MissionsPage.jsx, ModuleMissionPage.jsx, backend/utils/missionGate.js (server gate), backend/utils/studentCurriculum.js, check: `npm run check:mission-gate` |
| Plant Clinic content (plants, requests, symptom and disease options, answer keys, photos) | backend/content/plant-clinic/module-2.json (installed into the database by backend/scripts/install-plant-clinic.js); photos in frontend/public/images/inspection/module-2/c/ with credits in backend/content/plant-clinic/plantClinicCredits.json |
| Plant Clinic scoring (server side, same copy in the app) | backend/utils/plantClinic.js, frontend/src/utils/plantClinic.js |
| Plant Clinic screens (shelf, requests, examination table, field notes, diagnose form, results) | frontend/src/components/missions/clinic/ (PlantClinicGame.jsx, Book.jsx, Notifications.jsx, clinicArt.jsx, ClinicResultPanel.jsx, ClinicReview.jsx, clinic.css) |
| Module 2 lesson text | backend/content/four-as/module-2.js (4 A's lessons) and frontend/src/data/lessonContent/module2.js (seed copy) |

## Source list (from the Module 2 lessons)

Lesson numbers: L1 Plant Pathology, L2 Concepts of Plant Diseases, L3 Causes of Plant Diseases,
L4 Disease Cycle, L5 Disease Epidemiology, L6 Variability of Plant Pathogens.

### Symptoms (what changes in the plant)

| Term (lesson wording) | Lesson and section |
| --- | --- |
| Leaf spots, blights, cankers, rots, scabs (necrosis, tissue death) | L2, Symptom types: Necrosis |
| Wilting: plant droops although soil is moist | L2, Symptom types: Wilting |
| Yellowing (chlorosis), mosaic or mottled leaves, reddening | L2, Symptom types: Discolouration |
| Stunting, small leaves, rosetting | L2, Symptom types: Under-growth (hypoplasia) |
| Galls, witches' broom, excessive tillering or branching | L2, Symptom types: Over-growth (hyperplasia) |
| Mottled, curled or stunted growth (viruses) | L3, Biotic causes: Viruses |

### Signs (what you see of the pathogen)

| Term (lesson wording) | Lesson and section |
| --- | --- |
| Mycelium / fungal growth: cottony, felty or powdery growth | L2, Signs |
| Spore masses and fruiting bodies: pustules, black dots, powdery or sooty coatings | L2, Signs |
| Sclerotia: hard resting bodies of fungi | L2, Signs |
| Bacterial ooze: sticky or milky liquid | L2, Signs |

### Diseases and problems named in the lessons

| Disease or problem | Biotic or abiotic | Lesson and section |
| --- | --- | --- |
| Rice blast | biotic (fungus) | L2 Symptom types (necrosis example); L5 Measuring disease |
| Late blight (Phytophthora infestans) | biotic (oomycete) | L2 A pathogen is not the same as a disease |
| Bacterial wilt | biotic (bacterium) | L2 Symptom types (wilting example) |
| Fusarium wilt of banana (Tropical Race 4) | biotic (fungus) | L2 Symptom types; L6 Example from the Philippines |
| Bacterial blight of rice (Xanthomonas oryzae pv. oryzae) | biotic (bacterium) | L6 Variability; L3 quiz option "Bacterial blight" |
| Tungro of rice | biotic (virus) | L2 Symptom types (discolouration example) |
| Crown gall, root-knot galls (root-knot nematode) | biotic | L2 Symptom types (over-growth examples); L3 Nematodes |
| Sheath blight of rice | biotic (fungus) | L2 Signs (sclerotia example) |
| Rusts, mildews, leaf spots, rots, wilts (disease groups caused by fungi) | biotic (fungus) | L3 Biotic causes: Fungi |
| Cercospora leaf spot | biotic (fungus) | L1 lesson figure "Symptoms and signs" |
| Zinc deficiency (and other nutrient problems) | abiotic | L3 Abiotic causes |
| Drought, flooding, poor drainage, waterlogging | abiotic | L3 Abiotic causes; L1 Telling a healthy plant from a diseased plant |
| Extreme heat, frost | abiotic | L3 Abiotic causes |
| Herbicide damage, spray drift, chemical injury | abiotic | L3 Abiotic causes; L1 |

### Causal agent groups

Biotic: fungi, oomycetes (water molds), bacteria, viruses, nematodes, phytoplasmas,
parasitic plants (L3). Insects and herbivores are also listed as living causes of damage.
Abiotic: drought, poor drainage, nutrient or pH imbalance, frost, extreme heat,
chemical injury, physical damage (L3).

## Plant Clinic lists compared with the source list (before the changes)

### Symptom and sign choices (15, the same in every level)

| Id | Current label | Result |
| --- | --- | --- |
| leaf-spots | Leaf spots or lesions (dead tissue) | IN LESSONS (L2 necrosis) |
| blight | Blight (large areas die quickly) | IN LESSONS (L2 necrosis) |
| canker | Raised, corky spots (cankers) | IN LESSONS (L2 necrosis); the "raised, corky" wording is not taught |
| wilting | Wilting (droops although the soil is moist) | IN LESSONS (L2) |
| chlorosis | Yellowing (chlorosis) | IN LESSONS (L2) |
| mosaic | Mosaic or mottled leaves | IN LESSONS (L2) |
| leaf-curl | Curled or twisted leaves | IN LESSONS (L3, "curled growth"); "twisted" is not taught |
| stunting | Stunting (small, short plant) | IN LESSONS (L2) |
| galls | Galls or swellings | IN LESSONS (L2) |
| powdery | Powdery coating (a sign) | IN LESSONS (L2 signs) |
| pustules | Pustules of spores (a sign) | IN LESSONS (L2 signs) |
| fuzz | Fuzzy or cottony growth (a sign) | IN LESSONS (L2 signs, mycelium) |
| ooze | Bacterial ooze (a sign) | IN LESSONS (L2 signs) |
| sclerotia | Hard resting bodies (sclerotia, a sign) | IN LESSONS (L2 signs) |
| vascular | Brown streaks inside the stem | NOT IN LESSONS |

### Disease choices (19 across the levels)

| Id | Current name | Result |
| --- | --- | --- |
| peanut-leaf-spot | Cercospora leaf spot of peanut | IN LESSONS (leaf spots; Cercospora leaf spot lesson figure) |
| bean-rust | Bean rust | IN LESSONS (rusts, L3; "pustules of rust" in L2 practice) |
| corn-rust | Corn rust | IN LESSONS (rusts, L3) |
| powdery-mildew | Powdery mildew | IN LESSONS (mildews, L3; powdery coating, L2) |
| rice-blast | Rice blast | IN LESSONS (L2, L5) |
| late-blight | Late blight | IN LESSONS (L2) |
| bacterial-wilt | Bacterial wilt | IN LESSONS (L2) |
| fusarium-wilt | Fusarium wilt of banana (Panama disease) | IN LESSONS (L2, L6); "Panama disease" is not taught |
| bacterial-leaf-blight | Bacterial leaf blight of rice | IN LESSONS (L6, Xanthomonas oryzae pv. oryzae) |
| root-knot | Root-knot nematode | IN LESSONS (L2, L3) |
| zinc-deficiency | Zinc deficiency | IN LESSONS (L3, abiotic) |
| water-stress | Water stress (drought) | IN LESSONS (L3 drought, abiotic) |
| sunscald | Sunscald (sun and heat injury) | Term NOT IN LESSONS; the lessons say "extreme heat" (abiotic) |
| nitrogen-deficiency | Nitrogen deficiency | NOT IN LESSONS (only "nutrient shortage" in general) |
| mosaic-virus | Mosaic virus | NOT IN LESSONS (mosaic is a symptom; no disease of that name is taught) |
| rice-brown-spot | Rice brown spot | NOT IN LESSONS |
| anthracnose | Mango anthracnose | NOT IN LESSONS |
| sigatoka | Banana leaf spot (Sigatoka) | NOT IN LESSONS |
| citrus-canker | Citrus canker | NOT IN LESSONS (cankers are taught only as a symptom) |

### Likely cause choices (6)

Fungus, Oomycete (water mould), Bacterium, Virus, Nematode, Abiotic: all IN LESSONS (L3).
The task removes this question from the form; the cause is shown in the feedback instead.

### Shelf and requests (before)

| Level | Plants | Requests | Problem |
| --- | --- | --- | --- |
| 1 | 6 (2 peanut, 2 bean, tomato, pepper) | 2 | near identical pairs on the shelf |
| 2 | 8 (4 tomato, eggplant, 2 pepper, rice) | 3 | four tomatoes; a mosaic virus plant (not taught) |
| 3 | 8 (3 cucumber, 2 rice, 2 mango, pepper) | 3 | rice brown spot and mango anthracnose not taught |
| 4 | 8 (2 tomato, pepper, 2 rice, 2 corn, eggplant) | 3 | sunscald term not taught |
| 5 | 10 (4 banana, 3 rice, calamansi, corn, mango) | 4 | Sigatoka and citrus canker not taught |

## Unit 2: mission flow check

Checked in code and with `npm run check:mission-gate` (PASS):

- One mission per module: the Missions page and /student/modules/:id/mission show each module's levels as one mission (frontend/src/utils/missionsOverview.js, ModuleMissionPage.jsx).
- The mission unlocks only after every topic of the module is read: the server gate (backend/utils/missionGate.js, assertModuleRead in startMissionAttempt) and the lock in the app.
- Levels open in order: the server opens a level only when the level before it is passed (backend/utils/studentCurriculum.js), and the app asks the server again when a level starts.
- No jumps: the end of a level offers the next level of the same mission, Retry, or Finish module (back to the level map) (levelEndActions in frontend/src/utils/curriculum.js). "Continue to Module N" shows only after the module is cleared. The intro's link to the topic is a way back to read, not a redirect.

Changed: only the lock wording. The Missions card now says "Finish all topics of Module 2 to unlock." with the count beside it ("4 of 6 topics done"), and the mission page lock says the same. No scoring or unlock rule changed.

## Unit 3: student dashboard layout

- Cards in a row are the same height (grid rows stretch; each card is a flex column). The last line of each card (.dash-card__foot: Play, Continue reading, See the leaderboard, badge count, rank, Next goal) sits at the bottom, so buttons line up across a row.
- Next Mission (open): module, level title, a level path (one dot per level, the current one marked), Level n of N, best score on that level, the XP reward, then Play at the bottom. All cleared: the trophy line, the best score of each module, a tip, and See the leaderboard. The server adds levelsTotal, levelsPassed, bestScore and highlights (backend/utils/continueReading.js), read from attempts the dashboard already loads.
- Achievements ends with "n of N badges earned"; Leaderboard ends with "You are number n of N in your section" and, when the list is short, three lines on how to earn XP; Active Objectives ends with a "Next goal" line; the Weekly Activity chart grows with its card.
- check:responsive now measures the dashboard cards from 768 px wide: cards in one row within 2 px of the same height, and no empty band over 40 px inside a card.

## Unit 4: shelf and requests (done)

| Level | Shelf (4 crops) | Requests (plant) |
|---|---|---|
| 1 | Peanut, String bean, Tomato, Pepper | q1 peanut leaf spot (Peanut), q2 bean rust (String bean) |
| 2 | Tomato, Pepper, Eggplant, Rice | q1 bacterial wilt (Tomato), q3 zinc deficiency (Pepper) |
| 3 | Cucumber, Corn, Rice, Mango | q1 powdery mildew (Cucumber), q2 corn rust (Corn) |
| 4 | Tomato, Rice, Pepper, Eggplant | q1 late blight (Tomato), q2 bacterial leaf blight (Rice), q3 extreme heat (Pepper) |
| 5 | Banana, Rice, Corn, Mango | q1 Fusarium wilt (Banana), q2 bacterial leaf blight (Rice) |

- Dropped (two plants of one crop, or a disease not in the lessons): L2 root-knot tomato (a second tomato), L3 second cucumber, rice brown spot and mango anthracnose, L5 rice blast (a second rice), Sigatoka and calamansi canker. Corn rust moved from L4 to L3 (its own photos; L4 now has only one rice).
- Every request has requestMatch { plantId, crop, symptoms }. backend/test/clinicRequests.test.js checks that exactly one shelf plant has that crop and all those symptoms, and that it is the answer plant. The first sentence names the crop and what the leaves look like; the second line is a short field history. requestMatch never reaches the browser.
- L5 keeps a symptom seen only zoomed in: the wavy edge of the blight stripe on the rice leaf (20×).
- Shelf: each plant is its own real cut-out photo in the same square frame (fitted whole and centred), up to 168 px on laptops; on phones 4 frames fit the width with no sideways scroll.
- Tablets and phones: the current request is pinned over the examination table (tap for all requests). While the leaf is open on a phone it rides in the Requests button, so the photo keeps its height.
- check-plant-clinic.js: the ClinicArt search now accepts CRLF line ends (it failed on every Windows checkout).

## Unit 5: choices, "Likely cause" removed, pencil ticks (done)

- Symptom and sign choices (lesson wording, L2 Symptom types and Signs, with a plain meaning): symptoms Leaf spots, Blight, Wilting, Yellowing (chlorosis), Mosaic or mottled leaves, Stunting, Galls; signs Powdery growth, Pustules, Cottony or felty growth, Bacterial ooze, Sclerotia. Shown in two groups. Each level shows 6 or 7 (the right ones plus at least two wrong ones).
- Removed: "Brown streaks inside the stem" (not a lesson term; the streaks stay in the Stem and Roots clue of bacterial wilt and Fusarium wilt), "Curled or twisted leaves" and "Raised, corky spots" (not used by any plant; the lessons only list curling under viruses and name cankers without a meaning).
- Diseases or problems kept (5 per level): Cercospora leaf spot of peanut, Bean rust, Corn rust, Powdery mildew, Rice blast, Late blight, Bacterial wilt, Bacterial blight of rice, Fusarium wilt of banana, Root-knot nematode, Water stress (drought), Zinc deficiency, Extreme heat injury (was "Sunscald": the lessons say "extreme heat"). Removed: Mosaic virus, Nitrogen deficiency, Rice brown spot, Mango anthracnose, Banana leaf spot (Sigatoka), Citrus canker.
- "Likely cause" is gone from the form, the "still needed" list, the end check and the score. Points per level are still 100: the cause's 10 points moved to the disease or problem (match 15, disease or problem 30, status 10, symptoms 10, circled symptoms 25, tools 10). Pages stored with a cause still load, are accepted and score the same (the cause is ignored; an unknown one is still refused). The server still sends the cause list for pages opened before the update.
- After the level each page shows the cause in simple words and what to look for, for example "Bean rust is caused by a fungus. Look for small rusty brown bumps under the leaf that leave brown dust on your finger."
- Pencil tick: an SVG tick in graphite gray (a lead line and a lighter grain line, round ends) that draws in over 200 ms; no motion with reduced motion or the calm setting. The real checkbox stays in the label (keyboard, screen readers hear "checked"), rows are 44 px or more, a gold focus ring. The checked row gets a soft green wash. Field Notes has no checkboxes, so only the symptom list changed.
- check:responsive has plant-clinic-form-1 to 5: 4 equal photo frames, the request on screen, the filled diagnosis page with 2 ticks drawn, 5 to 7 choices, 4 to 5 diseases, no "Likely cause".

## Unit 6: live data (script written, NOT run)

The Plant Clinic levels live in the database (Module 2 missions, scenarioData). The site works with the old levels until the script runs (the old levels keep their 6 to 10 plants and old lists, without "Likely cause"). To put the new levels live, from a clean copy of origin/main:

```
git worktree add ../agricore-clinic origin/main
cd ../agricore-clinic/backend && npm ci
DOTENV_CONFIG_PATH=<path to the real backend/.env> node scripts/update-plant-clinic-content.js            # dry run
DOTENV_CONFIG_PATH=<path to the real backend/.env> node scripts/update-plant-clinic-content.js --apply    # backup to backups/, then write
DOTENV_CONFIG_PATH=<path to the real backend/.env> node scripts/update-plant-clinic-content.js            # must say "Nothing to change"
# undo: node scripts/update-plant-clinic-content.js --restore backups/module2-before-clinic-content-<time>.json --apply
```

- It stops unless the host is cluster0.yr9hbuy.mongodb.net and the database agricore_db, and prints only those two names.
- Each level keeps its mission, so attempts, progress and XP stay. A student with a level open at that moment gets the "Restart level" message.
- No new photos: every photo used is one of the credited Plant Clinic photos (the docs/credits.md table was rebuilt in Unit 7).

## Unit 7: checks, visual review and tests (done)

- check:responsive now opens the Plant Clinic: the case form of levels 1 to 5 (`plant-clinic-form-1..5`: grouped Symptoms and Signs, pencil ticks, no Likely cause), the result panel after a full level (`plant-clinic-done-1..5`) and the review with the cause sentence (`plant-clinic-review-1`, `-4`). check:layout runs the same form pages at 5 sizes.
- Visual review at 360 and 1366 px (contact sheets, not committed). Fixed: the book page arrows are now 48 px tap targets (44 px on a phone held sideways), the small link buttons are at least 44 px wide, and the cause sentence also shows in the result panel details.
- docs/credits.md: the Plant Clinic table was rebuilt from plantClinicCredits.json. The shelves now use 80 photos (63 need a credit line, 17 are public domain). No new photos were added.
- For the instructor: the mango photos in levels 3 and 5 are small and a bit grey; "Extreme heat injury" is the lesson name used in place of "Sunscald".
- Bundle size compared with 2985cd4: JS +5.5 KB, CSS +5.8 KB.
