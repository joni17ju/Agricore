/* Ported verbatim from frontend/src/constants/gameTypes.js. */
/**
 * The five game types from Table 1 / Scope item 7 of the proposal.
 * `modules.gameType` stores one of these keys.
 */
export const GAME_TYPES = Object.freeze({
  DECISION_MAKING: 'decision-making',
  IDENTIFICATION: 'identification',
  MATCHING: 'matching',
  DRAG_AND_DROP: 'drag-and-drop',
  STRATEGY_MANAGEMENT: 'strategy-management',
  // A general engine: inspect a photo with a zoom scope, mark findings, then answer a question.
  INSPECTION: 'inspection',
  // A general engine: manage a pest population over a season, day by day (utils/populationSim.js).
  POPULATION_SIM: 'population-sim',
  // A general engine: run a farm for a season with Integrated Pest Management (utils/ipmFarm.js).
  IPM_FARM: 'ipm-farm',
  // A general engine: label the parts of real photos, round by round (utils/photoLabelling.js).
  PHOTO_LABELLING: 'photo-labelling',
  // Module 2's Plant Clinic: examine plants with tools, keep a journal, diagnose each client's plant (utils/plantClinic.js).
  PLANT_CLINIC: 'plant-clinic',
  // Module 3's Pest Identification: identify pests and natural enemies from real photos and clues (utils/pestId.js).
  PEST_ID: 'pest-identification',
});

export const GAME_TYPE_INFO = Object.freeze({
  [GAME_TYPES.DECISION_MAKING]: {
    label: 'Decision-Making',
    shortDescription: 'Read a farm crisis scenario and choose the best of three decision cards.',
  },
  [GAME_TYPES.IDENTIFICATION]: {
    // Shown as Module 2's game everywhere (module card, course map, mission screens, instructor lists).
    label: 'Leaf Inspection',
    shortDescription: 'Look over the leaf with a zoom scope, mark the symptoms you find, then identify the pathogen or cause.',
  },
  [GAME_TYPES.MATCHING]: {
    label: 'Matching',
    shortDescription: "Find the pest's body parts with the hand lens, use the key to name it, and beat the clock for bonus XP.",
  },
  [GAME_TYPES.DRAG_AND_DROP]: {
    label: 'Drag-and-Drop',
    shortDescription: 'Drag the label cards onto the boxes that point to the parts of a weed specimen, check, fix the red ones and try again.',
  },
  [GAME_TYPES.STRATEGY_MANAGEMENT]: {
    label: 'Strategy & Management',
    shortDescription: 'Diagnose the pest problem and deploy the best combination of eco-friendly tactics.',
  },
  [GAME_TYPES.INSPECTION]: {
    label: 'Inspection',
    shortDescription: 'Look over the leaf with a zoom scope, mark the symptoms, look closer under the microscope, then identify the pathogen or cause.',
  },
  [GAME_TYPES.POPULATION_SIM]: {
    label: 'Field Simulation',
    shortDescription: 'Manage a living field over a season: scout the pests, decide when to act, and protect the harvest without wasting money.',
  },
  [GAME_TYPES.IPM_FARM]: {
    label: 'Farm Manager',
    shortDescription: 'Run a farm for a season with Integrated Pest Management: scout, name the pests, act at the threshold with the least-toxic control, and protect the natural enemies.',
  },
  [GAME_TYPES.PHOTO_LABELLING]: {
    label: 'Photo Labelling',
    shortDescription: 'Drag the word cards onto the right parts of real photos, check your labels and learn a fact about each part.',
  },
  [GAME_TYPES.PLANT_CLINIC]: {
    label: 'Plant Clinic',
    shortDescription: 'Examine plants in a greenhouse clinic with a zoom scope and other tools, mark the symptoms, and diagnose the plant of each client in your journal.',
  },
  [GAME_TYPES.PEST_ID]: {
    label: 'Pest Identification',
    shortDescription: 'Study real photos of arthropods and vertebrate pests, unlock clues, name the group, order and species, and choose the natural enemy or tactic. Every find fills your Pest Dex.',
  },
});

/** IPM control tactic categories used by the Module 5 strategy game. */
export const TACTIC_CATEGORIES = Object.freeze({
  CULTURAL: 'cultural',
  BIOLOGICAL: 'biological',
  MECHANICAL: 'mechanical',
  CHEMICAL: 'chemical',
});

/**
 * The game a mission is played as. A mission may name its own game type (for
 * example a decision scenario inside a drag-and-drop module); otherwise it
 * plays its module's game.
 */
export const missionGameType = (module, mission) => mission?.gameType ?? module.gameType;
