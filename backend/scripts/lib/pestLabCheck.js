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
 *     the specimen with a hotspot (a circle on the photo), so no student gets
 *     stuck; every hotspot lies inside the photo, has r of MIN_SPOT_R or more,
 *     and no two hotspots overlap by more than 50%;
 *   - the key has no dead ends, no loops and no unreachable questions, and
 *     every specimen's answer can be reached;
 *   - species cards hold the answer; defence matches point at tray cards and
 *     the tray has a decoy;
 *   - a mixed level (vertebrates and arthropods) starts with the body
 *     covering question (arthropod or vertebrate first);
 *   - the key's words stay easy: every sentence of a question, answer,
 *     wrong-branch reason, note or result has at most 14 words.
 * Every rule above is an error (the check fails).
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
      for (const f of spots) {
        const h = f.hotspot;
        if (!(h.x >= 0 && h.x <= 100 && h.y >= 0 && h.y <= 100)) errors.push(`${tag}: ${s.id} hotspot "${f.id}" lies outside the photo.`);
        if (!(h.r >= MIN_SPOT_R)) errors.push(`${tag}: ${s.id} hotspot "${f.id}" is too small (r ${h.r}, at least ${MIN_SPOT_R}).`);
      }
      for (let i = 0; i < spots.length; i += 1) for (let j = i + 1; j < spots.length; j += 1) {
        const share = circleOverlap(spots[i].hotspot, spots[j].hotspot);
        if (share > 0.5) errors.push(`${tag}: ${s.id} hotspots "${spots[i].id}" and "${spots[j].id}" overlap by ${Math.round(share * 100)}% (at most 50%).`);
      }
      for (const f of s.features ?? []) {
        if (f.hotspot) hotspots += 1;
        else {
          chips += 1;
          if (needs.has(f.cat) && !spots.some((x) => x.cat === f.cat)) errors.push(`${tag}: ${s.id} needs its "${f.cat}" for the key but has no circle on the photo (a student would get stuck).`);
        }
      }
    }
    const depth = Math.max(0, ...(level.specimens ?? []).map((s) => (keyPath(level, s.answer?.kind) ?? []).length));
    summary.push(`${tag} "${level.title}": ${(level.specimens ?? []).length} specimens, ${hotspots} hotspots, ${chips} caption chips, key of ${Object.keys(level.key?.nodes ?? {}).length} questions (paths up to ${depth}), ${level.species ? 'species cards, ' : ''}${level.defense ? `field defence: ${level.defense.pests.length} pests, ${level.defense.tray.length} tray cards` : 'no field defence'}.`);
  });
  return { errors, notes, summary };
}

/** The smallest circle a body part may have (percent of the photo width; the game also keeps a 44 px tap area). */
export const MIN_SPOT_R = 3;

/** How much of the smaller circle the other one covers (0 to 1), in percent units. */
export function circleOverlap(a, b) {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  const [r1, r2] = [a.r, b.r];
  if (d >= r1 + r2) return 0;
  const small = Math.PI * Math.min(r1, r2) ** 2;
  if (d <= Math.abs(r1 - r2)) return 1;
  const p1 = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const p2 = r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  const p3 = 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  return (p1 + p2 - p3) / small;
}
