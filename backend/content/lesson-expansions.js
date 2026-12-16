/**
 * Extra Abstraction content for lessons that were too short ("Expanded lesson
 * content"). Each entry adds new subsections to the lesson's Abstraction;
 * nothing that is already there is changed or removed. `before` names an
 * existing heading to insert in front of; without it the new text goes at the
 * end of the Abstraction (before References, if the lesson has them).
 * `sources` are added to the lesson's References. Every fact group is listed
 * with its source in docs/lesson-content-review.md; `confirm` lists what an
 * instructor should still check.
 *
 * Lessons left as they are (already thorough, 700 words or more): see
 * THOROUGH below.
 */

export const THOROUGH = {
  '3-2': 777, '4-1': 1948, '4-2': 1709, '4-3': 788, '4-4': 736, '4-5': 914, '4-6': 812, '4-7': 2257, '5-1': 3277, '5-2': 2821, '5-4': 2290,
};

const S = {
  faoFoodSecurity: { url: 'https://www.fao.org/fileadmin/templates/ERP/uni/F4D.pdf', label: 'FAO. An Introduction to the Basic Concepts of Food Security.' },
  unPopulation: { url: 'https://www.un.org/en/node/182907', label: 'United Nations (2022). World Population Prospects 2022: summary of results.' },
  faoPests40: { url: 'https://www.fao.org/plant-production-protection/about/en', label: 'FAO. Plant Production and Protection: about.' },
  faoIpm: { url: 'https://www.fao.org/agriculture/crops/thematic-sitemap/theme/pests/ipm/en/', label: 'FAO. Integrated Pest Management.' },
  usuEil: { url: 'https://extension.usu.edu/planthealth/research/eil-concept', label: 'Utah State University Extension. Pest Management Decision-Making: The Economic-Injury Level Concept.' },
  cornellIpm: { url: 'https://nrcca.cals.cornell.edu/pest/CA1/CA0102.php', label: 'Cornell University. Competency Area 1: Integrated Pest Management.' },
  ucNatural: { url: 'https://ipm.ucanr.edu/natural-enemies/', label: 'University of California IPM. Natural enemies.' },
  apsBrownRot: { url: 'https://apsnet.org/edcenter/BrownRot/Pages/Background.aspx', label: 'American Phytopathological Society Education Center. Brown rot of stone fruit: Koch\'s postulates.' },
  ohioCycle: { url: 'https://ohioline.osu.edu/factsheet/plpath-gen-1', label: 'Ohio State University Extension. Plant disease fact sheet (disease cycle).' },
  apsAudpc: { url: 'https://apsnet.org/edcenter/disimpactmngmnt/topc/EcologyAndEpidemiologyInR/DiseaseProgress/Pages/Questions.aspx', label: 'American Phytopathological Society Education Center. Disease progress (AUDPC).' },
  tr4: { url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7168611', label: 'Review on Fusarium wilt tropical race 4 of banana (PMC7168611).' },
  pcaarrdTr4: { url: 'https://www.pcaarrd.dost.gov.ph/index.php/quick-information-dispatch-qid-articles/aciar-pcaarrd-project-provides-options-for-management-of-banana-fusarium-wilt', label: 'DOST-PCAARRD. ACIAR-PCAARRD project provides options for management of banana Fusarium wilt.' },
  eppoCccvd: { url: 'https://gd.eppo.int/taxon/CCCVD0/datasheet', label: 'EPPO Global Database. Coconut cadang-cadang viroid datasheet.' },
  tungro: { url: 'https://www.jircas.go.jp/sites/default/files/publication/tars/tars19-_173-182.pdf', label: 'Hibino and Cabunagan. Rice tungro: viruses and vector (JIRCAS).' },
  blastUf: { url: 'https://ipm.ucanr.edu/agriculture/rice/rice-blast/', label: 'University of California IPM. Rice blast.' },
  blackPod: { url: 'https://www.ctahr.hawaii.edu/oc/freepubs/pdf/PD-108.pdf', label: 'University of Hawaii CTAHR. Phytophthora pod rot of cacao (PD-108).' },
  mites: { url: 'https://pressbooks.nebraska.edu/ciap/chapter/acari-order-mites/', label: 'University of Nebraska. Acari (mites).' },
  cpb: { url: 'https://www.frontiersin.org/articles/10.3389/fagro.2023.1165299', label: 'Amalin et al. (2023). Cacao pod borer sex pheromone trial in Davao City. Frontiers in Agronomy.' },
  crb: { url: 'https://ati2.da.gov.ph/ati-2/content/sites/default/files/2023-07/IPM%20on%20Rhinoceros%20Beetle.pdf', label: 'Philippine Coconut Authority Davao Research Center and DA-ATI. IPM on Rhinoceros Beetle.' },
  trichogramma: { url: 'https://agris.fao.org/search/en/records/6471e6c22a40512c710e90ef', label: 'Natural enemies of the Asian corn borer in the Philippines (AGRIS record).' },
  earwig: { url: 'https://agris.fao.org/search/en/records/64724b01e17b74d2224fa317', label: 'UPLB field trials of earwigs against Asian corn borer (AGRIS record).' },
  riceEnemies: { url: 'https://ricetoday.irri.org/managing-pests-with-nature/', label: 'IRRI Rice Today. Managing pests with nature.' },
  philriceEnemies: { url: 'https://www.philrice.gov.ph/wp-content/uploads/2023/02/Natural-enemies-in-Philippine-rice-fields-flash-cards.pdf', label: 'PhilRice. Natural enemies in Philippine rice fields (flash cards).' },
  rats: { url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9545889', label: 'Optimizing the capture of neophobic rice field rats in lowland Asian rice ecosystems (PMC9545889).' },
  ebrm: { url: 'https://ricetoday.irri.org/wp-content/uploads/2011/01/RT-Vol-10-No-1-Rat-busters.pdf', label: 'IRRI Rice Today (2011). Rat busters.' },
};

const entry = (module, lesson, title, sections, sources, confirm = '') => ({ module, lesson, title, sections, sources, confirm });

export default [
  // ── Module 1 ──
  entry(1, 1, 'World Population and Food Supply', [
    { title: 'Key terms', html: `<h2>Key terms</h2>
<ul>
  <li><strong>Food security</strong>: a state where all people, at all times, can get enough safe and nutritious food for an active and healthy life.</li>
  <li><strong>Availability</strong>: enough food is produced or brought in.</li>
  <li><strong>Access</strong>: people can buy, grow or receive the food.</li>
  <li><strong>Utilization</strong>: the body can use the food well, which needs clean water, safe food and good health.</li>
  <li><strong>Stability</strong>: the other three hold over time, even during typhoons, drought, price jumps or pest outbreaks.</li>
</ul>` },
    { title: 'Where the numbers are going', html: `<h2>Where the numbers are going</h2>
<p>The United Nations passed the mark of <strong>8 billion people</strong> on 15 November 2022. Its middle estimate is about <strong>8.5 billion by 2030</strong> and <strong>9.7 billion by 2050</strong>, with a peak of about 10.4 billion in the 2080s. These are estimates, not certain numbers: the UN gives a likely range of about 9.4 to 10.0 billion for 2050.</p>
<p>Growth is slower than before, but every added person still needs food every day. Most of the growth is in developing countries, where many families farm small areas.</p>` },
    { title: 'All four dimensions must hold', html: `<h2>All four dimensions must hold at the same time</h2>
<p>FAO stresses that food security needs <strong>all four dimensions at once</strong>. A country can produce enough rice (availability) and still have hungry families who cannot afford it (access). A family can buy enough food and still be poorly fed if the water is unsafe (utilization). A good harvest this year does not help if the next typhoon or pest outbreak wipes out the next crop (stability).</p>
<p>Crop protection works mostly on <strong>availability</strong> and <strong>stability</strong>: fewer losses in the field and in storage mean more food, and steadier harvests from season to season.</p>` },
    { title: 'Example from Davao Oriental', html: `<h2>A local picture: Davao Oriental</h2>
<p>Farms in Davao Oriental grow rice, corn, banana, coconut and cacao. Think of a coconut and cacao farm after a strong typhoon: trees fall, the harvest stops for months, and fallen logs can become breeding sites for coconut pests. Income drops, so the family can buy less food. This shows how one event can hit <strong>availability</strong>, <strong>access</strong> and <strong>stability</strong> together.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Thinking food security means only "enough food in the country". Access, use and stability matter too.</li>
  <li>Treating population numbers as exact. They are projections that change with each new UN report.</li>
  <li>Forgetting losses after harvest. Food lost in storage never reaches people, even if the harvest was good.</li>
</ul>` },
  ], [S.unPopulation, S.faoFoodSecurity]),

  entry(1, 2, 'Role of Crop Protection', [
    { title: 'How big are the losses', html: `<h2>How big are the losses?</h2>
<p>FAO estimates that <strong>up to 40 percent</strong> of crops are lost every year to plant pests and diseases. Another FAO page gives a range of <strong>20 to 40 percent</strong> of yield. Plant diseases alone cost the world economy more than USD 220 billion a year, and invasive insects at least USD 70 billion. These are world totals, so losses on one farm can be much lower or much higher.</p>` },
    { title: 'Crop protection is more than spraying', html: `<h2>Crop protection is more than spraying</h2>
<p>Many people think crop protection means pesticides. In fact it is a set of tools used together:</p>
<ul>
  <li><strong>Prevention</strong>: clean seed, resistant varieties, the right planting time and good field sanitation.</li>
  <li><strong>Monitoring</strong>: checking the field often so problems are found early.</li>
  <li><strong>Decision</strong>: acting only when the pest is likely to cause a loss bigger than the cost of control.</li>
  <li><strong>Control</strong>: cultural, physical, biological and, when needed, chemical methods.</li>
</ul>
<p>FAO calls this approach <strong>Integrated Pest Management (IPM)</strong>: the careful look at all available control methods, then using the right mix to keep pests down while keeping pesticide use and risks to people and nature low.</p>` },
    { title: 'Example', html: `<h2>Example: protecting a cacao harvest</h2>
<p>In Mindanao, the <strong>cacao pod borer</strong> is one of the main insect pests of cacao. A trial in a Davao City cacao farm used <strong>plastic pod sleeving</strong> and <strong>farm sanitation</strong> instead of pesticides, and tested pheromone traps to monitor the moths. This is crop protection as a system: blocking the pest, keeping the farm clean and watching the pest numbers.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Spraying on a fixed calendar without checking the field first.</li>
  <li>Forgetting that protection continues after harvest, in drying and storage.</li>
  <li>Thinking one method is enough. Pests adapt when only one tool is used again and again.</li>
</ul>` },
  ], [S.faoPests40, S.faoIpm, S.cpb]),

  entry(1, 3, 'Definition of Pests', [
    { title: 'Injury and damage', html: `<h2>Injury and damage are not the same</h2>
<p><strong>Injury</strong> is what the pest does to the plant: a chewed leaf, a sucked stem or a bored fruit. <strong>Damage</strong> is the loss people care about: less yield, lower quality or lower price. A few holes in a leaf are injury, but they may cause no damage at all. Crop protection is about preventing damage, not every bit of injury.</p>` },
    { title: 'Examples in local crops', html: `<h2>Examples in local crops</h2>
<table>
  <thead><tr><th>Group</th><th>Example</th><th>Crop</th></tr></thead>
  <tbody>
    <tr><td>Insect</td><td>Cacao pod borer</td><td>Cacao</td></tr>
    <tr><td>Insect</td><td>Coconut rhinoceros beetle</td><td>Coconut</td></tr>
    <tr><td>Pathogen</td><td>Fusarium wilt (fungus)</td><td>Banana</td></tr>
    <tr><td>Pathogen</td><td>Rice blast (fungus)</td><td>Rice</td></tr>
    <tr><td>Vertebrate</td><td>Rice field rat</td><td>Rice</td></tr>
  </tbody>
</table>` },
    { title: 'Same species, different status', html: `<h2>The same species can be a pest or not</h2>
<p>Because pest status depends on time, place and number, the same organism can be harmless in one field and a pest in another. A few rats near a rice field cause little loss, but a large rat population can cause heavy loss. This is why farmers count pests before they act.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Calling every insect a pest. Most insects in a field are harmless or helpful, such as spiders and ladybird beetles that eat pests.</li>
  <li>Treating injury as damage. A little leaf feeding often does not reduce the harvest.</li>
  <li>Forgetting weeds and pathogens. They are pests too, even if we do not see them move.</li>
</ul>` },
  ], [S.cpb, S.crb, S.tr4, S.blastUf, S.rats, S.ucNatural]),

  entry(1, 4, 'Economic Importance of Pests', [
    { title: 'How the EIL is worked out', html: `<h2>How the economic injury level is worked out</h2>
<p>Pedigo and his co-workers wrote the <strong>economic injury level (EIL)</strong> as a simple formula:</p>
<p><strong>EIL = C ÷ (V × I × D × K)</strong></p>
<ul>
  <li><strong>C</strong>: cost of the control per area (for example, pesos per hectare).</li>
  <li><strong>V</strong>: value or price of the crop per unit.</li>
  <li><strong>I</strong>: injury caused by one pest.</li>
  <li><strong>D</strong>: damage (yield lost) per unit of injury.</li>
  <li><strong>K</strong>: how much of the injury the control really prevents (for example, 0.8 if it stops 80 percent).</li>
</ul>
<p>Read it this way: when control is <strong>cheap</strong> or the crop is <strong>valuable</strong>, the EIL is <strong>low</strong>, so fewer pests already justify control. When control is costly or the crop price is low, more pests can be tolerated.</p>` },
    { title: 'The economic threshold', html: `<h2>The economic threshold comes first</h2>
<p>The <strong>economic threshold (ET)</strong> is the pest number at which we should start control, so the population does not reach the EIL. It is set below the EIL because control takes time to work. When pest growth is hard to predict, it is often set at about <strong>75 percent of the EIL</strong>.</p>` },
    { title: 'Practical points', html: `<h2>Practical points</h2>
<ul>
  <li>Thresholds change with prices. If the price of the crop goes up, the EIL goes down.</li>
  <li>Use thresholds from local research or the Department of Agriculture when they exist; thresholds from other countries may not fit our crops and prices.</li>
  <li>Count pests the same way the threshold was made (per plant, per hill or per trap), or the comparison is wrong.</li>
</ul>` },
  ], [S.usuEil, S.cornellIpm], 'Local economic thresholds for Davao Oriental crops were not added; the instructor may add DA or PhilRice values.'),

  entry(1, 5, 'Various Disciplines Involved in Crop Protection', [
    { title: 'Supporting fields', html: `<h2>Supporting fields</h2>
<ul>
  <li><strong>Agronomy and soil science</strong>: healthy, well fed crops resist and recover from pests better; the wrong fertilizer can also favor some pests.</li>
  <li><strong>Plant breeding</strong>: develops resistant varieties, one of the cheapest tools for farmers.</li>
  <li><strong>Agricultural economics</strong>: tells whether control pays, using the economic injury level.</li>
  <li><strong>Meteorology</strong>: weather drives many outbreaks, so forecasts help plan monitoring.</li>
  <li><strong>Extension and communication</strong>: brings research to farmers and their questions back to researchers.</li>
  <li><strong>Regulation and quarantine</strong>: laws keep new pests out and control how pesticides are sold and used.</li>
</ul>` },
    { title: 'How they work together', html: `<h2>How they work together: one example</h2>
<p>Take <strong>Fusarium wilt tropical race 4</strong> of Cavendish banana in Mindanao. Plant pathologists identify the fungus; soil scientists and agronomists look at soil and farm practices; breeders test tolerant varieties; regulators limit the movement of planting material and soil between islands; and extension workers teach farm hygiene. Fungicides cannot control this disease, so no single discipline can solve it alone.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Calling in only one specialist. A yellow plant may have an insect, disease, nutrient or water problem.</li>
  <li>Ignoring economics. A control that works but costs more than it saves is not a good choice.</li>
</ul>` },
  ], [S.faoIpm, S.tr4, S.pcaarrdTr4, S.usuEil]),

  // ── Module 2 ──
  entry(2, 1, 'Plant Pathology', [
    { title: 'Koch\'s postulates', html: `<h2>How we prove what causes a disease: Koch's postulates</h2>
<p>Plant pathologists use <strong>Koch's postulates</strong> to prove that a certain organism causes a disease:</p>
<ol>
  <li>The organism is found with the disease in all sick plants.</li>
  <li>It is isolated and grown in <strong>pure culture</strong>.</li>
  <li>When put on healthy plants, it causes the <strong>same symptoms</strong>.</li>
  <li>The same organism is <strong>isolated again</strong> from the newly sick plants.</li>
</ol>
<p>Some pathogens, called <strong>obligate parasites</strong>, cannot be grown in culture, so the steps must be adapted for them.</p>` },
    { title: 'Diseases that matter here', html: `<h2>Plant diseases that matter in the Philippines</h2>
<ul>
  <li><strong>Fusarium wilt of banana</strong>: in Mindanao it is caused mostly by <em>Fusarium</em> tropical race 4 (TR4), which attacks Cavendish banana for export. It was first found in Mindanao in the early to mid 2000s. Fungicides cannot control it.</li>
  <li><strong>Coconut cadang-cadang</strong>: caused by a <strong>viroid</strong>, a tiny piece of RNA. It was first known in the Bicol region. About 30 million palms have been lost to it in the Philippines.</li>
  <li><strong>Rice blast</strong>: a fungal disease with diamond shaped leaf spots that also attacks the neck of the panicle.</li>
</ul>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Guessing the cause from one symptom. Yellowing can come from a pathogen, a nutrient shortage or waterlogging.</li>
  <li>Naming a fungus found on a dead plant as the cause. Many fungi only feed on tissue that is already dead.</li>
</ul>` },
  ], [S.apsBrownRot, S.tr4, S.pcaarrdTr4, S.eppoCccvd, S.blastUf]),

  entry(2, 2, 'Concepts of Plant Diseases', [
    { title: 'Kinds of symptoms', html: `<h2>Kinds of symptoms</h2>
<ul>
  <li><strong>Necrosis</strong>: dead tissue, such as leaf spots, blights and rots.</li>
  <li><strong>Chlorosis</strong>: yellowing, as with tungro in rice.</li>
  <li><strong>Wilting</strong>: the plant droops because water cannot move up, as with Fusarium wilt of banana.</li>
  <li><strong>Stunting</strong>: the plant stays small.</li>
  <li><strong>Overgrowth</strong>: galls or swellings, for example root galls made by root knot nematodes.</li>
</ul>` },
    { title: 'Using the triangle in the field', html: `<h2>Using the disease triangle in the field</h2>
<p>The triangle helps you choose what to change:</p>
<ul>
  <li><strong>Host</strong>: plant a resistant variety.</li>
  <li><strong>Pathogen</strong>: use clean seed and planting material, and remove infected plants.</li>
  <li><strong>Environment</strong>: improve drainage, use the right spacing for airflow, and avoid working in wet fields.</li>
</ul>
<p>Example: <strong>black pod of cacao</strong> is caused by <em>Phytophthora palmivora</em>, which spreads in wet weather. Pruning to open the canopy and removing infected pods change the environment and reduce the pathogen.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Expecting disease whenever a pathogen is present. Without a susceptible host and the right weather, there may be no disease.</li>
  <li>Mixing up symptoms and signs. A sign is the pathogen itself, such as fungal growth.</li>
</ul>` },
  ], [S.blackPod, S.ohioCycle]),

  entry(2, 3, 'Causes of Plant Diseases', [
    { title: 'Examples of living causes', html: `<h2>Examples of living causes in Philippine crops</h2>
<table>
  <thead><tr><th>Cause</th><th>Disease</th><th>Crop</th></tr></thead>
  <tbody>
    <tr><td>Fungus</td><td>Rice blast</td><td>Rice</td></tr>
    <tr><td>Fungus</td><td>Fusarium wilt</td><td>Banana</td></tr>
    <tr><td>Oomycete (water mold)</td><td>Black pod, <em>Phytophthora palmivora</em></td><td>Cacao</td></tr>
    <tr><td>Viruses (two together)</td><td>Tungro</td><td>Rice</td></tr>
    <tr><td>Viroid</td><td>Cadang-cadang</td><td>Coconut</td></tr>
  </tbody>
</table>` },
    { title: 'Viruses need help to spread', html: `<h2>Viruses often need a vector</h2>
<p>Many plant viruses cannot enter a plant by themselves. <strong>Rice tungro</strong> is caused by two viruses together, the rice tungro bacilliform virus and the rice tungro spherical virus. They are spread by leafhoppers, and the <strong>green leafhopper</strong> (<em>Nephotettix virescens</em>) is the most efficient one. This is why tungro control includes resistant varieties, synchronous planting with neighbors and plowing infected stubble right after harvest.</p>` },
    { title: 'Oomycetes are not true fungi', html: `<h2>Water molds look like fungi but are not</h2>
<p><em>Phytophthora</em> is an <strong>oomycete</strong>. It grows threads like a fungus, but it belongs to a different group. It loves water: its spores swim in films of water, so black pod of cacao is worst in rainy periods.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Spraying a fungicide on a virus disease. Fungicides do not kill viruses; control the vector and use resistant varieties instead.</li>
  <li>Blaming a pathogen for a non-living problem, such as herbicide drift or flooding, which does not spread from plant to plant.</li>
</ul>` },
  ], [S.blastUf, S.tr4, S.blackPod, S.tungro, S.eppoCccvd]),

  entry(2, 4, 'Disease Cycle', [
    { title: 'The stages one by one', html: `<h2>The stages one by one</h2>
<ol>
  <li><strong>Inoculation</strong>: the pathogen (the <strong>inoculum</strong>) lands on a place where it can infect.</li>
  <li><strong>Penetration</strong>: it enters directly through the surface, through natural openings such as stomata, or through wounds.</li>
  <li><strong>Infection</strong>: it sets up a feeding relationship with the plant.</li>
  <li><strong>Incubation</strong>: the time from infection until symptoms appear.</li>
  <li><strong>Colonization and reproduction</strong>: it grows in the plant and makes new spores or cells.</li>
  <li><strong>Dissemination</strong>: wind, rain splash, water, insects, tools and people carry it to new plants.</li>
  <li><strong>Survival</strong>: it lives through the period without a crop, in residue, soil, seed or weeds.</li>
</ol>` },
    { title: 'Breaking the chain', html: `<h2>Breaking the chain</h2>
<p>Because the cycle is a chain, breaking any link lowers the disease:</p>
<ul>
  <li>Stop <strong>survival</strong>: remove infected residue, rotate crops, use clean seed.</li>
  <li>Stop <strong>dissemination</strong>: clean tools and boots, do not move soil or plants from sick farms.</li>
  <li>Stop <strong>penetration</strong>: avoid wounding plants, use resistant varieties.</li>
</ul>
<p>Example: removing and burying infected cacao pods cuts the inoculum of black pod for the next rains.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Acting only when symptoms are many. For polycyclic diseases, early action matters most.</li>
  <li>Forgetting where the pathogen survives between seasons.</li>
</ul>` },
  ], [S.ohioCycle, S.blackPod]),

  entry(2, 5, 'Disease Epidemiology', [
    { title: 'Monocyclic and polycyclic epidemics', html: `<h2>How fast an epidemic grows</h2>
<p>In <strong>monocyclic</strong> diseases, the amount of inoculum does not increase much during the season, so disease grows slowly and the starting inoculum matters most. In <strong>polycyclic</strong> diseases, the pathogen goes through many cycles in one season, so disease can grow very fast and the number of cycles matters more than the starting inoculum.</p>
<p>So for a monocyclic disease, the best step is to lower the starting inoculum (sanitation, clean seed). For a polycyclic disease, slowing each cycle (resistant varieties, well timed protection) is key.</p>` },
    { title: 'Measuring an epidemic over time', html: `<h2>Measuring an epidemic over time: AUDPC</h2>
<p>Researchers rate disease several times in a season and plot it as a <strong>disease progress curve</strong>. The <strong>area under the disease progress curve (AUDPC)</strong> sums these ratings into one number. A <strong>lower AUDPC</strong> means slower disease and more resistance; a higher AUDPC means faster disease. AUDPC values should only be compared between trials that were rated over the same time.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Rating disease only once. One rating cannot show how fast it is growing.</li>
  <li>Mixing incidence (how many plants are sick) with severity (how much of each plant is affected).</li>
</ul>` },
  ], [S.apsAudpc, S.ohioCycle], 'The monocyclic and polycyclic growth paragraph is written from a course source and general plant pathology; please confirm wording.'),

  entry(2, 6, 'Variability of Plant Pathogens', [
    { title: 'How pathogens change', html: `<h2>How pathogens change</h2>
<ul>
  <li><strong>Mutation</strong>: small random changes in the genes. With millions of spores, some new forms appear often.</li>
  <li><strong>Sexual reproduction</strong>: mixes genes from two parents into new combinations.</li>
  <li><strong>Other gene exchange</strong>: some fungi join threads and share nuclei, and some bacteria pass small pieces of DNA to each other.</li>
</ul>
<p>Selection then does the rest: when a new form can attack a resistant variety, it multiplies on that variety and soon becomes common.</p>` },
    { title: 'A Philippine example', html: `<h2>A Philippine example: races of Fusarium wilt</h2>
<p>Fusarium wilt of banana shows why races matter. In Luzon and the Visayas, much of the wilt is caused by <strong>race 1</strong>, while in Mindanao the Cavendish banana is attacked by <strong>tropical race 4</strong>. Cavendish resists race 1 but not TR4, so a new race changed the whole banana industry.</p>` },
    { title: 'Practical points', html: `<h2>Practical points</h2>
<ul>
  <li>Do not plant one resistant variety over a very large area for many years; rotate or mix varieties.</li>
  <li>Combine resistance with sanitation and good crop management, so the pathogen has fewer chances to adapt.</li>
  <li>Use fungicides with different modes of action in turn, following the label.</li>
</ul>` },
  ], [S.tr4, S.pcaarrdTr4], 'The general mechanisms of variation (mutation, recombination, gene exchange) are standard textbook content but were not checked against a web source; please confirm.'),
  // ── Module 3 ──
  entry(3, 1, 'Arthropod Pests', [
    { title: 'Insect or mite: a quick check', html: `<h2>Insect or mite: a quick check</h2>
<table>
  <thead><tr><th>Feature</th><th>Insect</th><th>Mite</th></tr></thead>
  <tbody>
    <tr><td>Body regions</td><td>3 (head, thorax, abdomen)</td><td>Looks like 1 (parts joined together)</td></tr>
    <tr><td>Legs (adult)</td><td>3 pairs</td><td>Usually 4 pairs (young larvae have 3 pairs)</td></tr>
    <tr><td>Antennae</td><td>1 pair</td><td>None</td></tr>
    <tr><td>Wings</td><td>Often 1 or 2 pairs</td><td>Never</td></tr>
  </tbody>
</table>
<p>Mites are <strong>arachnids</strong>, like spiders and ticks, not insects. Some tiny mites (the eriophyid mites) have only 2 pairs of legs.</p>` },
    { title: 'Growing by molting', html: `<h2>Growing by molting</h2>
<p>The hard <strong>exoskeleton</strong> cannot stretch, so arthropods grow by <strong>molting</strong>: they make a new, soft skin underneath, split the old one and climb out. Right after molting they are soft and easy to hurt. Each stage between molts is called an <strong>instar</strong>. Young larvae are often easier to control than older ones, so the stage of the pest matters when choosing the time to act.</p>` },
    { title: 'Arthropod pests in local crops', html: `<h2>Arthropod pests in local crops</h2>
<ul>
  <li><strong>Coconut rhinoceros beetle</strong> (<em>Oryctes rhinoceros</em>): adults bore into the crown of coconut palms; they breed in decaying logs and other rotting material.</li>
  <li><strong>Cacao pod borer</strong> (<em>Conopomorpha cramerella</em>): the larvae tunnel into cacao pods and feed inside, and losses can be large without management.</li>
  <li><strong>Asian corn borer</strong> (<em>Ostrinia furnacalis</em>): larvae bore into corn stalks and ears.</li>
</ul>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Calling a mite an insect and choosing a product that does not work on mites.</li>
  <li>Counting legs on a young mite larva and getting 3 pairs; check adults.</li>
</ul>` },
  ], [S.mites, S.crb, S.cpb, S.earwig]),

  entry(3, 3, 'Recognizing Insect Orders', [
    { title: 'Orders of local crop pests', html: `<h2>Orders of some local crop pests</h2>
<table>
  <thead><tr><th>Order</th><th>Pest</th><th>Crop</th><th>Clue</th></tr></thead>
  <tbody>
    <tr><td>Coleoptera (beetles)</td><td>Coconut rhinoceros beetle</td><td>Coconut</td><td>Hard front wings; chewing mouthparts</td></tr>
    <tr><td>Lepidoptera (moths)</td><td>Cacao pod borer</td><td>Cacao</td><td>Scaly wings; larvae are caterpillars</td></tr>
    <tr><td>Lepidoptera (moths)</td><td>Asian corn borer</td><td>Corn</td><td>Caterpillar inside the stalk</td></tr>
    <tr><td>Hemiptera (true bugs and hoppers)</td><td>Green leafhopper</td><td>Rice</td><td>Sucking beak; carries tungro viruses</td></tr>
  </tbody>
</table>` },
    { title: 'Why the order matters', html: `<h2>Why knowing the order matters</h2>
<ul>
  <li><strong>Mouthparts</strong> tell how the pest feeds. Chewing insects make holes and tunnels; sucking insects cause yellowing, curling and can spread viruses.</li>
  <li><strong>Life cycle</strong> tells which stage does the harm. In moths and beetles it is often the larva; in hoppers both nymphs and adults feed.</li>
  <li><strong>Control</strong> differs. A sleeve around a cacao pod keeps out the egg laying moth; a resistant rice variety and synchronous planting help against leafhoppers.</li>
</ul>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Naming the order from color alone. Use wings, mouthparts and legs.</li>
  <li>Forgetting that the damaging stage may look very different from the adult, such as a caterpillar and its moth.</li>
</ul>` },
  ], [S.crb, S.cpb, S.earwig, S.tungro]),

  entry(3, 4, 'Representative Insect Pests and Principles of Insect Pest Management', [
    { title: 'Common mistakes', html: `<h2>Common mistakes in managing insect pests</h2>
<ul>
  <li>Spraying broad spectrum insecticides early in the season without need. In rice, early sprays are very toxic to spiders and other natural enemies that keep pests down.</li>
  <li>Acting without counting. Check the field and compare with the threshold first.</li>
  <li>Using the same insecticide group again and again, which helps the pest become resistant.</li>
</ul>` },
    { title: 'A non chemical success', html: `<h2>A non chemical success from the Philippines</h2>
<p>Field trials at UPLB released <strong>predatory earwigs</strong> in corn from the early whorl stage to control the Asian corn borer, as a biological control instead of relying only on insecticides.</p>` },
  ], [S.riceEnemies, S.earwig]),

  entry(3, 5, 'Vertebrate Pests', [
    { title: 'Ecologically based rodent management', html: `<h2>Ecologically based rodent management</h2>
<p>Rats move between fields, so one farmer alone cannot control them. <strong>Ecologically based rodent management (EBRM)</strong> uses what we know about rat biology and asks the whole community to act together:</p>
<ul>
  <li><strong>Synchronous planting</strong>: neighbors plant at the same time, so rats do not have food for long periods.</li>
  <li><strong>Habitat management</strong>: keep bunds narrow and clean, and remove weedy areas where rats nest.</li>
  <li><strong>Coordinated campaigns</strong>: the village traps or hunts rats at the same time.</li>
  <li><strong>Trap barrier systems</strong>: a plastic fence with multiple capture traps along it.</li>
</ul>` },
    { title: 'The main rice field rat', html: `<h2>The main rice field rat</h2>
<p>In Philippine lowland rice, the main rodent pest is <strong><em>Rattus tanezumi</em></strong>, the Asian house rat that also lives in rice fields. Field studies in the Philippines and Indonesia found that <strong>multiple capture traps</strong> along a <strong>linear trap barrier</strong> caught more rats than single capture traps, because rice field rats are wary of new objects.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Acting alone or too late. Control works best when the community starts early and acts together.</li>
  <li>Relying only on poison bait. It can harm other animals and people, and rats learn to avoid it.</li>
</ul>` },
  ], [S.rats, S.ebrm], 'Rodent bait products and their rules were not added; the instructor may add DA or FPA guidance.'),

  entry(3, 6, 'Natural Enemies of Insects and Vertebrate Pests', [
    { title: 'Three kinds of natural enemies', html: `<h2>Three kinds of natural enemies</h2>
<ul>
  <li><strong>Predators</strong> attack, kill and eat many prey during their life. Examples: spiders, ladybird beetles, earwigs.</li>
  <li><strong>Parasitoids</strong> are usually small wasps or flies. Their young develop on or inside one host and kill it; the adults live freely.</li>
  <li><strong>Pathogens</strong> are bacteria, fungi, viruses, nematodes or protozoa that infect and kill pests. Some are sold as microbial pesticides.</li>
</ul>
<p>Most parasitoids and pathogens, and many predators, attack only a few closely related pests.</p>` },
    { title: 'Ways to use them', html: `<h2>Three ways to use natural enemies</h2>
<ul>
  <li><strong>Conservation</strong>: protect the ones already in the field. It is usually the cheapest and most effective way. Avoid needless sprays and keep flowering plants on bunds.</li>
  <li><strong>Augmentation</strong>: release more, either a few whose young do the work (inoculation) or many at once (inundation).</li>
  <li><strong>Classical biological control</strong>: bring in a natural enemy from the pest's home area to control a pest that came from elsewhere.</li>
</ul>` },
    { title: 'Rice fields are full of helpers', html: `<h2>Rice fields are full of helpers</h2>
<p>IRRI reports that tropical rice fields hold at least 200 species of parasitoids and 150 species of predators. Spiders hang in webs and catch planthoppers and leafhoppers, and fungi infect brown planthoppers. After harvest, natural enemies hide in the plants around the field, so keeping bunds and nearby habitats helps them return. Early season insecticide sprays are very toxic to them.</p>` },
    { title: 'A Philippine example', html: `<h2>A Philippine example: earwigs against corn borer</h2>
<p>In UPLB trials, <strong>predatory earwigs</strong> were released in corn from the early whorl stage to control the Asian corn borer. <strong>Trichogramma</strong> wasps, which parasitize the eggs, are also among its promising natural enemies.</p>` },
    { title: 'Common mistakes', html: `<h2>Common mistakes</h2>
<ul>
  <li>Killing spiders and other helpers with early sprays, then facing a bigger pest outbreak later.</li>
  <li>Buying natural enemies that were never shown to work on the local pest.</li>
</ul>` },
  ], [S.ucNatural, S.riceEnemies, S.philriceEnemies, S.earwig, S.trichogramma]),

  // ── Module 5 ──
  entry(5, 3, 'Pest Management Strategies', [
    { title: 'Tactics with local examples', html: `<h2>Tactics with local examples</h2>
<table>
  <thead><tr><th>Tactic</th><th>Local example</th></tr></thead>
  <tbody>
    <tr><td>Cultural</td><td>Synchronous planting against rats and tungro in rice</td></tr>
    <tr><td>Physical or mechanical</td><td>Sleeving cacao pods against the cacao pod borer</td></tr>
    <tr><td>Sanitation</td><td>Removing rotting coconut logs where rhinoceros beetles breed</td></tr>
    <tr><td>Biological</td><td>Releasing earwigs against Asian corn borer</td></tr>
    <tr><td>Host resistance</td><td>Planting tungro resistant rice varieties</td></tr>
    <tr><td>Regulatory</td><td>Limiting movement of banana planting material and soil from farms with Fusarium wilt</td></tr>
    <tr><td>Chemical</td><td>Only when monitoring shows the threshold is reached, following the label</td></tr>
  </tbody>
</table>` },
    { title: 'Choosing a strategy', html: `<h2>Choosing a strategy</h2>
<ul>
  <li><strong>Prevention first</strong>: clean planting material, resistant varieties and good timing cost little and protect the whole season.</li>
  <li><strong>Watch, then decide</strong>: monitor the field and act when the economic threshold is reached.</li>
  <li><strong>Combine tools</strong>: no single tactic is enough, and pests adapt when one tool is used alone.</li>
  <li><strong>Protect people and nature</strong>: FAO describes IPM as keeping pesticide use to levels that are economically justified and that reduce risks to human health and the environment.</li>
</ul>` },
  ], [S.faoIpm, S.cpb, S.crb, S.earwig, S.tungro, S.tr4, S.rats]),
];
