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
 *     the tray has a decoy;
 *   - a mixed level (vertebrates and arthropods) starts with the body
 *     covering question (arthropod or vertebrate first);
 *   - the key's words stay easy: every sentence of a question, answer,
 *     wrong-branch reason, note or result has at most 14 words.
 * Notes (not errors) list the key features given as caption chips because
 * they cannot be pointed at clearly on the photo, and hotspots whose centre
 * lies inside another hotspot (harder to tap apart).
 */
import fs from 'node:fs';
import path from 'node:path';
import { keyPath, levelGroup, validatePestScenario } from '../../utils/pestId.js';

export const MAX_WORDS = 14;
/** The sentences of a text that have more than MAX_WORDS words. */
export function longSentences(text) {
  return String(text ?? '').split(/[.!?;](?:\s|$)/).map((x) => x.trim()).filter((x) => x && x.split(/\s+/).length > MAX_WORDS);
}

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
    const key = level.key ?? {};
    if (levelGroup(level) === 'mixed' && key.nodes?.[key.start]?.needs !== 'covering') errors.push(`${tag}: a mixed level must start with the body covering question (arthropod or vertebrate).`);
    const texts = [key.note, ...Object.values(key.nodes ?? {}).flatMap((n) => [n.q, n.lock, ...(n.options ?? []).flatMap((o) => [o.label, o.whyNot])]), ...Object.values(key.results ?? {}).flatMap((r) => [r.label, r.note])];
    for (const t of texts) for (const long of longSentences(t)) errors.push(`${tag}: the key sentence "${long}" has more than ${MAX_WORDS} words.`);
    let hotspots = 0;
    let chips = 0;
    for (const s of level.specimens ?? []) {
      const path_ = keyPath(level, s.answer?.kind) ?? [];
      const needs = new Set(path_.map((p) => level.key?.nodes?.[p.node]?.needs).filter(Boolean));
      const spots = (s.features ?? []).filter((f) => f.hotspot);
      for (const a of spots) for (const b of spots) {
        if (a === b || b.hotspot.r < a.hotspot.r || (b.hotspot.r === a.hotspot.r && spots.indexOf(b) < spots.indexOf(a))) continue;
        if (Math.hypot(a.hotspot.x - b.hotspot.x, a.hotspot.y - b.hotspot.y) < b.hotspot.r) notes.push(`${tag}: ${s.id} hotspot "${a.id}" lies inside "${b.id}" (harder to tap apart; check it on the calibration page).`);
      }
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
