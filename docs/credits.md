# Credits

Every outside photo shown on the student side: where it is used, who made it, its source and license, and whether the license asks for a credit (attribution). This file is for the instructor and developers; students do not see it. The credit data files are never edited to remove a credit while the photo is in use. Old credit records stay at the end of this file as a history.

KEEP CREDIT means the license (CC BY, CC BY-SA) asks for attribution, so the photo must keep a credit students can reach. NO CREDIT NEEDED means CC0 or public domain.

## Where the credit data lives

| What | Credit data |
| --- | --- |
| Module cover photos | frontend/public/images/modules/credits.json |
| Lesson figures | frontend/public/images/lessons/credits.json |
| Bug Lab insect photos (Module 3) | frontend/public/images/entomology/module-3/credits.json |
| Weed photos for labelling (Module 4) | frontend/public/images/labelling/module-4/credits.json |
| Plant Clinic photos (Module 2) | backend/content/plant-clinic/plantClinicCredits.json (served to students without the plant or problem, so no answer is given away) |
| Leaderboard artwork | frontend/src/components/leaderboard/leaderboardArt.js (empty: the podium, medals, trophy and decorations are original SVG drawn for AgriCore) |

Not outside photos, no credit needed: the lesson diagrams drawn for AgriCore (frontend/public/images/lessons/module-1 to module-5, drawn by backend/scripts/build-lesson-diagrams.js; two of them hold photos, listed below with a # after the file name), the AgriCore and partner logos, and the leaderboard artwork.

## How students see credits (since 2026-12-28)

- No credit lines on the normal screens. The sidebar and the mobile menu have no Photo credits item.
- Module covers are all CC0, so they show no credit and no button.
- A photo whose license asks for a credit (CC BY, CC BY-SA) has a small round (i) button on it (frontend/src/components/common/PhotoInfo.jsx). It opens a small box with the author, the license (linked) and the source page. This is used on lesson figures and question pictures, Bug Lab photos (game, Pest Dex, review), weed labelling photos (game and review) and Plant Clinic photos (results after a level only, because a file title can name the answer).
- A small muted "Photo credits" link at the very bottom of the Profile page opens /student/credits, which lists only the photos that need a credit.
- If every photo becomes CC0, public domain or our own, the (i) buttons hide by themselves; then remove the Profile link and the /student/credits route.
- Not changed: the public landing page (not the student side) keeps its "Photo:" line, and the inspection game (Modules 1 and 2 scenario photos) shows a "Photo:" line only when an instructor typed a credit into a level.

## Replacements (2026-12-28)

The three module covers that needed a credit were replaced with photos that need none. Students no longer see a credit for any module cover.

| Module | Old photo (license) | New file | New photo (name or id) | Author | Source | License |
| --- | --- | --- | --- | --- | --- | --- |
| 1 Introduction to Crop Protection | Øyvind Holmstad (CC BY-SA 4.0) | modules/module-1-cover.webp and module-1-cover-sm.webp | File:Rice field in Bali 3.jpg | Lasthib | https://commons.wikimedia.org/wiki/File:Rice_field_in_Bali_3.jpg | CC0 1.0, attribution not required |
| 4 Weed Science | Josef Schlaghecken (CC BY 4.0) | modules/module-4-cover.webp and module-4-cover-sm.webp | File:Large green weed growing next to a small avocado plant in an organic farm in Peru.jpg | Juliale8 | https://commons.wikimedia.org/wiki/File:Large_green_weed_growing_next_to_a_small_avocado_plant_in_an_organic_farm_in_Peru.jpg | CC0 1.0, attribution not required |
| 5 Integrated Pest Management | Hedwig Storch (CC BY-SA 3.0) | modules/module-5-cover.webp and module-5-cover-sm.webp | File:Ladybug eating aphids. (49485764276).jpg | David S. Ferry III (Flickr) | https://commons.wikimedia.org/wiki/File:Ladybug_eating_aphids._(49485764276).jpg | CC0 1.0, attribution not required |

The covers are 1920 x 1080 (with a 640 x 360 copy), under 400 KB, made again on 2026-12-29 from the same original photos so they are sharp, cropped to 16:9 like the old ones. Alt text: CourseMap.jsx (moduleCoverAlt). The old JPEG files were deleted from frontend/public, so they are no longer in the student bundle.

Not replaced (the instructor decides):

- lessons/2/5-disease-triangle.jpg (Disease triangle, Johannes Rössel, CC BY-SA 3.0). AgriCore has its own drawn triangle (lessons/module-2/w03-fig1-disease-triangle.png) that could replace it, but the figure and its credit are stored in the live lesson, so a swap changes lesson data. Credit kept.
- lessons/2/1-symptoms-and-signs.jpg (Cercospora leaf spot, Ayman Esh, CC BY-SA 4.0). No free photo was found that surely shows the same disease. Credit kept.
- Bug Lab (36 photos), weed labelling (17 photos) and Plant Clinic (64 photos) with CC BY or CC BY-SA licenses. Each shows one exact species or disease; a swap could show the wrong one, so they keep their credits.

## Plant Clinic photos replaced (2026-12-29)

New cut-outs for the shelf and a real photo of the stem and roots for every plant. The two wilts (Level 2 Tomato, Level 5 Banana) keep the photo of the cut stem, because the clue is inside it. The eggplant root photos come from an open access paper (CC BY 4.0) and are smaller than the others (about 560 px). The peanut picture joins two real photos: pods of a pulled up plant and nodules on the roots. The old files stay in the folder until the live levels are updated (backend/scripts/update-plant-clinic-assets.js).

| Level | Plant | View | File | Photo | Author | License | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Peanut | shelf plant (new cut-out) | ec4ec5e6.webp, 1400x1123 | Arachis hypogaea (DITSL).JPG | James Steakley | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Arachis_hypogaea_(DITSL).JPG |
| 1 | Peanut | stem and roots | c8f67c73.webp, 1600x1600 | Peanut Nodules 2.jpg (right half) and File:Peanut Plant Harvest.jpg (left half) | Deodandem (nodules), Alabama Extension (pods, CC0) | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Peanut_Nodules_2.jpg |
| 1 | String bean | shelf plant (new cut-out) | 8ad1a57f.webp, 1400x943 | Pinto Bean Plant.jpg | Datadoggieein | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Pinto_Bean_Plant.jpg |
| 1 | String bean | stem and roots | 7a1c28b7.webp, 840x840 | Navy Bean Seed to Seedling Germination.jpg | B. Domangue | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Navy_Bean_Seed_to_Seedling_Germination.jpg |
| 1 | Tomato | shelf plant (new cut-out) | e166476a.webp, 1315x1206 | Paradajz u saksiji 07.jpg | Ljiljana Sundać | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Paradajz_u_saksiji_07.jpg |
| 1 | Tomato | stem and roots | 6a9b3a4b.webp, 1120x1120 | AgroFidanishtja Havolli tomato seedling roots.jpg | AgroFidanishtjaHavolli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling_roots.jpg |
| 1 | Pepper | stem and roots | 789d3eb7.webp, 640x640 | AgroFidanishtja Havolli pepper seedling.jpg | AgroFidanishtjaHavolli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_pepper_seedling.jpg |
| 2 | Tomato | shelf plant (new cut-out) | a9c85677.webp, 493x1311 | iNaturalist observation 338947286 | zebedeugalinha | CC BY 4.0 | https://www.inaturalist.org/observations/338947286 |
| 2 | Pepper | shelf plant (new cut-out) | 386c61fc.webp, 881x922 | Solanales, Capsicum annuum 12.jpg | DenesFeri | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Solanales_-_Capsicum_annuum_-_12.jpg |
| 2 | Pepper | stem and roots | 37c082fe.webp, 500x500 | AgroFidanishtja Havolli pepper seedling.jpg | AgroFidanishtjaHavolli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_pepper_seedling.jpg |
| 2 | Eggplant | stem and roots | ebcfc71e.webp, 500x500 | Potential of Trichoderma virens HZA14 in Controlling Verticillium Wilt Disease of Eggplant (Plants 2023, 12, 3761), Figure 5D | Tomah AA and co-authors (Plants, 2023) | CC BY 4.0 | https://doi.org/10.3390/plants12213761 |
| 2 | Rice | stem and roots | 5e19be64.webp, 1600x1600 | Rice rhizome.JPG | Desmanthus4food | CC BY-SA 3.0 US | https://commons.wikimedia.org/wiki/File:Rice_rhizome.JPG |
| 3 | Cucumber | stem and roots | e507d0d1.webp, 640x640 | Cucumis sativus var. "carosello" in seedbed.jpg | Affitisciuto | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Cucumis_sativus_var._%22carosello%22_in_seedbed.jpg |
| 3 | Corn | stem and roots | e09b61f2.webp, 644x644 | Zuckemais Keimling mit 27 cm Wurzel, Josef Schlaghecken.jpg | Schlaghecken Josef | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Zuckemais_Keimling_mit_27_cm_Wurzel--Josef_Schlaghecken.jpg |
| 3 | Rice | shelf plant (new cut-out) | 0a3ead23.webp, 976x1400 | Umur padi 25 hari.jpg | Namanegara | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Umur_padi_25_hari.jpg |
| 3 | Rice | stem and roots | c7f48d23.webp, 663x663 | Oryza sativa (Asian rice)- Root.jpg | Debdas Gain | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Oryza_sativa_(Asian_rice)-_Root.jpg |
| 3 | Mango | shelf plant (new cut-out) | 904f4ce1.webp, 1023x1064 | Starr 030807-0036 Mangifera indica.jpg | Forest & Kim Starr | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Starr_030807-0036_Mangifera_indica.jpg |
| 3 | Mango | stem and roots | 6cf95aa8.webp, 800x800 | Starr 030807-0036 Mangifera indica.jpg | Forest & Kim Starr | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Starr_030807-0036_Mangifera_indica.jpg |
| 4 | Tomato | shelf plant (new cut-out) | 2124b064.webp, 1060x880 | AgroFidanishtja Havolli tomato seedling.jpg | AgroFidanishtjaHavolli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling.jpg |
| 4 | Tomato | stem and roots | 18e957e6.webp, 800x800 | AgroFidanishtja Havolli tomato seedling.jpg | AgroFidanishtjaHavolli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling.jpg |
| 4 | Rice | shelf plant (new cut-out) | 2785f407.webp, 931x1400 | Reispflanzen einzeln.JPG | User:Mattes | Public domain | https://commons.wikimedia.org/wiki/File:Reispflanzen_einzeln.JPG |
| 4 | Rice | stem and roots | 819cde06.webp, 1300x1300 | Reispflanzen einzeln.JPG | User:Mattes | Public domain | https://commons.wikimedia.org/wiki/File:Reispflanzen_einzeln.JPG |
| 4 | Pepper | shelf plant (new cut-out) | c398174b.webp, 1312x897 | Paprika Sonnenbrand-1-Schlaghecken.jpg | Schlaghecken Josef | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg |
| 4 | Pepper | stem and roots | 0310f766.webp, 640x640 | AgroFidanishtja Havolli pepper seedling.jpg | AgroFidanishtjaHavolli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_pepper_seedling.jpg |
| 4 | Eggplant | shelf plant (new cut-out) | 97d166b9.webp, 666x1342 | 茄 Solanum melongena 20190331142634 01.jpg | Ping an Chang | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:%E8%8C%84_Solanum_melongena_20190331142634_01.jpg |
| 4 | Eggplant | stem and roots | f22c0fc5.webp, 500x500 | Potential of Trichoderma virens HZA14 in Controlling Verticillium Wilt Disease of Eggplant (Plants 2023, 12, 3761), Figure 5D | Tomah AA and co-authors (Plants, 2023) | CC BY 4.0 | https://doi.org/10.3390/plants12213761 |
| 5 | Banana | shelf plant (new cut-out) | e7075b78.webp, 1136x1110 | Homegrown small banana.JPG | Banana patrol (Wikimedia Commons user) | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Homegrown_small_banana.JPG |
| 5 | Rice | shelf plant (new cut-out) | c733ce2e.webp, 871x867 | iNaturalist observation 391099616 | Christoph Moning | CC BY 4.0 | https://www.inaturalist.org/observations/391099616 |
| 5 | Rice | stem and roots | d5e8ce0d.webp, 1500x1500 | Nahaufnahme von Reissetzlingen vor der Aussaat.jpg | Myrmux | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Nahaufnahme_von_Reissetzlingen_vor_der_Aussaat.jpg |
| 5 | Corn | shelf plant (new cut-out) | 4f929d04.webp, 803x1400 | Maize plant with fruit.jpg | Ay treasure | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Maize_plant_with_fruit.jpg |
| 5 | Corn | stem and roots | 985d84fa.webp, 983x983 | Prop roots of maize J2.jpg | Jamain | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Prop_roots_of_maize_J2.jpg |
| 5 | Mango | shelf plant (new cut-out) | 565f519f.webp, 877x1024 | Mango plant at Chinawal.jpg | abhiriksh | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Mango_plant_at_Chinawal.jpg |
| 5 | Mango | stem and roots | 057d8c72.webp, 1300x1300 | Mango indica seedling D150418.jpg | Tangopaso | Public domain | https://commons.wikimedia.org/wiki/File:Mango_indica_seedling_D150418.jpg |
| Tutorial | Practice tomato | leaf | cecd229e.webp | Early blight on tomato leaves (7871930010).jpg | Dwight Sipler | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Early_blight_on_tomato_leaves_(7871930010).jpg |

## Audit (2026-12-28, before the changes)

| Group | Photos | Attribution required | No attribution needed |
| --- | --- | --- | --- |
| Module covers | 5 | 3 | 2 |
| Lesson figures | 11 | 10 | 1 |
| Bug Lab (Module 3) | 40 | 36 | 4 |
| Weed labelling (Module 4) | 20 | 17 | 3 |
| Plant Clinic (Module 2) | 81 | 65 | 16 |

### Module covers

| File | Where it is used | Author | Source | License | Attribution required | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| modules/module-1-cover.jpg | Module 1 cover (Modules cards, module page banner) | Øyvind Holmstad | https://commons.wikimedia.org/wiki/File:A_farmer_woman_in_the_middle_of_her_rice_fields_in_Bohol_-_Philippines.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| modules/module-2-cover.jpg | Module 2 cover (Modules cards, module page banner) | Plant pests and diseases (Flickr) | https://commons.wikimedia.org/wiki/File:Banana-_Black_leaf_streak_(Black_sigatoka)_-_27812169681.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| modules/module-3-cover.jpg | Module 3 cover (Modules cards, module page banner) | Bernard Spragg. NZ | https://commons.wikimedia.org/wiki/File:Green_vegetable_bug.(Nezara_viridula)_(13121625294).jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| modules/module-4-cover.jpg | Module 4 cover (Modules cards, module page banner) | Josef Schlaghecken | https://commons.wikimedia.org/wiki/File:Erdmandelgras_(Cyperus_esculentus)_in_M%C3%B6hren,_Josef_Schlaghecken.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| modules/module-5-cover.jpg | Module 5 cover (Modules cards, module page banner) | Hedwig Storch | https://commons.wikimedia.org/wiki/File:Marienk%C3%A4fer_%2B_Blattlaus-3504.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |

### Lesson figures

| File | Where it is used | Author | Source | License | Attribution required | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| lessons/2/1-symptoms-and-signs.jpg | Module 2 lesson 1 (Symptoms and signs) | Ayman Esh | https://commons.wikimedia.org/wiki/File:Cercospora_beticola_spot_on_sugar_beet_leaf_2.JPG | CC BY-SA 4.0 | yes | KEEP CREDIT |
| lessons/2/5-disease-triangle.jpg | Module 2 lesson 5 (Disease triangle) | Johannes Rössel | https://commons.wikimedia.org/wiki/File:Plant_Disease_Triangle.svg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#viruses | Module 2 lesson 3 (Biotic causes: viruses) | Nozaki Michio (JIRCAS Photo Archive) | https://commons.wikimedia.org/wiki/File:Rice_plants_affected_by_tungro_disease1.jpg | CC BY 2.0 | yes | KEEP CREDIT |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#bacteria | Module 2 lesson 3 (Biotic causes: bacteria) | Clemson University, USDA Cooperative Extension Slide Series | https://commons.wikimedia.org/wiki/File:Ralstonis_wilt_symptom.jpg | Public domain | no | NO CREDIT NEEDED |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#fungi | Module 2 lesson 3 (Biotic causes: fungi) | Swarochi Tathagath | https://www.inaturalist.org/observations/137280243 | CC BY 4.0 | yes | KEEP CREDIT |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#insects | Module 2 lesson 3 (Biotic causes: insects) | Jeevan Jose, Kerala, India | https://commons.wikimedia.org/wiki/File:Leptocorisa_oratorius-Kadavoor-2016-02-07-001.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#parasitic-plants | Module 2 lesson 3 (Biotic causes: parasitic plants) | Loadmaster (David R. Tribble) | https://commons.wikimedia.org/wiki/File:Mistletoe-3428.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#herbivores | Module 2 lesson 3 (Biotic causes: herbivores) | Dominik Maximilián Ramík | https://www.inaturalist.org/observations/120643054 | CC BY 4.0 | yes | KEEP CREDIT |
| lessons/module-2/w04-fig2-biotic-causes-examples.jpg#nematodes | Module 2 lesson 3 (Biotic causes: nematodes) | William Wergin and Richard Sayre, USDA-ARS (colorized by Stephen Ausmus) | https://commons.wikimedia.org/wiki/File:A_juvenile_root-knot_nematode_(Meloidogyne_incognita)_penetrates_a_tomato_root_-_USDA-ARS.jpg | CC BY 2.0 | yes | KEEP CREDIT |
| lessons/module-3/w07-fig1-insect-and-mite.jpg#insect | Module 3 lesson 1 (Adult insect) | Charles J. Sharp | https://commons.wikimedia.org/wiki/File:Chinese_rice_grasshopper_(Oxya_chinensis).jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| lessons/module-3/w07-fig1-insect-and-mite.jpg#mite | Module 3 lesson 1 (Adult mite) | Gilles San Martin from Namur, Belgium | https://commons.wikimedia.org/wiki/File:Tetranychus_urticae_(4883560779).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |

### Bug Lab (Module 3)

| File | Where it is used | Author | Source | License | Attribution required | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| entomology/module-3/grasshopper.webp | Bug Lab game and Pest Dex: Chinese rice grasshopper | Charles J. Sharp | https://commons.wikimedia.org/wiki/File:Chinese_rice_grasshopper_(Oxya_chinensis).jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/wolf-spider.webp | Bug Lab game and Pest Dex: Wolf spider | Holger Krisp | https://commons.wikimedia.org/wiki/File:Pardosa-amentata-dunkle-wolfspinne.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| entomology/module-3/spider-mite.webp | Bug Lab game and Pest Dex: Two-spotted spider mite | Mike Bowie | https://www.inaturalist.org/observations/92339870 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/millipede.webp | Bug Lab game and Pest Dex: Millipede | Charles J. Sharp | https://commons.wikimedia.org/wiki/File:Anoplodesmus_saussurii,_India_2017.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/centipede.webp | Bug Lab game and Pest Dex: Giant centipede | Daderot | https://commons.wikimedia.org/wiki/File:Scolopendra_subspinipes_-_National_Museum_of_Natural_History,_United_States_-_DSC08514.JPG | CC0 | no | NO CREDIT NEEDED |
| entomology/module-3/pill-bug.webp | Bug Lab game and Pest Dex: Pill bug (woodlouse) | DidierFy | https://commons.wikimedia.org/wiki/File:Armadillidium_vulgare_05.2025_(4).jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/migratory-locust.webp | Bug Lab game and Pest Dex: Migratory locust | Holger Krisp | https://commons.wikimedia.org/wiki/File:Locusta-migratoria-wanderheuschrecke.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| entomology/module-3/rice-weevil.webp | Bug Lab game and Pest Dex: Rice weevil | picture taken by Olaf Leillinger | https://commons.wikimedia.org/wiki/File:Sitophilus.oryzae.7439.jpg | CC BY-SA 2.5 | yes | KEEP CREDIT |
| entomology/module-3/diamondback-moth.webp | Bug Lab game and Pest Dex: Diamondback moth | Bernard DUPONT from FRANCE | https://commons.wikimedia.org/wiki/File:Diamond-back_Moth_(Plutella_xylostella)_(29673919233).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| entomology/module-3/oriental-fruit-fly.webp | Bug Lab game and Pest Dex: Oriental fruit fly | Doreen | https://www.inaturalist.org/observations/119052136 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/thrips.webp | Bug Lab game and Pest Dex: Western flower thrips | Dave Kirkeby | https://commons.wikimedia.org/wiki/File:Frankliniella_occidentalis_7798.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/termite.webp | Bug Lab game and Pest Dex: Subterranean termite | Photo by Scott Bauer. | https://commons.wikimedia.org/wiki/File:Coptotermes_formosanus_shiraki_USGov_k8204-7.jpg | Public domain | no | NO CREDIT NEEDED |
| entomology/module-3/earwig.webp | Bug Lab game and Pest Dex: Earwig | Rhododendrites | https://commons.wikimedia.org/wiki/File:European_earwig_(81241).jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/rice-bug.webp | Bug Lab game and Pest Dex: Rice bug | Jeevan Jose, Kerala, India | https://commons.wikimedia.org/wiki/File:Leptocorisa_oratorius-Kadavoor-2016-02-07-001.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/brown-planthopper.webp | Bug Lab game and Pest Dex: Brown planthopper | portioid | https://commons.wikimedia.org/wiki/File:Nilaparvata_lugens_439632934.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/yellow-stem-borer.webp | Bug Lab game and Pest Dex: Yellow stem borer | Sabarni Sarker | https://www.inaturalist.org/observations/75450398 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/fall-armyworm.webp | Bug Lab game and Pest Dex: Fall armyworm (caterpillar) | Frank Peairs, Colorado State University, Bugwood.org | https://commons.wikimedia.org/wiki/File:Spodoptera_frugiperda_caterpillar01.jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| entomology/module-3/rhinoceros-beetle.webp | Bug Lab game and Pest Dex: Coconut rhinoceros beetle | Cun Cun | https://commons.wikimedia.org/wiki/File:Oryctes_rhinoceros_in_West_Java_(kumbang_tanduk).jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/green-leafhopper.webp | Bug Lab game and Pest Dex: Green leafhopper | Sagnik Dutta Roy | https://www.inaturalist.org/observations/313621181 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/banana-aphid.webp | Bug Lab game and Pest Dex: Banana aphid | Plant pests and diseases | https://commons.wikimedia.org/wiki/File:Banana_(Musa_sp.)-_Banana_aphids_(Pentalonia_nigronervosa_-_38567389801.jpg | CC0 | no | NO CREDIT NEEDED |
| entomology/module-3/rhinoceros-beetle-grub.webp | Bug Lab game and Pest Dex: Coconut rhinoceros beetle grub | Aravinth | https://commons.wikimedia.org/wiki/File:Oryctes_rhinoceros_larva.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/fall-armyworm-moth.webp | Bug Lab game and Pest Dex: Fall armyworm (moth) | Andy Reago & Chrissy McClarren | https://commons.wikimedia.org/wiki/File:-_9666_%E2%80%93_Spodoptera_frugiperda_%E2%80%93_Fall_Armyworm_Moth_(14862753532).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| entomology/module-3/fall-armyworm-damage.webp | Bug Lab game and Pest Dex: Fall armyworm damage on corn | Wee Hong | https://commons.wikimedia.org/wiki/File:Zea_mays_damaged_by_Spodoptera_frugiperda_(200218-0814).jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/yellow-stem-borer-2.webp | Bug Lab game and Pest Dex: Yellow stem borer | Cheryl Stinchcomb | https://www.inaturalist.org/observations/187503719 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/thrips-2.webp | Bug Lab game and Pest Dex: Western flower thrips | Dave Kirkeby | https://commons.wikimedia.org/wiki/File:Frankliniella_occidentalis_7899.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/asian-house-rat.webp | Bug Lab game and Pest Dex: Asian house rat | Ankur Nandi | https://www.inaturalist.org/observations/348456720 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/rice-field-rat.webp | Bug Lab game and Pest Dex: Rice-field rat | Jan Ebr & Ivana Ebrová | https://www.inaturalist.org/observations/143331924 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/polynesian-rat.webp | Bug Lab game and Pest Dex: Polynesian rat | Dominik Maximilián Ramík | https://www.inaturalist.org/observations/120643054 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/house-mouse.webp | Bug Lab game and Pest Dex: House mouse | Justin | https://www.inaturalist.org/observations/137177558 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/tree-sparrow.webp | Bug Lab game and Pest Dex: Eurasian tree sparrow | Laitche | https://commons.wikimedia.org/wiki/File:Tree_Sparrow_August_2007_Osaka_Japan.jpg | Public domain | no | NO CREDIT NEEDED |
| entomology/module-3/scaly-breasted-munia.webp | Bug Lab game and Pest Dex: Scaly-breasted munia | Michael Kuhn | https://commons.wikimedia.org/wiki/File:Scaly-Breasted_Munia_on_a_Palm_Tree_Leaf_(55021760623).jpg | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/java-sparrow.webp | Bug Lab game and Pest Dex: Java sparrow | Perry Quan from Oakville, Canada | https://commons.wikimedia.org/wiki/File:Padda_oryzivora_-Bird_Kingdom,_Niagara_Falls,_Canada-8a.jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| entomology/module-3/lady-beetle.webp | Bug Lab game and Pest Dex: Six-spotted lady beetle | Slunky | https://www.inaturalist.org/observations/376625847 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/green-lacewing.webp | Bug Lab game and Pest Dex: Green lacewing | Alvesgaspar | https://commons.wikimedia.org/wiki/File:Crisopid_July_2013-9.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| entomology/module-3/mirid-bug.webp | Bug Lab game and Pest Dex: Mirid bug | Cheryl Stinchcomb | https://www.inaturalist.org/observations/137149087 | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/trichogramma.webp | Bug Lab game and Pest Dex: Trichogramma wasp | Lin et al. (2023) | https://commons.wikimedia.org/wiki/File:Trichogramma_chilonis_(10.3897-BDJ.11.e108794)_Figure_2b.png | CC BY 4.0 | yes | KEEP CREDIT |
| entomology/module-3/lynx-spider.webp | Bug Lab game and Pest Dex: Lynx spider | Jeevan Jose, Kerala, India | https://commons.wikimedia.org/wiki/File:Oxyopes_javanus-Kadavoor-2016-06-17-002.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/metarhizium.webp | Bug Lab game and Pest Dex: Green muscardine fungus | Milksloong | https://commons.wikimedia.org/wiki/File:Metarhizium_majus.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/dragonfly.webp | Bug Lab game and Pest Dex: Globe skimmer dragonfly | Jeevan Jose, Kerala, India | https://commons.wikimedia.org/wiki/File:Pantala_flavescens-Kadavoor-2017-05-04-002.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| entomology/module-3/barn-owl.webp | Bug Lab game and Pest Dex: Barn owl | Carlos Delgado | https://commons.wikimedia.org/wiki/File:Tyto_alba_-_Cetrer%C3%ADa_-_02.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |

### Weed labelling (Module 4)

| File | Where it is used | Author | Source | License | Attribution required | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| labelling/module-4/goosegrass-whole-plant.jpg | Weed labelling game: Goosegrass (Eleusine indica) | Harry Rose from South West Rocks, Australia | https://commons.wikimedia.org/wiki/File:Eleusine_indica_plant3_(7120799113).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| labelling/module-4/grass-leaf-junction.jpg | Weed labelling game: Goosegrass (Eleusine indica) | Harry Rose from South West Rocks, Australia | https://commons.wikimedia.org/wiki/File:Eleusine_indica_ligule2_(7120807323).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| labelling/module-4/goosegrass-seed-head.jpg | Weed labelling game: Goosegrass (Eleusine indica) | Prenn | https://commons.wikimedia.org/wiki/File:Eleusine_indica_01.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| labelling/module-4/nutsedge-whole-plant.jpg | Weed labelling game: Purple nutsedge (Cyperus rotundus) | Stefan.lefnaer | https://commons.wikimedia.org/wiki/File:Cyperus_rotundus_sl59.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| labelling/module-4/nutsedge-tubers.jpg | Weed labelling game: Purple nutsedge (Cyperus rotundus) | Stefan.lefnaer | https://commons.wikimedia.org/wiki/File:Cyperus_rotundus_sl56.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| labelling/module-4/nutsedge-flower-head.jpg | Weed labelling game: Purple nutsedge (Cyperus rotundus) | Javier martin | https://commons.wikimedia.org/wiki/File:Cyperus_rotundus_Habitus_2010-7-11_LagunadelaMata.jpg | Public domain | no | NO CREDIT NEEDED |
| labelling/module-4/spiny-amaranth-plant.jpg | Weed labelling game: Spiny amaranth (Amaranthus spinosus) | Dinesh Valke from Thane, India | https://commons.wikimedia.org/wiki/File:Amaranthus_spinosus_(3166494660).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| labelling/module-4/amaranth-spines.jpg | Weed labelling game: Spiny amaranth (Amaranthus spinosus) | Dinesh Valke from Thane, India | https://commons.wikimedia.org/wiki/File:Amaranthus_spinosus_(3098033028).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| labelling/module-4/amaranth-taproot.jpg | Weed labelling game: Prostrate pigweed (Amaranthus blitoides) | SB Johnny | https://commons.wikimedia.org/wiki/File:Amaranthus_blitoides_with_root_8601.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| labelling/module-4/broadleaf-leaf.jpg | Weed labelling game: Hagonoy (Chromolaena odorata) | Monalperoth | https://commons.wikimedia.org/wiki/File:Chromolaena_odorata_communist_appa_tuvvur.JPG | CC BY-SA 4.0 | yes | KEEP CREDIT |
| labelling/module-4/broadleaf-seedling.jpg | Weed labelling game: Redroot pigweed (Amaranthus retroflexus) | Salicyna | https://commons.wikimedia.org/wiki/File:Amaranthus_retroflexus_2018-07-22_6930.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| labelling/module-4/hagonoy-plant.jpg | Weed labelling game: Hagonoy (Chromolaena odorata) | Vengolis | https://commons.wikimedia.org/wiki/File:Chromolaena_odorata_8575.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| labelling/module-4/hagonoy-flower-heads.jpg | Weed labelling game: Hagonoy (Chromolaena odorata) | Vis M | https://commons.wikimedia.org/wiki/File:Chromolaena_odorata_flower-.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| labelling/module-4/hagonoy-invasion.jpg | Weed labelling game: Hagonoy (Chromolaena odorata) | DXLINH | https://commons.wikimedia.org/wiki/File:Pbopbop.jpg | Public domain | no | NO CREDIT NEEDED |
| labelling/module-4/water-hyacinth-plant.jpg | Weed labelling game: Water hyacinth (Pontederia crassipes) | Forest & Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_070123-3661_Eichhornia_crassipes.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| labelling/module-4/water-hyacinth-flower.jpg | Weed labelling game: Water hyacinth (Pontederia crassipes) | Bernard DUPONT from FRANCE | https://commons.wikimedia.org/wiki/File:Day_33_Common_Water_Hyacinth_(Pontederia_crassipes),_an_invasive_plant_from_South_America_..._(53278953746).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| labelling/module-4/clogged-canal.jpg | Weed labelling game: Water hyacinth (Pontederia crassipes) | Wilfredo Rodríguez (Wilfredor) | https://commons.wikimedia.org/wiki/File:Bora_(Pontederia_crassipes)_en_el_Paseo_del_Lago,_Maracaibo_2.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| labelling/module-4/cogon-flower-head.jpg | Weed labelling game: Cogon (Imperata cylindrica) | Harry Rose from South West Rocks, Australia | https://commons.wikimedia.org/wiki/File:Imperata_cylindrica_flowerhead1_(8232608657).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| labelling/module-4/cogon-stand.jpg | Weed labelling game: Cogon (Imperata cylindrica) | Harry Rose from South West Rocks, Australia | https://commons.wikimedia.org/wiki/File:Imperata_cylindrica_habit1_(8232611967).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| labelling/module-4/cogon-field.jpg | Weed labelling game: Cogon (Imperata cylindrica) | Apurv013 | https://commons.wikimedia.org/wiki/File:Imperata_cylindrica_-_Cogon_grass.jpg | CC0 | no | NO CREDIT NEEDED |

### Plant Clinic (Module 2)

| File | Where it is used | Author | Source | License | Attribution required | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| inspection/module-2/c/0310f766.webp | Plant Clinic stem: L4 Pepper | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_pepper_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/057d8c72.webp | Plant Clinic stem: L5 Mango | Tangopaso | https://commons.wikimedia.org/wiki/File:Mango_indica_seedling_D150418.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/0a3ead23.webp | Plant Clinic plant: L3 Rice | Namanegara | https://commons.wikimedia.org/wiki/File:Umur_padi_25_hari.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/0f996acf.webp | Plant Clinic plant: L2 Rice | 余世文 | https://www.inaturalist.org/observations/275434427 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/18e957e6.webp | Plant Clinic stem: L4 Tomato | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1ab20bfa.webp | Plant Clinic plant: L1 Pepper | Jeff Kwapil | https://commons.wikimedia.org/wiki/File:Hungarian_wax_pepper_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/203dd16a.webp | Plant Clinic leaf: L2 Pepper | Dacnoh | https://commons.wikimedia.org/wiki/File:Capsicum_annuum_clorosis.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/2124b064.webp | Plant Clinic plant: L4 Tomato | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/2234ac9e.webp | Plant Clinic thumb: L4 Eggplant | Ping an Chang | https://commons.wikimedia.org/wiki/File:%E8%8C%84_Solanum_melongena_20190331142634_01.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/23369d91.webp | Plant Clinic thumb: L3 Corn | swords | https://www.inaturalist.org/observations/334914399 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/24810690.webp | Plant Clinic leaf: L2 Tomato | Clemson University, USDA Cooperative Extension Slide Series | https://commons.wikimedia.org/wiki/File:Ralstonis_wilt_symptom.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/2785f407.webp | Plant Clinic plant: L4 Rice | User:Mattes | https://commons.wikimedia.org/wiki/File:Reispflanzen_einzeln.JPG | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/28403620.webp | Plant Clinic leaf: L3 Cucumber | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Zucchini_Echter-Mehltau_Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/298d73d5.webp | Plant Clinic thumb: L1 Pepper | Jeff Kwapil | https://commons.wikimedia.org/wiki/File:Hungarian_wax_pepper_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/301fe3f3.webp | Plant Clinic leaf: L5 Mango | Forest &amp; Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_080117-2182_Mangifera_indica.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/30881c13.webp | Plant Clinic thumb: L3 Rice | Namanegara | https://commons.wikimedia.org/wiki/File:Umur_padi_25_hari.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/32116fea.webp | Plant Clinic leaf: L2 Rice | iNaturalist user | https://www.inaturalist.org/observations/176560165 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/37c082fe.webp | Plant Clinic stem: L2 Pepper | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_pepper_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/386c61fc.webp | Plant Clinic plant: L2 Pepper | DenesFeri | https://commons.wikimedia.org/wiki/File:Solanales_-_Capsicum_annuum_-_12.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/3d249f9d.webp | Plant Clinic leaf: L4 Pepper | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/402fae3f.webp | Plant Clinic thumb: L5 Corn | Ay treasure | https://commons.wikimedia.org/wiki/File:Maize_plant_with_fruit.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/419db3f4.webp | Plant Clinic thumb: L4 Rice | User:Mattes | https://commons.wikimedia.org/wiki/File:Reispflanzen_einzeln.JPG | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/43e63659.webp | Plant Clinic plant: L2 Eggplant | Tiia Monto | https://commons.wikimedia.org/wiki/File:Solanum_melongena.png | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4adff430.webp | Plant Clinic thumb: L2 Pepper | DenesFeri | https://commons.wikimedia.org/wiki/File:Solanales_-_Capsicum_annuum_-_12.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4b8e3a3e.webp | Plant Clinic thumb: L1 String bean | Datadoggieein | https://commons.wikimedia.org/wiki/File:Pinto_Bean_Plant.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/4c44e443.webp | Plant Clinic leaf: L1 String bean | Jan Sheppard | https://www.inaturalist.org/observations/181404426 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4ef0ba23.webp | Plant Clinic thumb: L4 Tomato | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4f929d04.webp | Plant Clinic plant: L5 Corn | Ay treasure | https://commons.wikimedia.org/wiki/File:Maize_plant_with_fruit.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/512a9a95.webp | Plant Clinic thumb: L1 Peanut | James Steakley | https://commons.wikimedia.org/wiki/File:Arachis_hypogaea_(DITSL).JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/51f4133b.webp | Plant Clinic leaf: L1 Pepper | Gianni Del Bufalo bygdb | https://www.inaturalist.org/observations/15677634 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/565f519f.webp | Plant Clinic plant: L5 Mango | abhiriksh | https://commons.wikimedia.org/wiki/File:Mango_plant_at_Chinawal.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/57e951f2.webp | Plant Clinic leaf: L2 Eggplant | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-090801-3514-Solanum_melongena-leaf-Olinda-Maui_(24877575671).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/5e19be64.webp | Plant Clinic stem: L2 Rice | Desmanthus4food | https://commons.wikimedia.org/wiki/File:Rice_rhizome.JPG | CC BY-SA 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/5e55bbec.webp | Plant Clinic stem: L5 Banana | Scot Nelson | https://commons.wikimedia.org/wiki/File:Banana_(variety-_Koa_e%27_Kea)-_Fusarium_wilt_(Panama_disease).jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/63b5d8fc.webp | Plant Clinic thumb: L3 Mango | Forest & Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_030807-0036_Mangifera_indica.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6a9b3a4b.webp | Plant Clinic stem: L1 Tomato | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling_roots.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6cf95aa8.webp | Plant Clinic stem: L3 Mango | Forest & Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_030807-0036_Mangifera_indica.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6dbf9cf6.webp | Plant Clinic leaf: L1 Tomato | Kolforn (Kolforn) I'd appreciate if you could mail me (Kolforn@gmail.com) if you want to use this picture out of the Wik | https://commons.wikimedia.org/wiki/File:2017-12-21_Moneymaker_tomato_plant_(Solanum_lycopersicum),_Albufeira.JPG | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6e34c467.webp | Plant Clinic thumb: L2 Eggplant | Tiia Monto | https://commons.wikimedia.org/wiki/File:Solanum_melongena.png | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/773b4a71.webp | Plant Clinic leaf: L3 Corn | Senna Bryce Robeson | https://www.inaturalist.org/observations/180535915 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/789d3eb7.webp | Plant Clinic stem: L1 Pepper | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_pepper_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/7a1c28b7.webp | Plant Clinic stem: L1 String bean | B. Domangue | https://commons.wikimedia.org/wiki/File:Navy_Bean_Seed_to_Seedling_Germination.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/80fb7d84.webp | Plant Clinic thumb: L3 Cucumber | Philafrenzy | https://commons.wikimedia.org/wiki/File:Dar_cucumber_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/819cde06.webp | Plant Clinic stem: L4 Rice | User:Mattes | https://commons.wikimedia.org/wiki/File:Reispflanzen_einzeln.JPG | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/8a422ef4.webp | Plant Clinic thumb: L2 Tomato | zebedeugalinha | https://www.inaturalist.org/observations/338947286 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/8ad1a57f.webp | Plant Clinic plant: L1 String bean | Datadoggieein | https://commons.wikimedia.org/wiki/File:Pinto_Bean_Plant.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/904f4ce1.webp | Plant Clinic plant: L3 Mango | Forest & Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_030807-0036_Mangifera_indica.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/90e8b58e.webp | Plant Clinic thumb: L5 Rice | Christoph Moning | https://www.inaturalist.org/observations/391099616 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/941aba34.webp | Plant Clinic leaf: L4 Tomato | Scot Nelson from Honolulu, Hawaii, USA | https://commons.wikimedia.org/wiki/File:Tomato_late_blight_leaf_sporulating_lesions_1_(5816170621).jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/97d166b9.webp | Plant Clinic plant: L4 Eggplant | Ping an Chang | https://commons.wikimedia.org/wiki/File:%E8%8C%84_Solanum_melongena_20190331142634_01.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/981f6bff.webp | Plant Clinic thumb: L4 Pepper | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/985d84fa.webp | Plant Clinic stem: L5 Corn | Jamain | https://commons.wikimedia.org/wiki/File:Prop_roots_of_maize_J2.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/995fd2e7.webp | Plant Clinic leaf: L3 Rice | Joseph McPhail, some rights reserved (CC BY) | https://www.inaturalist.org/photos/234094096 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a9c85677.webp | Plant Clinic plant: L2 Tomato | zebedeugalinha | https://www.inaturalist.org/observations/338947286 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ab2b01a2.webp | Plant Clinic leaf: L5 Rice | Donald Groth, Louisiana State University AgCenter, Bugwood.org | https://commons.wikimedia.org/wiki/File:Bacterial_blight_of_rice.jpeg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/b82f169e.webp | Plant Clinic stem: L2 Tomato | Clemson University, USDA Cooperative Extension Slide Series, Bugwood.org | https://commons.wikimedia.org/wiki/File:Ralstonia_solanacearum_symptoms.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/b85ef897.webp | Plant Clinic plant: L3 Cucumber | Philafrenzy | https://commons.wikimedia.org/wiki/File:Dar_cucumber_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/bdad5ba9.webp | Plant Clinic leaf: L5 Banana | Plant pests and diseases | https://commons.wikimedia.org/wiki/File:Banana_(Variety-_Koa_e_Kea)-_Fusarium_wilt_(Panama_disease)_-_40318106271.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/c2cc7e7b.webp | Plant Clinic leaf: L1 Peanut | Crap Fou | https://www.inaturalist.org/observations/230990642 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/c398174b.webp | Plant Clinic plant: L4 Pepper | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/c733ce2e.webp | Plant Clinic plant: L5 Rice | Christoph Moning | https://www.inaturalist.org/observations/391099616 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/c7f48d23.webp | Plant Clinic stem: L3 Rice | Debdas Gain | https://commons.wikimedia.org/wiki/File:Oryza_sativa_(Asian_rice)-_Root.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/c8f67c73.webp | Plant Clinic stem: L1 Peanut | Deodandem (nodules), Alabama Extension (pods, CC0) | https://commons.wikimedia.org/wiki/File:Peanut_Nodules_2.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ca580511.webp | Plant Clinic thumb: L2 Rice | 余世文 | https://www.inaturalist.org/observations/275434427 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/cecd229e.webp | Plant Clinic leaf: the practice tomato of the tutorial | Dwight Sipler | https://commons.wikimedia.org/wiki/File:Early_blight_on_tomato_leaves_(7871930010).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/d3bf4158.webp | Plant Clinic thumb: L5 Mango | abhiriksh | https://commons.wikimedia.org/wiki/File:Mango_plant_at_Chinawal.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/d41e3146.webp | Plant Clinic leaf: L4 Eggplant | Joydeep | https://commons.wikimedia.org/wiki/File:Solanum_melongena_leaf_03_09_2012.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/d535727a.webp | Plant Clinic plant: L3 Corn | swords | https://www.inaturalist.org/observations/334914399 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/d5e8ce0d.webp | Plant Clinic stem: L5 Rice | Myrmux | https://commons.wikimedia.org/wiki/File:Nahaufnahme_von_Reissetzlingen_vor_der_Aussaat.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/e09b61f2.webp | Plant Clinic stem: L3 Corn | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Zuckemais_Keimling_mit_27_cm_Wurzel--Josef_Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/e166476a.webp | Plant Clinic plant: L1 Tomato | Ljiljana Sundać | https://commons.wikimedia.org/wiki/File:Paradajz_u_saksiji_07.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/e1a743dc.webp | Plant Clinic thumb: L1 Tomato | Ljiljana Sundać | https://commons.wikimedia.org/wiki/File:Paradajz_u_saksiji_07.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/e507d0d1.webp | Plant Clinic stem: L3 Cucumber | Affitisciuto | https://commons.wikimedia.org/wiki/File:Cucumis_sativus_var._%22carosello%22_in_seedbed.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/e7075b78.webp | Plant Clinic plant: L5 Banana | Banana patrol (Wikimedia Commons user) | https://commons.wikimedia.org/wiki/File:Homegrown_small_banana.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ebcfc71e.webp | Plant Clinic stem: L2 Eggplant | Tomah AA and co-authors (Plants, 2023) | https://doi.org/10.3390/plants12213761 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ec4ec5e6.webp | Plant Clinic plant: L1 Peanut | James Steakley | https://commons.wikimedia.org/wiki/File:Arachis_hypogaea_(DITSL).JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f22c0fc5.webp | Plant Clinic stem: L4 Eggplant | Tomah AA and co-authors (Plants, 2023) | https://doi.org/10.3390/plants12213761 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f638e1e1.webp | Plant Clinic leaf: L3 Mango | Elayabharathi Saravanan | https://commons.wikimedia.org/wiki/File:Mango_leaf_2.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/fb4f569b.webp | Plant Clinic thumb: L5 Banana | Banana patrol (Wikimedia Commons user) | https://commons.wikimedia.org/wiki/File:Homegrown_small_banana.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/fc59a4d4.webp | Plant Clinic leaf: L5 Corn | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-080914-9918-Zea_mays-leaf-Makawao-Maui_(24899276416).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/fd3f819e.webp | Plant Clinic leaf: L4 Rice | Donald Groth, Louisiana State University AgCenter, Bugwood.org | https://commons.wikimedia.org/wiki/File:Bacterial_blight_of_rice.jpeg | CC BY 3.0 US | yes | KEEP CREDIT |


## Credit history

Old credit records of photos that are no longer used. Kept as a record; not shown to students.

| File | Used until | Where it was used | Author | Source | License | License link | Original file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| modules/module-1-cover.jpg and module-1-cover-sm.jpg | 2026-12-28 | Module 1 cover | Øyvind Holmstad | https://commons.wikimedia.org/wiki/File:A_farmer_woman_in_the_middle_of_her_rice_fields_in_Bohol_-_Philippines.jpg | CC BY-SA 4.0 | https://creativecommons.org/licenses/by-sa/4.0/ | https://upload.wikimedia.org/wikipedia/commons/8/8f/A_farmer_woman_in_the_middle_of_her_rice_fields_in_Bohol_-_Philippines.jpg |
| modules/module-4-cover.jpg and module-4-cover-sm.jpg | 2026-12-28 | Module 4 cover | Josef Schlaghecken | https://commons.wikimedia.org/wiki/File:Erdmandelgras_(Cyperus_esculentus)_in_M%C3%B6hren,_Josef_Schlaghecken.jpg | CC BY 4.0 | https://creativecommons.org/licenses/by/4.0/ | https://upload.wikimedia.org/wikipedia/commons/1/1f/Erdmandelgras_%28Cyperus_esculentus%29_in_M%C3%B6hren%2C_Josef_Schlaghecken.jpg |
| modules/module-5-cover.jpg and module-5-cover-sm.jpg | 2026-12-28 | Module 5 cover | Hedwig Storch | https://commons.wikimedia.org/wiki/File:Marienk%C3%A4fer_%2B_Blattlaus-3504.jpg | CC BY-SA 3.0 | https://creativecommons.org/licenses/by-sa/3.0/ | https://upload.wikimedia.org/wikipedia/commons/4/44/Marienk%C3%A4fer_%2B_Blattlaus-3504.jpg |
