/**
 * The 25 mission levels students play (the built-in content, from the same
 * files the install scripts use), and one good and one weak play of each, for
 * the tests of the mission content editor.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_TYPES } from '../constants/gameTypes.js';
import { PHOTO_DIR } from '../scripts/lib/entomologyPhotos.js';
import { prepareLevels } from '../scripts/lib/pestIdInstall.js';
import { playStrategy } from '../utils/ipmStrategies.js';
import { buildLabellingMission, loadLabellingModule } from '../utils/labellingContent.js';
import { applyDefend, applyKey, applyReveal, applySpecies, keyPath, publicIds, recOf } from '../utils/pestId.js';
import { checkRound, dealCards } from '../utils/photoLabelling.js';
import { applyToolUse, submitClinicPage, submittedPages } from '../utils/plantClinic.js';
import missions from '../../frontend/src/data/missions.js';

const here = (p) => path.resolve(path.dirname(fileURLToPath(import.meta.url)), p);
const json = (p) => JSON.parse(fs.readFileSync(here(p), 'utf8'));
const must = (r) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

/** [{ module, position, gameType, maxXP, scenarioData }], in the order students play them. */
export function builtInLevels() {
  const out = [];
  const add = (module, gameType, maxXP, list) => list.forEach((scenarioData, i) => out.push({ module, position: i + 1, gameType, maxXP, scenarioData }));
  const m1 = missions.filter((m) => /decision-making/.test(m.gameType ?? 'decision-making') && Array.isArray(m.scenarioData?.scenarios) && m.maxXP === 100).slice(0, 5);
  const decisions = m1.map((m) => m.scenarioData);
  add(1, GAME_TYPES.DECISION_MAKING, 100, decisions);
  const pop = out.find((l) => l.module === 1 && l.position === 4);
  Object.assign(pop, { gameType: GAME_TYPES.POPULATION_SIM, scenarioData: json('../content/population/m1-lv4-spray-or-wait.json') });
  add(2, GAME_TYPES.PLANT_CLINIC, 150, json('../content/plant-clinic/module-2.json').levels);
  const credits = path.join(PHOTO_DIR, 'credits.json');
  add(3, GAME_TYPES.PEST_ID, 150, prepareLevels(json('../content/pest-id/module-3.json').levels, { photoDir: PHOTO_DIR, credits: fs.existsSync(credits) ? JSON.parse(fs.readFileSync(credits, 'utf8')).photos ?? [] : [] }).levels);
  const labelling = loadLabellingModule('module-4');
  add(4, GAME_TYPES.PHOTO_LABELLING, 200, labelling.manifest.missions.map((entry) => buildLabellingMission(labelling, entry).scenarioData));
  add(5, GAME_TYPES.IPM_FARM, 250, ['m5-lv1-scout-and-diagnose', 'm5-lv2-thresholds', 'm5-lv3-tactics-pyramid', 'm5-lv4-full-season'].map((f) => json(`../content/ipm-farm/${f}.json`)));
  return out;
}

const SEED = 20261;

function clinicPlay(data, good) {
  let rec = { uses: {}, seen: {}, hints: 0, hinted: [], pages: {} };
  for (const q of data.requests) {
    const plant = data.plants.find((p) => p.id === q.answer.plantId);
    const tools = good ? ['scope', plant.tools?.stem ? 'stem' : 'notes'] : ['scope'];
    for (const t of tools) rec = { ...rec, ...must(applyToolUse(data, rec, plant.id, t)).record };
    const wrong = data.diseaseOptions.find((o) => o.id !== plant.diagnosis.disease).id;
    rec = must(submitClinicPage(data, rec, plant.id, {
      status: 'sick', symptoms: good ? plant.diagnosis.symptoms : [data.symptomOptions[0].id], disease: good ? plant.diagnosis.disease : wrong, request: q.id, marks: [], pinned: tools,
    })).record;
  }
  return { answers: { pages: submittedPages(rec) }, context: { clinic: rec } };
}

function pestPlay(data, good) {
  let rec = recOf(null);
  for (const s of data.specimens) {
    for (const f of s.features) rec = must(applyReveal(data, rec, s.id, publicIds(s)[f.id])).record;
    for (const [step, p] of keyPath(data, s.answer.kind).entries()) {
      if (!good && step === 0) {
        const other = data.key.nodes[p.node].options.find((o) => o.id !== p.option);
        rec = must(applyKey(data, rec, s.id, p.node, other.id)).record;
      }
      rec = must(applyKey(data, rec, s.id, p.node, p.option)).record;
    }
    if (data.species) rec = must(applySpecies(data, rec, s.id, s.answer.species)).record;
  }
  for (const p of data.defense?.pests ?? []) rec = must(applyDefend(data, rec, p.id, p.accept[0])).record;
  return { answers: { specimens: data.specimens.map((s) => s.id) }, context: { pest: rec } };
}

function labelPlay(data, good) {
  let n = 0;
  const { key } = dealCards(data, SEED, () => { n += 1; return `card${n}`; });
  const rounds = {};
  const answers = { rounds: {} };
  for (const r of data.rounds) {
    const cardOf = (label) => Object.keys(key[r.id]).find((c) => key[r.id][c] === label);
    const ids = r.labels.map((l) => l.id);
    const order = good ? ids : [ids[1], ids[0], ...ids.slice(2)];
    const placements = Object.fromEntries(order.map((id, i) => [`b${i + 1}`, cardOf(id)]));
    const c = checkRound(data, r.id, placements, key);
    if (!c.ok || !c.complete) throw new Error(c.error ?? `the boxes of ${r.id} are not all filled`);
    const solved = c.correct === c.total;
    rounds[r.id] = { tries: solved ? 1 : 3, hints: 0, solved, revealed: !solved, correct: c.correct, total: c.total, last: placements, results: c.results };
    answers.rounds[r.id] = placements;
  }
  return { answers, context: { labelling: { key, rounds } } };
}

/** { answers, context } of a play, ready for scoreMission. */
export function playOf({ gameType, scenarioData: d }, good) {
  switch (gameType) {
    case GAME_TYPES.DECISION_MAKING: {
      const pick = (s) => s.choices.reduce((a, b) => ((good ? b.points > a.points : b.points < a.points) ? b : a));
      return { answers: { choices: Object.fromEntries(d.scenarios.map((s) => [s.id, pick(s).id])) }, context: {} };
    }
    case GAME_TYPES.POPULATION_SIM:
      return { answers: { actions: good ? [{ day: 9, type: 'scout' }, { day: 16, type: 'scout' }, { day: 17, type: 'spray' }, { day: 34, type: 'spray' }] : [] }, context: { seed: SEED } };
    case GAME_TYPES.PLANT_CLINIC: return clinicPlay(d, good);
    case GAME_TYPES.PEST_ID: return pestPlay(d, good);
    case GAME_TYPES.PHOTO_LABELLING: return labelPlay(d, good);
    case GAME_TYPES.IPM_FARM: {
      const farm = playStrategy(d, SEED, good ? 'ipm' : 'nothing');
      return { answers: { log: farm.log }, context: { seed: SEED } };
    }
    default: throw new Error(`no play for ${gameType}`);
  }
}
