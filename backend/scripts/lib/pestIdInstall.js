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
  const k = specimen?.answer?.kind ?? '';
  if (/spider|mite/.test(k)) return 'spider';
  if (k === 'rodent' || k === 'shrew') return 'rodent';
  if (/bird/.test(k)) return 'bird';
  return 'insect';
}

/** The levels with photo credits filled in, and illustrations where a photo is missing (specimens), or no photo (defence cards). */
export function prepareLevels(levels, { photoDir, credits }) {
  const byFile = new Map((credits ?? []).map((c) => [c.file, c]));
  const missing = [];
  const credited = (p) => {
    const c = p?.file ? byFile.get(p.file) : null;
    if (!c || !fs.existsSync(path.join(photoDir, p.file))) return null;
    return { ...p, credit: { author: c.author, licence: c.licence, page: c.page, source: c.source, ...(c.changes ? { changes: c.changes } : {}) } };
  };
  const out = levels.map((level) => ({
    ...level,
    specimens: level.specimens.map((s) => {
      const p = credited(s.photo);
      if (p) return { ...s, photo: p };
      missing.push(s.id);
      const { photo, ...rest } = s;
      return { ...rest, illustration: { kind: illustrationKind(s) } };
    }),
    // Pest Dex cards of specimens taken out (kept for students who earned them).
    ...(level.retiredDex ? { retiredDex: level.retiredDex.map((d) => ({ ...d, photo: credited(d.photo) })) } : {}),
    ...(level.defense ? {
      defense: {
        ...level.defense,
        pests: level.defense.pests.map((x) => {
          const p = credited(x.photo);
          if (!p) missing.push(`defense:${x.id}`);
          return p ? { ...x, photo: p } : { ...x, photo: null };
        }),
        tray: level.defense.tray.map((t) => (t.photo ? { ...t, photo: credited(t.photo) ?? (missing.push(`tray:${t.id}`), null) } : t)),
      },
    } : {}),
  }));
  return { levels: out, missing };
}

export const planPestInstall = (args) => planGameInstall({ ...args, gameType: GAME_TYPES.PEST_ID, family: MAIN_FAMILY });
export const applyPestInstall = (Mission, plan) => applyGameInstall(Mission, plan, GAME_TYPES.PEST_ID);
