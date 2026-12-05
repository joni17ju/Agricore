import { keySlots } from '../../../utils/pestId.js';

/** The level's group ('arthropod', 'vertebrate' or 'mixed') and its Field Card slots. */
export const groupOf = (data, specimen) => data.group ?? (specimen?.card === 'vertebrate' ? 'vertebrate' : 'arthropod');
export const slotsOf = (data) => (Array.isArray(data.slots) ? data.slots : keySlots(data));
/** The key panel's title: easy words for the level's group. */
export const keyTitle = (data) => ({ mixed: 'What is it?', vertebrate: 'Who is this pest?' })[data.group] ?? 'Who is this bug?';
