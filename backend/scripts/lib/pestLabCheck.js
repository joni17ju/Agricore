/**
 * The Bug Lab content checker (npm run check:pest-lab): every level of
 * content/pest-id/module-3.json against the shared rules (utils/pestId.js),
 * plus the files on disk:
 *
 *   - every photo (specimens, defence pests, tray cards) and its 480 px
 *     thumbnail exists;
 *   - hotspots lie inside 0–100 %, with a radius and a zoom in range, and
 *     feature ids are unique;
 *   - every feature a key question needs (on each specimen's own path) is on
 *     the specimen, as a hotspot or a caption chip;
 *   - the key has no dead ends, no loops and no unreachable questions, and
 *     every specimen's answer can be reached;
 *   - species cards hold the answer; defence matches point at tray cards and
 *     the tray has a decoy.
 * Notes (not errors) list the key features given as caption chips because
 * they cannot be pointed at clearly on the photo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { keyPath, validatePestScenario } from '../../utils/pestId.js';

export function checkPestLab({ content, photoDir }) {
  const files = fs.existsSync(photoDir) ? fs.readdirSync(photoDir) : [];
  const thumbs = fs.existsSync(path.join(photoDir, 'thumbs')) ? fs.readdirSync(path.join(photoDir, 'thumbs')) : [];
  const errors = [];
  const notes = [];
  const summary = [];
  (content.levels ?? []).forEach((level, i) => {
    const tag = `Level ${i + 1}`;
    for (const e of validatePestScenario(level, { files })) errors.push(`${tag}: ${e}`);
    const photos = [
      ...(level.specimens ?? []).map((s) => s.photo?.file),
      ...(level.defense?.pests ?? []).map((p) => p.photo?.file),
      ...(level.defense?.tray ?? []).map((t) => t.photo?.file),
    ].filter(Boolean);
    for (const f of new Set(photos)) if (!thumbs.includes(f)) errors.push(`${tag}: the thumbnail thumbs/${f} is missing.`);
    let hotspots = 0;
    let chips = 0;
    for (const s of level.specimens ?? []) {
      const path_ = keyPath(level, s.answer?.kind) ?? [];
      const needs = new Set(path_.map((p) => level.key?.nodes?.[p.node]?.needs).filter(Boolean));
      for (const f of s.features ?? []) {
        if (f.hotspot) hotspots += 1;
        else {
          chips += 1;
          if (needs.has(f.cat)) notes.push(`${tag}: ${s.id} "${f.cat}" is a caption chip (the key needs it; it cannot be pointed at clearly on the photo).`);
        }
      }
    }
    const depth = Math.max(0, ...(level.specimens ?? []).map((s) => (keyPath(level, s.answer?.kind) ?? []).length));
    summary.push(`${tag} "${level.title}": ${(level.specimens ?? []).length} specimens, ${hotspots} hotspots, ${chips} caption chips, key of ${Object.keys(level.key?.nodes ?? {}).length} questions (paths up to ${depth}), ${level.species ? 'species cards, ' : ''}${level.defense ? `field defence: ${level.defense.pests.length} pests, ${level.defense.tray.length} tray cards` : 'no field defence'}.`);
  });
  return { errors, notes, summary };
}
