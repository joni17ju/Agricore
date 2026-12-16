/**
 * The "Watch and learn" cards, one per lesson, each an existing animation:
 * a hosted file with an open licence, or the owner's own Vimeo or YouTube player.
 * anchor: words from the paragraph of the lesson that the card follows.
 * See docs/lesson-animations.md for the match tables.
 */
const card = (moduleNumber, lessonNumber, title, videoId, owner, anchor, cardTitle, caption, description) => ({
  moduleNumber,
  lessonNumber,
  title,
  videoId,
  owner,
  asset: {
    assetId: `watch-m${moduleNumber}l${lessonNumber}`,
    type: 'animation',
    placement: 'watch',
    anchor,
    title: cardTitle,
    caption,
    description,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    credit: `Video by ${owner}`,
    creditUrl: `https://www.youtube.com/watch?v=${videoId}`,
  },
});

export default [
  card(2, 4, 'Disease Cycle', 'Rdq4Lohi3XQ', 'Department of Horticulture, Oregon State University',
    'Secondary cycles repeat steps 1 to 6',
    'A disease cycle in motion: Phytophthora',
    'Notice how the pathogen moves from one plant to the next, then starts the cycle again.',
    'A short animation of the disease cycle of Phytophthora, made for people who grow plants in nurseries. It is one example of a disease cycle, so other diseases can differ.'),
  card(3, 2, 'Why Insects Succeed and How They Affect People', '6TGNIMEPS2k', 'sci-ology',
    'during the pupal stage the body is rebuilt',
    'Complete and incomplete metamorphosis',
    'Notice which type has a pupa stage and which type has a nymph.',
    'A short drawn animation that compares the two kinds of insect life cycle: incomplete (gradual) and complete metamorphosis.'),
  card(3, 4, 'Representative Insect Pests and Principles of Insect Pest Management', 'xmD8Uqywm3o', 'CropLife Philippines',
    'first reported in the Philippines in June 2019',
    'Life cycle of the fall armyworm',
    'Notice which stage feeds on the corn plant.',
    'A short animation of the fall armyworm from egg to larva, pupa and adult moth. The video names CABI as its source. The number of days changes with temperature.'),
  card(4, 1, 'Weed Science', 'j8vD_VUGXYI', 'Bayer Crop Protection U.S.',
    'The seed bank is the store of viable weed seeds',
    'The weed seed bank',
    'Notice what adds seeds to the soil and why the seeds keep coming back.',
    'A short animation about the store of weed seeds in the soil and why weed control should keep it small. It is made by a company that sells crop protection products.'),
  card(4, 4, 'Reproduction and Establishment of Weeds', 'ZRHcKEGNyVY', 'Macmillan Education India Private Limited',
    'seeds that cling to fur or are eaten',
    'How seeds travel',
    'Notice the different ways a seed can move away from its parent plant.',
    'A short animation about seed dispersal. It talks about plants in general, so link each way of moving to the weeds in this lesson.'),
  card(4, 6, 'Change in Weed Population', 'aqfC-tVOnCc', 'Saskatchewan Pulse Growers',
    'intense selection pressure leads to resistant biotypes',
    'How herbicide resistance builds up',
    'Notice what happens to the weeds that survive the same herbicide again and again.',
    'A short animation about herbicide resistance, made for pulse crop farmers in Canada. The crops and herbicide choices may differ in the Philippines.'),
  card(4, 7, 'Invasive Species', 'cm5kgrf1g1M', 'UMN IGERT',
    'Species are moved by people either intentionally',
    'What makes a species invasive',
    'Notice how people help a species move to a new place.',
    'A short cartoon that explains what invasive species are. It was made for the Department of Entomology of the University of Minnesota, so its examples are not from the Philippines.'),
];
