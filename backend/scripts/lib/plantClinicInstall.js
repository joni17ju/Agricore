/**
 * Installing the Plant Clinic levels on Module 2 (see gameInstall.js for how
 * levels are placed, kept and unpublished).
 */
import { GAME_TYPES } from '../../constants/gameTypes.js';
import { applyGameInstall, planGameInstall } from './gameInstall.js';

export const MAIN_FAMILY = [GAME_TYPES.IDENTIFICATION, GAME_TYPES.INSPECTION, GAME_TYPES.PLANT_CLINIC];

/** What would change: one row per content level, plus the main levels to unpublish. */
export const planClinicInstall = (args) => planGameInstall({ ...args, gameType: GAME_TYPES.PLANT_CLINIC, family: MAIN_FAMILY });

/** Writes the plan. Each update only applies if the mission is still what was planned from. */
export const applyClinicInstall = (Mission, plan) => applyGameInstall(Mission, plan, GAME_TYPES.PLANT_CLINIC);
