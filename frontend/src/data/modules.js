/**
 * Mock `modules` collection — the five fixed modules of the
 * Principles of Crop Protection I syllabus (Proposal §1.5, Table 1).
 * Shape: { _id, moduleNumber, title, gameType, coverImage, description? }
 * coverImage is a photo in public/images/modules (credits.json there);
 * description, when set, replaces the game type's line on the module card.
 * Keep in step with backend/scripts/lib/moduleCovers.js.
 */
const modules = [
  { _id: 'mod_1', moduleNumber: 1, title: 'Introduction to Crop Protection', gameType: 'decision-making', coverImage: '/images/modules/module-1-cover.webp' },
  {
    _id: 'mod_2',
    moduleNumber: 2,
    title: 'Plant Pathology',
    gameType: 'identification',
    coverImage: '/images/modules/module-2-cover.jpg',
    description: "Inspect each client's plant with tools, then diagnose healthy or sick and name the cause.",
  },
  {
    _id: 'mod_3',
    moduleNumber: 3,
    title: 'Agricultural Entomology',
    gameType: 'matching',
    coverImage: '/images/modules/module-3-cover.jpg',
    description: "Find the pest's body parts with the hand lens, use the key to name it, and beat the clock for bonus XP.",
  },
  { _id: 'mod_4', moduleNumber: 4, title: 'Weed Science', gameType: 'drag-and-drop', coverImage: '/images/modules/module-4-cover.webp' },
  { _id: 'mod_5', moduleNumber: 5, title: 'Integrated Pest Management', gameType: 'strategy-management', coverImage: '/images/modules/module-5-cover.webp' },
];

export default modules;
