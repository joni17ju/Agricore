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

/**
 * The manuscript's game per module (Table 1): each module has ONE mission of
 * this game type, with many levels.
 */
export const MANUSCRIPT_GAME_TYPES = Object.freeze({
  1: GAME_TYPES.DECISION_MAKING,
  2: GAME_TYPES.IDENTIFICATION,
  3: GAME_TYPES.MATCHING,
  4: GAME_TYPES.DRAG_AND_DROP,
  5: GAME_TYPES.STRATEGY_MANAGEMENT,
});

/**
 * Engines that play a module's main game: the zoom inspection is Module 2's
 * identification game, photo labelling is Module 4's drag-and-drop game, the
 * IPM Farm Manager is Module 5's strategy game.
 */
export const GAME_FAMILIES = Object.freeze({
  [GAME_TYPES.IDENTIFICATION]: [GAME_TYPES.IDENTIFICATION, GAME_TYPES.INSPECTION, GAME_TYPES.PLANT_CLINIC],
  [GAME_TYPES.MATCHING]: [GAME_TYPES.MATCHING, GAME_TYPES.PEST_ID],
  [GAME_TYPES.DRAG_AND_DROP]: [GAME_TYPES.DRAG_AND_DROP, GAME_TYPES.PHOTO_LABELLING],
  [GAME_TYPES.STRATEGY_MANAGEMENT]: [GAME_TYPES.STRATEGY_MANAGEMENT, GAME_TYPES.IPM_FARM],
});

/** A module's main game type: the manuscript's for Modules 1–5, the module's own for any added later. */
export const moduleMainGameType = (module) => MANUSCRIPT_GAME_TYPES[module?.moduleNumber] ?? module?.gameType;

/** Whether a mission level plays its module's main game (otherwise it plays another game type; it is still a level on the same path). */
export function isMainGameLevel(module, mission) {
  const main = moduleMainGameType(module);
  return (GAME_FAMILIES[main] ?? [main]).includes(missionGameType(module, mission));
}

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

/**
 * The games an instructor can pick for a module, in the order the picker shows
 * them, with a friendly name and a one line description in easy words. The
 * stored value never changes: "matching" stays the stored value of the pest
 * identification game, for example; only the name shown here is friendlier.
 */
export const MODULE_GAME_CHOICES = Object.freeze([
  { value: GAME_TYPES.DECISION_MAKING, label: 'Decision-making', description: 'Read a farm scenario and choose the best of three decision cards.' },
  { value: GAME_TYPES.IDENTIFICATION, label: 'Leaf inspection', description: 'Inspect plants with tools, then decide healthy or sick and name the cause.' },
  { value: GAME_TYPES.MATCHING, label: 'Pest identification', description: 'Study a pest photo with a hand lens and follow a key to name the pest.' },
  { value: GAME_TYPES.DRAG_AND_DROP, label: 'Drag-and-drop', description: 'Drag label cards onto the correct parts of a photo.' },
  { value: GAME_TYPES.STRATEGY_MANAGEMENT, label: 'Strategy and management', description: 'Run a small farm and choose the best mix of pest control methods.' },
]);

/** The friendly name of a module's game for instructor screens (the stored value is unchanged). */
export const moduleGameLabel = (gameType) =>
  MODULE_GAME_CHOICES.find((choice) => choice.value === gameType)?.label ?? GAME_TYPE_INFO[gameType]?.label ?? gameType;
