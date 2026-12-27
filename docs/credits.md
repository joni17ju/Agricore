# Credits

Every outside photo or picture used on the student side, where its credit is stored, and where
students can read it. The credit data files are never edited by hand to remove a credit.

| What | Credit data | Shown to students |
| --- | --- | --- |
| Module cover photos (5) | frontend/public/images/modules/credits.json | The small Photo credit button on each cover (Modules cards and the module banner), and the Photo credits page (/student/credits). |
| Lesson figures (2) | frontend/public/images/lessons/credits.json | Under each figure in the lesson, and the Photo credits page. |
| Bug Lab insect photos (40) | frontend/public/images/entomology/module-3/credits.json | The Pest Dex credits tab, the game, and the Photo credits page. |
| Weed photos for labelling (20) | frontend/public/images/labelling/module-4/credits.json | The game, and the Photo credits page. |
| Plant Clinic leaf photos (160 crops of 115 photos) | backend/content/plant-clinic/plantClinicCredits.json | With the results after a level, and the Photo credits page through GET /api/credits/plant-clinic (author, licence and source only: no file, plant or symptom, so no answer is given away). |
| Leaderboard artwork | frontend/src/components/leaderboard/leaderboardArt.js | None used: the podium, medals, trophy and decorations are original SVG drawn for AgriCore. Any outside asset added later goes in that list (name, author, source, licence) and shows on the Photo credits page. |
