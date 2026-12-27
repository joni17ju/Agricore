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

Not outside photos, no credit needed: the lesson diagrams drawn for AgriCore (frontend/public/images/lessons/module-1 to module-5), the AgriCore and partner logos, and the leaderboard artwork.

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

New covers are 1600 x 900 WebP (with a 640 x 360 copy), under 300 KB, cropped to 16:9 like the old ones. Alt text: CourseMap.jsx (moduleCoverAlt). The old JPEG files were deleted from frontend/public, so they are no longer in the student bundle.

Not replaced (the instructor decides):

- lessons/2/5-disease-triangle.jpg (Disease triangle, Johannes Rössel, CC BY-SA 3.0). AgriCore has its own drawn triangle (lessons/module-2/w03-fig1-disease-triangle.png) that could replace it, but the figure and its credit are stored in the live lesson, so a swap changes lesson data. Credit kept.
- lessons/2/1-symptoms-and-signs.jpg (Cercospora leaf spot, Ayman Esh, CC BY-SA 4.0). No free photo was found that surely shows the same disease. Credit kept.
- Bug Lab (36 photos), weed labelling (17 photos) and Plant Clinic (122 photos) with CC BY or CC BY-SA licenses. Each shows one exact species or disease; a swap could show the wrong one, so they keep their credits.

## Audit (2026-12-28, before the changes)

| Group | Photos | Attribution required | No attribution needed |
| --- | --- | --- | --- |
| Module covers | 5 | 3 | 2 |
| Lesson figures | 2 | 2 | 0 |
| Bug Lab (Module 3) | 40 | 36 | 4 |
| Weed labelling (Module 4) | 20 | 17 | 3 |
| Plant Clinic (Module 2) | 160 | 122 | 38 |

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
| inspection/module-2/c/02593f1a.webp | Plant Clinic leaf: L4 Tomato B | zebedeugalinha, some rights reserved (CC BY) | https://www.inaturalist.org/photos/476534311 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/0bf69437.webp | Plant Clinic leaf: L5 Banana D (Cavendish) | Ton Rulkens from Mozambique | https://commons.wikimedia.org/wiki/File:Banana_Leaf_Detail_(4534814136).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1d17f7b7.webp | Plant Clinic leaf: L5 Rice B | Вячеслав Юсупов, some rights reserved (CC BY) | https://www.inaturalist.org/photos/334082074 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1e349752.webp | Plant Clinic leaf: L4 Corn B | zebedeugalinha | https://www.inaturalist.org/observations/281732961 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/203dd16a.webp | Plant Clinic leaf: L2 Pepper B | Dacnoh | https://commons.wikimedia.org/wiki/File:Capsicum_annuum_clorosis.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/24810690.webp | Plant Clinic leaf: L2 Tomato A | Clemson University, USDA Cooperative Extension Slide Series | https://commons.wikimedia.org/wiki/File:Ralstonis_wilt_symptom.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/28403620.webp | Plant Clinic leaf: L3 Cucumber B | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Zucchini_Echter-Mehltau_Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/2f7abd35.webp | Plant Clinic leaf: L2 Tomato B | Henry Heatly from Chicago, United States of America | https://commons.wikimedia.org/wiki/File:Mr._Stripey_Heirloom_Tomato_leaf.jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/301fe3f3.webp | Plant Clinic leaf: L5 Mango | Forest &amp; Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_080117-2182_Mangifera_indica.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/30509d88.webp | Plant Clinic leaf: L3 Rice A | William M. Brown Jr., Bugwood.org | https://commons.wikimedia.org/wiki/File:Helminthosporium_oryzae_at_Oryza_sativa_(01).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/32116fea.webp | Plant Clinic leaf: L2 Rice B | iNaturalist user | https://www.inaturalist.org/observations/176560165 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/3d249f9d.webp | Plant Clinic leaf: L4 Pepper A | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4c44e443.webp | Plant Clinic leaf: L1 Bean B | Jan Sheppard | https://www.inaturalist.org/observations/181404426 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/51f4133b.webp | Plant Clinic leaf: L1 Pepper | Gianni Del Bufalo bygdb | https://www.inaturalist.org/observations/15677634 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/564737fa.webp | Plant Clinic leaf: L2 Pepper A | USDAgov | https://commons.wikimedia.org/wiki/File:Pepper_infected_with_the_tomato_chlorotic_spot_virus_(TCSV)_used_by_U_S_Department_of_Agriculture_(USDA)_Agricultural_Research_Service_(ARS)_scientists_from_the_U_S_Horticultural_Research_Laboratory,_in_Fort_(20210225-ARS-LSC-1552).jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/57e951f2.webp | Plant Clinic leaf: L2 Eggplant | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-090801-3514-Solanum_melongena-leaf-Olinda-Maui_(24877575671).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/5bc90e0e.webp | Plant Clinic leaf: L5 Rice C ("blast-resistant") | Donald Groth, Louisiana State University AgCenter, Bugwood.org | https://commons.wikimedia.org/wiki/File:Rice_blast_symptoms.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/6433ad5c.webp | Plant Clinic leaf: L2 Tomato C | Clemson University, USDA Cooperative Extension Slide Series | https://commons.wikimedia.org/wiki/File:Ralstonis_wilt_symptom.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/6dbf9cf6.webp | Plant Clinic leaf: L1 Tomato | Kolforn (Kolforn) I'd appreciate if you could mail me (Kolforn@gmail.com) if you want to use this picture out of the Wik | https://commons.wikimedia.org/wiki/File:2017-12-21_Moneymaker_tomato_plant_(Solanum_lycopersicum),_Albufeira.JPG | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/72591076.webp | Plant Clinic leaf: L3 Cucumber A | Rasbak | https://commons.wikimedia.org/wiki/File:Sphaerotheca_fusca_on_Cucumber_leaves.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/75aa3172.webp | Plant Clinic leaf: L1 Bean A | Vladimir Atachkin | https://www.inaturalist.org/observations/231602402 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/773b4a71.webp | Plant Clinic leaf: L4 Corn A | Senna Bryce Robeson | https://www.inaturalist.org/observations/180535915 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/81f7f738.webp | Plant Clinic leaf: L2 Tomato D | Goldlocki | https://commons.wikimedia.org/wiki/File:Tomate_Blatt_Kalimangel.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/941aba34.webp | Plant Clinic leaf: L4 Tomato A | Scot Nelson from Honolulu, Hawaii, USA | https://commons.wikimedia.org/wiki/File:Tomato_late_blight_leaf_sporulating_lesions_1_(5816170621).jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/995fd2e7.webp | Plant Clinic leaf: L3 Rice B | Joseph McPhail, some rights reserved (CC BY) | https://www.inaturalist.org/photos/234094096 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/9d0845d4.webp | Plant Clinic leaf: L5 Calamansi | vinicius_s_domingues | https://www.inaturalist.org/observations/330055544 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a14ee6fc.webp | Plant Clinic leaf: L4 Rice B | Aditya Rao, some rights reserved (CC BY) | https://www.inaturalist.org/photos/492154473 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a813cffa.webp | Plant Clinic leaf: L1 Peanut B | Ira Gershenhorn | https://www.inaturalist.org/observations/14531248 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/ab2b01a2.webp | Plant Clinic leaf: L5 Rice A ("resistant") | Donald Groth, Louisiana State University AgCenter, Bugwood.org | https://commons.wikimedia.org/wiki/File:Bacterial_blight_of_rice.jpeg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/b2dfe41d.webp | Plant Clinic leaf: L5 Banana B (Cavendish) | Pkraemer | https://commons.wikimedia.org/wiki/File:Leaf_of_a_banana_tree.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/b3ccb56a.webp | Plant Clinic leaf: L3 Pepper | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-070906-8923-Capsicum_annuum-flowers_and_leaves-Kula_Ace_Hardware_and_Nursery-Maui_(24798902751).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/bb34a99d.webp | Plant Clinic leaf: L3 Cucumber C | Mjeltsch | https://commons.wikimedia.org/wiki/File:Cucumber_leave.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/bdad5ba9.webp | Plant Clinic leaf: L5 Banana A (Cavendish) | Plant pests and diseases | https://commons.wikimedia.org/wiki/File:Banana_(Variety-_Koa_e_Kea)-_Fusarium_wilt_(Panama_disease)_-_40318106271.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/c2cc7e7b.webp | Plant Clinic leaf: L1 Peanut A | Crap Fou | https://www.inaturalist.org/observations/230990642 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/cc44fd5b.webp | Plant Clinic leaf: L5 Banana C (Lakatan) | Plant pests and diseases | https://commons.wikimedia.org/wiki/File:Banana-_Black_leaf_streak_(black_Sigatoka).jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/d41e3146.webp | Plant Clinic leaf: L4 Eggplant | Joydeep | https://commons.wikimedia.org/wiki/File:Solanum_melongena_leaf_03_09_2012.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/edffd5f2.webp | Plant Clinic leaf: L3 Mango A | Swarochi Tathagath | https://www.inaturalist.org/observations/137280243 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f638e1e1.webp | Plant Clinic leaf: L3 Mango B | Elayabharathi Saravanan | https://commons.wikimedia.org/wiki/File:Mango_leaf_2.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/fc59a4d4.webp | Plant Clinic leaf: L5 Corn | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-080914-9918-Zea_mays-leaf-Makawao-Maui_(24899276416).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/fd3f819e.webp | Plant Clinic leaf: L4 Rice A | Donald Groth, Louisiana State University AgCenter, Bugwood.org | https://commons.wikimedia.org/wiki/File:Bacterial_blight_of_rice.jpeg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/0703984f.webp | Plant Clinic plant: L2 Tomato C | Retired electrician | https://commons.wikimedia.org/wiki/File:Moscow,_last_tomato_in_October_02.jpg | CC0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/0716ae78.webp | Plant Clinic plant: L5 Rice B | Meng-Chi Hung | https://www.inaturalist.org/observations/409379832 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/07cbe9b7.webp | Plant Clinic plant: L3 Cucumber A | Philafrenzy | https://commons.wikimedia.org/wiki/File:Dar_cucumber_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/0c7a39be.webp | Plant Clinic plant: L1 Tomato | Ljiljana Sundać | https://commons.wikimedia.org/wiki/File:Paradajz_u_saksiji_07.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/0f996acf.webp | Plant Clinic plant: L2 Rice B | 余世文 | https://www.inaturalist.org/observations/275434427 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/12a1a347.webp | Plant Clinic plant: L4 Pepper A | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1786c4ec.webp | Plant Clinic plant: L2 Pepper B | DenesFeri | https://commons.wikimedia.org/wiki/File:Solanales_-_Capsicum_annuum_-_12.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/17b59ec7.webp | Plant Clinic plant: L5 Rice C ("blast-resistant") | Namanegara | https://commons.wikimedia.org/wiki/File:Umur_padi_25_hari.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1ab20bfa.webp | Plant Clinic plant: L1 Pepper | Jeff Kwapil | https://commons.wikimedia.org/wiki/File:Hungarian_wax_pepper_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1bc9bf33.webp | Plant Clinic plant: L5 Banana A (Cavendish) | Banana patrol (Wikimedia Commons user) | https://commons.wikimedia.org/wiki/File:Homegrown_small_banana.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/30dde791.webp | Plant Clinic plant: L2 Tomato A | zebedeugalinha | https://www.inaturalist.org/observations/338947286 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/43e63659.webp | Plant Clinic plant: L2 Eggplant | Tiia Monto | https://commons.wikimedia.org/wiki/File:Solanum_melongena.png | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4a0287d1.webp | Plant Clinic plant: L1 Peanut B | iNaturalist user | https://www.inaturalist.org/observations/295476364 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/4a6e3417.webp | Plant Clinic plant: L3 Rice B | Ong Jyh Seng | https://www.inaturalist.org/observations/193562366 | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/562f1fd9.webp | Plant Clinic plant: L3 Mango A | SYFTV1 | https://commons.wikimedia.org/wiki/File:Mango_sprout.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/59d67435.webp | Plant Clinic plant: L4 Tomato A | Jennifer C. | https://commons.wikimedia.org/wiki/File:Tomato_Plants_(5223648183).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/5dca1c3f.webp | Plant Clinic plant: L2 Pepper A | USDAgov | https://commons.wikimedia.org/wiki/File:Pepper_infected_with_the_tomato_chlorotic_spot_virus_(TCSV)_used_by_U_S_Department_of_Agriculture_(USDA)_Agricultural_Research_Service_(ARS)_scientists_from_the_U_S_Horticultural_Research_Laboratory,_in_Fort_(20210225-ARS-LSC-1552).jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/653b4b1c.webp | Plant Clinic plant: L5 Calamansi | H. Zell | https://commons.wikimedia.org/wiki/File:Citrofortunella_mitis_001.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6769e188.webp | Plant Clinic plant: L2 Tomato B | George Chernilevsky | https://commons.wikimedia.org/wiki/File:Tomato_plant_2026_G2.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/70931fe8.webp | Plant Clinic plant: L2 Tomato D | iNaturalist user | https://www.inaturalist.org/observations/8750506 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/72a2c8bd.webp | Plant Clinic plant: L4 Eggplant | Matt Brown | https://commons.wikimedia.org/wiki/File:Street_aubergines_in_a_Dulux_pot,_17_Grafton_Crescent_2026-08-21.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/73e9e4b4.webp | Plant Clinic plant: L5 Banana D (Cavendish) | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-130507-4409-Musa_acuminata-Cv_Rose_young_plant_starting_to_flower-Hawea_Pl_Olinda-Maui_(25117413551).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/76194ff4.webp | Plant Clinic plant: L4 Corn B | iNaturalist user | https://www.inaturalist.org/observations/244183303 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/78785c88.webp | Plant Clinic plant: L3 Mango B | Thamizhpparithi Maari | https://commons.wikimedia.org/wiki/File:A_depiction_of_Mango_sapling.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/7b4f16d0.webp | Plant Clinic plant: L3 Rice A | Antoine Thivolle | https://www.inaturalist.org/observations/402664769 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/83877475.webp | Plant Clinic plant: L5 Corn | Ay treasure | https://commons.wikimedia.org/wiki/File:Maize_plant_with_fruit.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/89216fc4.webp | Plant Clinic plant: L1 Peanut A | Ibn Dagara | https://commons.wikimedia.org/wiki/File:Groundnuts_farm.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/977dcf5f.webp | Plant Clinic plant: L1 Bean A | Swarochi Tathagath | https://www.inaturalist.org/observations/51769729 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/98d28536.webp | Plant Clinic plant: L4 Rice A | no rights reserved | https://www.inaturalist.org/observations/241861087 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/9cf5634e.webp | Plant Clinic plant: L1 Bean B | Rodrigo Padula | https://commons.wikimedia.org/wiki/File:P%C3%A9s_de_Feij%C3%A3o_Vermelho_-_Phaseolus_Vulgaris_-_S%C3%ADtio_Caramon%C3%A3.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/aebe7897.webp | Plant Clinic plant: L5 Banana C (Lakatan) | Denis kasozi | https://commons.wikimedia.org/wiki/File:Young_banana_plant_1.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/b85ef897.webp | Plant Clinic plant: L3 Cucumber B | Philafrenzy | https://commons.wikimedia.org/wiki/File:Dar_cucumber_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/d535727a.webp | Plant Clinic plant: L4 Corn A | swords | https://www.inaturalist.org/observations/334914399 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/d7146e8b.webp | Plant Clinic plant: L3 Cucumber C | Jaime González | https://www.inaturalist.org/observations/43462093 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/d879599b.webp | Plant Clinic plant: L3 Pepper | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-081031-0373-Capsicum_annuum-bell_pepper_small_plants-Makawao-Maui_(24631172550).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/e2ae5b60.webp | Plant Clinic plant: L4 Rice B | Myrmux | https://commons.wikimedia.org/wiki/File:Nahaufnahme_von_frisch_gepflanzten_Reissetzlingen_im_Nassreisanbau.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/e3ec4bdf.webp | Plant Clinic plant: L5 Banana B (Cavendish) | Thamizhpparithi Maari | https://commons.wikimedia.org/wiki/File:Young_Banana_plant_of_Kallidaikurichi.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ebf1f773.webp | Plant Clinic plant: L5 Rice A ("resistant") | Christoph Moning | https://www.inaturalist.org/observations/391099616 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f1f6631f.webp | Plant Clinic plant: L5 Mango | Tangopaso | https://commons.wikimedia.org/wiki/File:Mango_indica_seedling_D150722.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/f63ac32e.webp | Plant Clinic plant: L4 Tomato B | Lee Haywood from Wollaton, Nottingham, England | https://commons.wikimedia.org/wiki/File:Tomato_plant_(7244008864).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/05ed9eb6.webp | Plant Clinic stem: L4 Rice A | chiuluan | https://www.inaturalist.org/observations/99185905 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/09780c8c.webp | Plant Clinic stem: L1 Pepper | Roman A. Lagazyuk (Роман А. Лагазюк) | https://www.inaturalist.org/observations/205834813 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1a8004eb.webp | Plant Clinic stem: L4 Corn B | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Zuckemais_Keimling_mit_27_cm_Wurzel--Josef_Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1c78e9d5.webp | Plant Clinic stem: L1 Peanut B | Alabama Extension | https://commons.wikimedia.org/wiki/File:Peanut_Plant_Harvest.jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/2049a69c.webp | Plant Clinic stem: L4 Pepper A | Joanbanjo | https://commons.wikimedia.org/wiki/File:Pebrera_(Capsicum_annuum_'Nyora_grossa'),_jard%C3%AD_bot%C3%A0nic_de_Val%C3%A8ncia.JPG | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/27bc1605.webp | Plant Clinic stem: L5 Rice B | Giovanna Roque de Castro | https://www.inaturalist.org/observations/350624160 | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/28e31a62.webp | Plant Clinic stem: L2 Tomato B | Giuliano | https://www.inaturalist.org/observations/15354137 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/2989bd11.webp | Plant Clinic stem: L5 Calamansi | iNaturalist user | https://www.inaturalist.org/observations/28077846 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/2a3002f6.webp | Plant Clinic stem: L4 Tomato B | The Great Walter | https://www.inaturalist.org/observations/397012291 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/2c8e318e.webp | Plant Clinic stem: L5 Banana D (Cavendish) | Roman A. Lagazyuk (Роман А. Лагазюк) | https://www.inaturalist.org/observations/196975383 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/31d9a34d.webp | Plant Clinic stem: L3 Mango A | iNaturalist user | https://www.inaturalist.org/observations/191165009 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/41edbd30.webp | Plant Clinic stem: L3 Rice A | Debdas Gain | https://commons.wikimedia.org/wiki/File:Oryza_sativa_(Asian_rice)-_Plants.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4373c99a.webp | Plant Clinic stem: L3 Pepper | Forest &amp; Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_080103-1270_Capsicum_annuum.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/44fa4779.webp | Plant Clinic stem: L3 Rice B | Debdas Gain | https://commons.wikimedia.org/wiki/File:Oryza_sativa_(Asian_rice)-_Root.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/4f9bee9d.webp | Plant Clinic stem: L3 Mango B | Tangopaso | https://commons.wikimedia.org/wiki/File:Mango_indica_seedling_D150724.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/55720a78.webp | Plant Clinic stem: L2 Rice B | Desmanthus4food | https://commons.wikimedia.org/wiki/File:Rice_rhizome.JPG | CC BY-SA 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/5700a388.webp | Plant Clinic stem: L5 Rice A ("resistant") | WATANABE Hitoshi 渡辺仁 | https://www.inaturalist.org/observations/188102952 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/5e55bbec.webp | Plant Clinic stem: L5 Banana A (Cavendish) | Scot Nelson | https://commons.wikimedia.org/wiki/File:Banana_(variety-_Koa_e%27_Kea)-_Fusarium_wilt_(Panama_disease).jpg | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/63f6ca64.webp | Plant Clinic stem: L1 Bean B | Bjankuloski06 | https://commons.wikimedia.org/wiki/File:%D0%9D%D0%B8%D0%BA%D1%83%D0%BB%D0%B5%D1%86_%D0%BD%D0%B0_%D0%B6%D0%BE%D0%BB%D1%82_%D0%B3%D1%80%D0%B0%D0%B2.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6f182577.webp | Plant Clinic stem: L2 Pepper B | Sue Carnahan | https://www.inaturalist.org/observations/259700242 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/71442cc6.webp | Plant Clinic stem: L4 Eggplant | Jagdish Singh Negi | https://www.inaturalist.org/observations/229415124 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/780ef789.webp | Plant Clinic stem: L4 Rice B | no rights reserved | https://www.inaturalist.org/observations/111305342 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/875f719e.webp | Plant Clinic stem: L5 Corn | Alandmanson | https://commons.wikimedia.org/wiki/File:Aluminium_toxocity_maize_roots_2017_01_05_6274.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/898c569f.webp | Plant Clinic stem: L4 Tomato A | no rights reserved | https://www.inaturalist.org/observations/57905386 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/928e6a4c.webp | Plant Clinic stem: L4 Corn A | Tom Norton | https://www.inaturalist.org/observations/396257291 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/96491150.webp | Plant Clinic stem: L2 Pepper A | Forest &amp; Kim Starr | https://commons.wikimedia.org/wiki/File:Starr_080103-1262_Capsicum_annuum.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/9723664d.webp | Plant Clinic stem: L3 Cucumber B | Viktor Strenada | https://www.inaturalist.org/observations/304212514 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/9916888c.webp | Plant Clinic stem: L1 Peanut A | Deodandem | https://commons.wikimedia.org/wiki/File:Peanut_Nodules_2.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a80a4246.webp | Plant Clinic stem: L3 Cucumber A | Paulo Nogueira | https://www.inaturalist.org/observations/337122919 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a860223c.webp | Plant Clinic stem: L5 Banana C (Lakatan) | Cheongweei Gan | https://www.inaturalist.org/observations/98980299 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ad8160da.webp | Plant Clinic stem: L5 Banana B (Cavendish) | Ph scale 56 | https://commons.wikimedia.org/wiki/File:Banana_sucker.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/b4a77475.webp | Plant Clinic stem: L2 Eggplant | no rights reserved | https://www.inaturalist.org/observations/54941092 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/b82f169e.webp | Plant Clinic stem: L2 Tomato A | Clemson University, USDA Cooperative Extension Slide Series, Bugwood.org | https://commons.wikimedia.org/wiki/File:Ralstonia_solanacearum_symptoms.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/bff8af22.webp | Plant Clinic stem: L5 Mango | Biswarup Ganguly | https://commons.wikimedia.org/wiki/File:Mango_Plant_6509.JPG | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/c57d8509.webp | Plant Clinic stem: L2 Tomato C | The Great Walter | https://www.inaturalist.org/observations/397012291 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/dab69b5c.webp | Plant Clinic stem: L1 Tomato | AgroFidanishtjaHavolli | https://commons.wikimedia.org/wiki/File:AgroFidanishtja_Havolli_tomato_seedling_roots.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/dae27625.webp | Plant Clinic stem: L3 Cucumber C | Swarochi Tathagath | https://www.inaturalist.org/observations/56814199 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/dd3fe63c.webp | Plant Clinic stem: L1 Bean A | B. Domangue | https://commons.wikimedia.org/wiki/File:Navy_Bean_Seed_to_Seedling_Germination.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f6281ef4.webp | Plant Clinic stem: L2 Tomato D | division, CSIRO | https://commons.wikimedia.org/wiki/File:CSIRO_ScienceImage_6949_Roots_of_tomato_plant_affected_with_rootknot_nematodes.jpg | CC BY 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f7433696.webp | Plant Clinic stem: L5 Rice C ("blast-resistant") | Gannu03 | https://www.inaturalist.org/observations/201915776 | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1af6ee23.webp | Plant Clinic thumb: L2 Tomato A | zebedeugalinha | https://www.inaturalist.org/observations/338947286 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1afb2e14.webp | Plant Clinic thumb: L4 Corn B | iNaturalist user | https://www.inaturalist.org/observations/244183303 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/1d8db67b.webp | Plant Clinic thumb: L5 Rice C ("blast-resistant") | Namanegara | https://commons.wikimedia.org/wiki/File:Umur_padi_25_hari.jpg | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/1e1e4bde.webp | Plant Clinic thumb: L4 Tomato A | Jennifer C. | https://commons.wikimedia.org/wiki/File:Tomato_Plants_(5223648183).jpg | CC BY 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/23369d91.webp | Plant Clinic thumb: L4 Corn A | swords | https://www.inaturalist.org/observations/334914399 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/23678127.webp | Plant Clinic thumb: L5 Banana B (Cavendish) | Thamizhpparithi Maari | https://commons.wikimedia.org/wiki/File:Young_Banana_plant_of_Kallidaikurichi.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/29236b0d.webp | Plant Clinic thumb: L1 Bean A | Swarochi Tathagath | https://www.inaturalist.org/observations/51769729 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/298d73d5.webp | Plant Clinic thumb: L1 Pepper | Jeff Kwapil | https://commons.wikimedia.org/wiki/File:Hungarian_wax_pepper_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/37204b4a.webp | Plant Clinic thumb: L4 Pepper A | Schlaghecken Josef | https://commons.wikimedia.org/wiki/File:Paprika_Sonnenbrand-1-Schlaghecken.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/3ae49161.webp | Plant Clinic thumb: L5 Mango | Tangopaso | https://commons.wikimedia.org/wiki/File:Mango_indica_seedling_D150722.jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/3b7db3e1.webp | Plant Clinic thumb: L3 Mango B | Thamizhpparithi Maari | https://commons.wikimedia.org/wiki/File:A_depiction_of_Mango_sapling.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/423921dd.webp | Plant Clinic thumb: L2 Pepper B | DenesFeri | https://commons.wikimedia.org/wiki/File:Solanales_-_Capsicum_annuum_-_12.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/452eefd5.webp | Plant Clinic thumb: L1 Peanut B | iNaturalist user | https://www.inaturalist.org/observations/295476364 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/4c045c14.webp | Plant Clinic thumb: L2 Tomato C | Retired electrician | https://commons.wikimedia.org/wiki/File:Moscow,_last_tomato_in_October_02.jpg | CC0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/574c89bc.webp | Plant Clinic thumb: L3 Rice A | Antoine Thivolle | https://www.inaturalist.org/observations/402664769 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/59bdb391.webp | Plant Clinic thumb: L5 Banana C (Lakatan) | Denis kasozi | https://commons.wikimedia.org/wiki/File:Young_banana_plant_1.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/5f9fecea.webp | Plant Clinic thumb: L5 Calamansi | H. Zell | https://commons.wikimedia.org/wiki/File:Citrofortunella_mitis_001.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6111724f.webp | Plant Clinic thumb: L5 Banana D (Cavendish) | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-130507-4409-Musa_acuminata-Cv_Rose_young_plant_starting_to_flower-Hawea_Pl_Olinda-Maui_(25117413551).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/61431ac9.webp | Plant Clinic thumb: L1 Bean B | Rodrigo Padula | https://commons.wikimedia.org/wiki/File:P%C3%A9s_de_Feij%C3%A3o_Vermelho_-_Phaseolus_Vulgaris_-_S%C3%ADtio_Caramon%C3%A3.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6497248d.webp | Plant Clinic thumb: L4 Tomato B | Lee Haywood from Wollaton, Nottingham, England | https://commons.wikimedia.org/wiki/File:Tomato_plant_(7244008864).jpg | CC BY-SA 2.0 | yes | KEEP CREDIT |
| inspection/module-2/c/67bcc0ed.webp | Plant Clinic thumb: L3 Cucumber A | Philafrenzy | https://commons.wikimedia.org/wiki/File:Dar_cucumber_seedling.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6ad4ee27.webp | Plant Clinic thumb: L2 Tomato D | iNaturalist user | https://www.inaturalist.org/observations/8750506 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/6d847544.webp | Plant Clinic thumb: L3 Rice B | Ong Jyh Seng | https://www.inaturalist.org/observations/193562366 | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/6e34c467.webp | Plant Clinic thumb: L2 Eggplant | Tiia Monto | https://commons.wikimedia.org/wiki/File:Solanum_melongena.png | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/7426f137.webp | Plant Clinic thumb: L5 Rice B | Meng-Chi Hung | https://www.inaturalist.org/observations/409379832 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/7a567e0c.webp | Plant Clinic thumb: L4 Eggplant | Matt Brown | https://commons.wikimedia.org/wiki/File:Street_aubergines_in_a_Dulux_pot,_17_Grafton_Crescent_2026-08-21.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/80fb7d84.webp | Plant Clinic thumb: L3 Cucumber B | Philafrenzy | https://commons.wikimedia.org/wiki/File:Dar_cucumber_plant.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/86562b56.webp | Plant Clinic thumb: L1 Peanut A | Ibn Dagara | https://commons.wikimedia.org/wiki/File:Groundnuts_farm.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/9e1efdf1.webp | Plant Clinic thumb: L2 Pepper A | USDAgov | https://commons.wikimedia.org/wiki/File:Pepper_infected_with_the_tomato_chlorotic_spot_virus_(TCSV)_used_by_U_S_Department_of_Agriculture_(USDA)_Agricultural_Research_Service_(ARS)_scientists_from_the_U_S_Horticultural_Research_Laboratory,_in_Fort_(20210225-ARS-LSC-1552).jpg | Public domain | no | NO CREDIT NEEDED |
| inspection/module-2/c/9f4eab77.webp | Plant Clinic thumb: L2 Tomato B | George Chernilevsky | https://commons.wikimedia.org/wiki/File:Tomato_plant_2026_G2.jpg | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/9ffc8efa.webp | Plant Clinic thumb: L5 Rice A ("resistant") | Christoph Moning | https://www.inaturalist.org/observations/391099616 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a0f9a67b.webp | Plant Clinic thumb: L3 Cucumber C | Jaime González | https://www.inaturalist.org/observations/43462093 | CC BY 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/a6a4a713.webp | Plant Clinic thumb: L4 Rice B | Myrmux | https://commons.wikimedia.org/wiki/File:Nahaufnahme_von_frisch_gepflanzten_Reissetzlingen_im_Nassreisanbau.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/b810b4d5.webp | Plant Clinic thumb: L5 Banana A (Cavendish) | Banana patrol (Wikimedia Commons user) | https://commons.wikimedia.org/wiki/File:Homegrown_small_banana.JPG | CC BY-SA 3.0 | yes | KEEP CREDIT |
| inspection/module-2/c/ca580511.webp | Plant Clinic thumb: L2 Rice B | 余世文 | https://www.inaturalist.org/observations/275434427 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/cd0f4a5d.webp | Plant Clinic thumb: L4 Rice A | no rights reserved | https://www.inaturalist.org/observations/241861087 | CC0 1.0 | no | NO CREDIT NEEDED |
| inspection/module-2/c/d9f18e37.webp | Plant Clinic thumb: L5 Corn | Ay treasure | https://commons.wikimedia.org/wiki/File:Maize_plant_with_fruit.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/dac0112e.webp | Plant Clinic thumb: L3 Pepper | Forest and Kim Starr | https://commons.wikimedia.org/wiki/File:Starr-081031-0373-Capsicum_annuum-bell_pepper_small_plants-Makawao-Maui_(24631172550).jpg | CC BY 3.0 US | yes | KEEP CREDIT |
| inspection/module-2/c/dd49db68.webp | Plant Clinic thumb: L1 Tomato | Ljiljana Sundać | https://commons.wikimedia.org/wiki/File:Paradajz_u_saksiji_07.jpg | CC BY-SA 4.0 | yes | KEEP CREDIT |
| inspection/module-2/c/f379d530.webp | Plant Clinic thumb: L3 Mango A | SYFTV1 | https://commons.wikimedia.org/wiki/File:Mango_sprout.jpg | CC0 1.0 | no | NO CREDIT NEEDED |


## Credit history

Old credit records of photos that are no longer used. Kept as a record; not shown to students.

| File | Used until | Where it was used | Author | Source | License | License link | Original file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| modules/module-1-cover.jpg and module-1-cover-sm.jpg | 2026-12-28 | Module 1 cover | Øyvind Holmstad | https://commons.wikimedia.org/wiki/File:A_farmer_woman_in_the_middle_of_her_rice_fields_in_Bohol_-_Philippines.jpg | CC BY-SA 4.0 | https://creativecommons.org/licenses/by-sa/4.0/ | https://upload.wikimedia.org/wikipedia/commons/8/8f/A_farmer_woman_in_the_middle_of_her_rice_fields_in_Bohol_-_Philippines.jpg |
| modules/module-4-cover.jpg and module-4-cover-sm.jpg | 2026-12-28 | Module 4 cover | Josef Schlaghecken | https://commons.wikimedia.org/wiki/File:Erdmandelgras_(Cyperus_esculentus)_in_M%C3%B6hren,_Josef_Schlaghecken.jpg | CC BY 4.0 | https://creativecommons.org/licenses/by/4.0/ | https://upload.wikimedia.org/wikipedia/commons/1/1f/Erdmandelgras_%28Cyperus_esculentus%29_in_M%C3%B6hren%2C_Josef_Schlaghecken.jpg |
| modules/module-5-cover.jpg and module-5-cover-sm.jpg | 2026-12-28 | Module 5 cover | Hedwig Storch | https://commons.wikimedia.org/wiki/File:Marienk%C3%A4fer_%2B_Blattlaus-3504.jpg | CC BY-SA 3.0 | https://creativecommons.org/licenses/by-sa/3.0/ | https://upload.wikimedia.org/wikipedia/commons/4/44/Marienk%C3%A4fer_%2B_Blattlaus-3504.jpg |
