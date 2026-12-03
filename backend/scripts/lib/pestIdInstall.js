/**
 * Installing the Pest Identification levels on Module 3 (see gameInstall.js
 * for how levels are placed on the existing missions, kept and unpublished).
 *
 * Before installing, each specimen gets the credit of its photo from
 * credits.json (author, licence, source page: shown under the photo). A
 * specimen whose photo is not there yet is installed with a clean, labelled
 * illustration instead, so the game never points at a missing file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GAME_TYPES } from '../../constants/gameTypes.js';
import { applyGameInstall, planGameInstall } from './gameInstall.js';

export const MAIN_FAMILY = [GAME_TYPES.MATCHING, GAME_TYPES.PEST_ID];

/** The illustration used when a photo is missing, from the specimen's answers. */
export function illustrationKind(specimen) {
  const a = specimen?.answer ?? {};
  if (a.group === 'pathogen') return 'fungus';
  if (a.group === 'spider-mite') return 'spider';
  if (a.group === 'vertebrate') return a.order === 'rodentia' ? 'rodent' : 'bird';
  return 'insect';
}

/** The levels with photo credits filled in, and illustrations where a photo is missing. */
export function prepareLevels(levels, { photoDir, credits }) {
  const byFile = new Map((credits ?? []).map((c) => [c.file, c]));
  const missing = [];
  const out = levels.map((level) => ({
    ...level,
    specimens: level.specimens.map((s) => {
      const c = s.photo?.file ? byFile.get(s.photo.file) : null;
      if (c && fs.existsSync(path.join(photoDir, s.photo.file))) {
        return { ...s, photo: { ...s.photo, credit: { author: c.author, licence: c.licence, page: c.page, source: c.source, ...(c.changes ? { changes: c.changes } : {}) } } };
      }
      missing.push(s.id);
      const { photo, ...rest } = s;
      return { ...rest, illustration: { kind: illustrationKind(s) } };
    }),
  }));
  return { levels: out, missing };
}

export const planPestInstall = (args) => planGameInstall({ ...args, gameType: GAME_TYPES.PEST_ID, family: MAIN_FAMILY });
export const applyPestInstall = (Mission, plan) => applyGameInstall(Mission, plan, GAME_TYPES.PEST_ID);
