/**
 * The content of a mission level that staff may edit: the list of editable
 * fields per game, how to read and change them, and what must be true before
 * a level is published. Used by the server (which has the last word) and by
 * the mission content editor in the browser.
 *
 * IDENTICAL COPIES live in backend/utils/missionContent.js and
 * frontend/src/utils/missionContent.js (a test compares them).
 *
 * The rule that keeps the game safe: a level is always built from its
 * built-in default, and only the fields listed here can be put on top of it.
 * A key that is not in the list is refused, so the order and number of
 * things, timers, tries, scoring and scenes cannot change
 * (docs/mission-editor.md).
 *
 * A change is { key, value }. A key is a path of ids, for example
 * "plants.p1.tag". Keys with "@" are answers that touch more than one place.
 */
import { CLINIC_CAUSES } from './plantClinic.js';
import { catLabel, keyPath, levelGroup, neededCats, pestRules, validatePestScenario } from './pestId.js';
import { SIDES, labellingRules } from './photoLabelling.js';
import { timeLimitOf } from './speedBonus.js';
import { CONTROL_TEXT, PEST_TEXT, PRODUCT_TEXT, controlWords, pestWords } from './ipmFarmText.js';

/** The XP reward of a level: whole numbers in this range. The levels are worth 100 to 250 by default. */
export const XP_REWARD_RANGE = Object.freeze({ min: 0, max: 300, step: 1 });
/** The editor warns when the XP of a module differs from the default by more than this share. */
export const XP_TOTAL_WARN_SHARE = 0.5;
/** Pictures, in pixels on the long side. */
export const PHOTO_RULES = Object.freeze({ longSide: 2000, smallSide: 1000, warnBelow: 1200, blockBelow: 800, maxAlt: 200, maxCredit: 200 });
export const PHOTO_NOTE = 'Use your own photos or photos that are free to reuse, and add the credit.';
export const LOCK_REASON = 'Set by the system';
/** An uploaded mission picture, as it is stored in a level. */
export const MISSION_PICTURE_PATH = /^\/api\/mission-pictures\/([a-f0-9]{24})(\?size=small)?$/;
export const PEST_PHOTO_BASE = '/images/entomology/module-3/';

export const EDITABLE_GAMES = Object.freeze(['decision-making', 'population-sim', 'plant-clinic', 'pest-identification', 'photo-labelling', 'ipm-farm']);
export const TREND_OPTIONS = Object.freeze([
  { value: 'up', label: 'Going up' }, { value: 'down', label: 'Going down' }, { value: 'flat', label: 'Steady' },
]);
export const CLIENT_AVATARS = Object.freeze([
  { value: 'mila', label: "Ma'am Mila" }, { value: 'ramon', label: 'Ramon' }, { value: 'nena', label: 'Nena' }, { value: 'jun', label: 'Jun' },
]);
const SIDE_LABELS = { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom', auto: 'Automatic' };
/** Crops of the Plant Clinic. */
export const CLINIC_CROPS = Object.freeze([
  'banana', 'bean', 'cabbage', 'cacao', 'cassava', 'citrus', 'coconut', 'coffee', 'corn', 'cucumber', 'eggplant', 'mango',
  'onion', 'papaya', 'peanut', 'pepper', 'rice', 'squash', 'sweet-potato', 'tomato', 'watermelon',
]);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v : '');
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round1 = (v) => Math.round(v * 10) / 10;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cropName = (id) => cap(str(id).replace(/-/g, ' '));

// ── Paths ────────────────────────────────────────────────────────────

const step = (node, part) => {
  if (Array.isArray(node)) {
    const i = node.findIndex((x) => isObj(x) && x.id === part);
    if (i >= 0) return i;
    return /^\d+$/.test(part) ? Number(part) : -1;
  }
  return part;
};

/** The value at a path of ids ("plants.p1.tag"). */
export function valueAt(data, path) {
  let node = data;
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = node[step(node, part)];
  }
  return node;
}

function putAt(data, path, value) {
  const parts = path.split('.');
  let node = data;
  parts.forEach((part, i) => {
    const at = step(node, part);
    if (i === parts.length - 1) {
      node[at] = value;
      return;
    }
    if (node[at] === null || typeof node[at] !== 'object') node[at] = {};
    node = node[at];
  });
}

// ── Field makers ─────────────────────────────────────────────────────

const at = (key) => ({ get: (d) => valueAt(d, key), set: (d, v) => putAt(d, key, v) });
const field = (kind, view, key, label, rest = {}) => ({ key, view, label, kind, required: true, ...at(rest.path ?? key), ...rest });
const text = (view, key, label, limit, rest) => field('text', view, key, label, { limit, empty: '', ...rest });
const long = (view, key, label, limit, rest) => field('long', view, key, label, { limit, empty: '', ...rest });
const choice = (view, key, label, options, rest) => field('choice', view, key, label, { options, ...rest });

/** Fields every level has. */
const common = (extra = {}) => [
  text('intro', 'title', 'Title of the level', 160, extra.title),
  long('intro', 'instructions', 'Instructions', 600, { required: false, ...extra.instructions }),
];

const cleanCredit = (c) => {
  const out = { author: str(c?.author), licence: str(c?.licence), licenceUrl: str(c?.licenceUrl), source: str(c?.source) };
  return out.author || out.licence || out.source ? out : null;
};

// ── Module 1: decision game ──────────────────────────────────────────

function decisionFields(data) {
  const out = common();
  arr(data?.scenarios).forEach((s) => {
    const v = s.id;
    const p = `scenarios.${s.id}`;
    out.push(
      long(v, `${p}.prompt`, 'Situation', 600, { state: { phase: 'dialogue' } }),
      text(v, `${p}.dataVisual.value`, 'Number on the data card', 24, { state: { phase: 'dialogue' } }),
      text(v, `${p}.dataVisual.label`, 'Words on the data card', 40, { state: { phase: 'dialogue' } }),
      choice(v, `${p}.dataVisual.trend`, 'Arrow on the data card', TREND_OPTIONS, { state: { phase: 'dialogue' } }),
    );
    out.push(field('answer', v, `${p}.@best`, 'Best card', {
      options: arr(s.choices).map((c, i) => ({ value: c.id, label: `Card ${i + 1}: ${str(c.title) || 'no title yet'}` })),
      state: { phase: 'choose' },
      help: 'The points of the cards stay the same. The best card gets the full points.',
      mark: (id) => `${p}.choices.${id}.title`,
      get: (d) => bestCard(valueAt(d, p))?.id ?? null,
      set: (d, id) => {
        const scene = valueAt(d, p);
        const best = bestCard(scene);
        const next = arr(scene?.choices).find((c) => c.id === id);
        if (!best || !next || best === next) return;
        [best.points, next.points] = [next.points, best.points];
      },
    }));
    arr(s.choices).forEach((c, i) => {
      const q = `${p}.choices.${c.id}`;
      out.push(
        text(v, `${q}.title`, `Card ${i + 1}: title`, 60, { state: { phase: 'choose' }, slot: 'Add text' }),
        long(v, `${q}.description`, `Card ${i + 1}: text`, 160, { state: { phase: 'choose' }, slot: 'Add text' }),
        long(v, `${q}.outcome`, `Card ${i + 1}: feedback`, 300, { state: { phase: 'outcome', card: c.id }, slot: 'Add feedback' }),
      );
    });
    out.push(long(v, `${p}.explanation`, 'Why (shown after the choice)', 600, { state: { phase: 'outcome' } }));
  });
  return out;
}
const bestCard = (scene) => arr(scene?.choices).reduce((a, b) => (!a || num(b?.points) > num(a.points) ? b : a), null);

function decisionProblems(data) {
  const out = [];
  arr(data?.scenarios).forEach((s, n) => {
    const top = Math.max(...arr(s.choices).map((c) => num(c.points)));
    const best = arr(s.choices).filter((c) => num(c.points) === top);
    if (best.length !== 1) out.push({ key: `scenarios.${s.id}.@best`, message: `Situation ${n + 1} needs exactly one best card.` });
    const titles = arr(s.choices).map((c) => str(c.title).trim().toLowerCase());
    titles.forEach((t, i) => {
      if (t && titles.indexOf(t) !== i) out.push({ key: `scenarios.${s.id}.choices.${s.choices[i].id}.title`, message: `Situation ${n + 1}: two cards have the same title.` });
    });
  });
  return out;
}

// ── Module 1: Spray or Wait ──────────────────────────────────────────

function populationFields() {
  return [
    ...common(),
    text('field', 'field.crop', 'Crop', 40),
    text('field', 'field.pest', 'Pest', 40),
    text('field', 'field.pestPlural', 'Pest, as counted in the field', 40),
    text('field', 'goal', 'Goal', 200),
    long('field', 'hint', 'Hint', 300),
    long('result', 'explanation', 'Why (shown after the season)', 1000),
  ];
}

// ── Module 2: Plant Clinic ───────────────────────────────────────────

const symptomOption = (o) => ({ value: o.id, label: o.label });
const diseaseOption = (o) => ({ value: o.id, label: o.name });
const VIEW_ALT = { plant: 'whole plant', leaf: 'leaf', stem: 'stem and roots' };

function clinicPhotoField(view, plant, shot, label, rest = {}) {
  const key = `plants.${plant.id}.photos.${shot}`;
  return field('photo', view, key, label, {
    ...rest,
    get: (d) => {
      const p = valueAt(d, `plants.${plant.id}`);
      const v = p?.photos?.[shot];
      if (!v?.src) return null;
      return {
        src: v.src, small: v.small ?? null, width: num(v.w), height: num(v.h),
        alt: typeof v.alt === 'string' ? v.alt : `${str(p.tag) || cropName(p.crop)}, ${VIEW_ALT[shot]}`,
        credit: cleanCredit(arr(p.photos.credits).find((c) => c?.view === shot)),
      };
    },
    set: (d, v) => {
      const p = valueAt(d, `plants.${plant.id}`);
      if (!isObj(p.photos)) p.photos = {};
      const old = p.photos[shot];
      const views = shot === 'plant' ? ['plant', 'thumb'] : [shot];
      if (old?.src === v.src) old.alt = v.alt;
      else {
        p.photos[shot] = {
          src: v.src, ...(v.small ? { small: v.small } : {}), w: v.width, h: v.height, alt: v.alt,
          ...(shot === 'plant' ? { anchor: [0.5, 1], scale: 1, flip: false } : {}),
        };
        if (shot === 'plant') p.photos.thumb = { src: v.small ?? v.src, w: v.width, h: v.height };
      }
      p.photos.credits = [
        ...arr(p.photos.credits).filter((c) => !views.includes(c?.view)),
        ...(v.credit ? views.map((view_) => ({ view: view_, ...v.credit })) : []),
      ];
    },
  });
}

function clinicFields(data, { terms } = {}) {
  const out = common();
  const symptoms = arr(data?.symptomOptions);
  const diseases = arr(data?.diseaseOptions);
  const plants = arr(data?.plants);
  const plantOptions = plants.map((p) => ({ value: p.id, label: str(p.tag) || cropName(p.crop) }));
  const crops = [...new Set([...CLINIC_CROPS, ...plants.map((p) => p.crop)])].sort().map((c) => ({ value: c, label: cropName(c) }));
  arr(data?.requests).forEach((q, i) => {
    const p = `requests.${q.id}`;
    const who = `Client ${i + 1}`;
    const state = { request: q.id };
    out.push(
      text('clients', `${p}.from`, `${who}: name`, 24, { state }),
      text('clients', `${p}.role`, `${who}: who they are`, 50, { state }),
      choice('clients', `${p}.avatar`, `${who}: picture`, CLIENT_AVATARS, { state }),
      long('clients', `${p}.text`, `${who}: message`, 260, { state, help: 'Name the crop in the first sentence, so the student knows which plant to look at.' }),
      long('clients', `${p}.history`, `${who}: field history`, 240, { state, required: false }),
      field('answer', 'clients', `${p}.@plant`, `${who}: the right plant`, {
        options: plantOptions, state,
        get: (d) => valueAt(d, p)?.answer?.plantId ?? null,
        set: (d, id) => {
          const r = valueAt(d, p);
          r.answer = { ...r.answer, plantId: id };
          r.requestMatch = { ...r.requestMatch, plantId: id };
        },
      }),
      field('answers', 'clients', `${p}.requestMatch.symptoms`, `${who}: symptoms the message describes`, {
        options: symptoms.map(symptomOption), state, help: 'Only one plant on the shelf may have all of these.',
      }),
    );
  });
  plants.forEach((plant) => {
    const v = plant.id;
    const p = `plants.${plant.id}`;
    const sick = plant.diagnosis?.status === 'sick';
    const clue = (tool) => (isObj(plant.tools) ? plant.tools[tool] : undefined);
    out.push(
      text(v, `${p}.tag`, 'Plant name', 24),
      choice(v, `${p}.crop`, 'Crop', crops),
      clinicPhotoField(v, plant, 'plant', 'Plant photo (cut-out)', { help: 'A picture of the whole plant with no background looks best on the shelf.' }),
    );
    if (plant.photos?.leaf || sick) out.push(clinicPhotoField(v, plant, 'leaf', 'Leaf photo', { state: { tool: 'scope' } }));
    if (clue('scope') !== undefined) out.push(long(v, `${p}.tools.scope`, 'What the leaf shows', 300, { state: { tool: 'scope' } }));
    if (plant.photos?.stem || clue('stem') !== undefined) out.push(clinicPhotoField(v, plant, 'stem', 'Stem and roots photo', { state: { tool: 'stem' } }));
    for (const [tool, label] of [['stem', 'What the stem and roots show'], ['microscope', 'What the microscope shows'], ['notes', 'Field notes']]) {
      const c = clue(tool);
      if (c === undefined) continue;
      const key = isObj(c) ? `${p}.tools.${tool}.text` : `${p}.tools.${tool}`;
      out.push(long(v, key, label, 300, { state: { tool } }));
    }
    if (sick) {
      out.push(
        field('answer', v, `${p}.diagnosis.disease`, 'Right disease or problem', { options: diseases.map(diseaseOption), state: { page: true } }),
        field('answer', v, `${p}.diagnosis.cause`, 'Cause', { options: CLINIC_CAUSES.map((c) => ({ value: c.id, label: c.name })), state: { page: true } }),
        field('answers', v, `${p}.diagnosis.symptoms`, 'Right symptoms', { options: symptoms.map(symptomOption), state: { page: true } }),
        text(v, `${p}.diagnosis.pathogen`, 'Name of the pathogen', 120, { required: false }),
      );
    }
    if (plant.why !== undefined || sick) out.push(long(v, `${p}.why`, 'Why (shown in the results)', 400, { required: sick, state: { result: true } }));
    if (plant.tip !== undefined || sick) out.push(long(v, `${p}.tip`, 'Tip (shown in the results)', 300, { required: false, state: { result: true } }));
    if (plant.lookFor !== undefined || sick) out.push(long(v, `${p}.lookFor`, 'What to look for next time', 300, { required: false, state: { result: true } }));
  });
  const approvedSymptoms = mergeTerms(terms?.symptoms, symptoms);
  const approvedDiseases = mergeTerms(terms?.diseases, diseases);
  const slot = (list, approved) => (i) => ({
    get: (d) => d?.[list]?.[i]?.id ?? null,
    set: (d, id, change) => {
      const term = change?.term ?? approved.find((t) => t.id === id) ?? arr(d[list]).find((t) => t.id === id);
      if (term) d[list][i] = copy(term);
    },
  });
  symptoms.forEach((s, i) => out.push(field('choice', 'lists', `symptomOptions.${i}`, `Symptom choice ${i + 1}`, { term: 'symptom', options: approvedSymptoms.map(symptomOption), ...slot('symptomOptions', approvedSymptoms)(i) })));
  diseases.forEach((s, i) => out.push(field('choice', 'lists', `diseaseOptions.${i}`, `Disease choice ${i + 1}`, { term: 'disease', options: approvedDiseases.map(diseaseOption), ...slot('diseaseOptions', approvedDiseases)(i) })));
  return out;
}
const mergeTerms = (approved, own) => {
  const seen = new Map();
  for (const t of [...arr(approved), ...arr(own)]) if (t?.id && !seen.has(t.id)) seen.set(t.id, t);
  return [...seen.values()].sort((a, b) => str(a.label ?? a.name).localeCompare(str(b.label ?? b.name)));
};

/** The crop in a client's description always follows the answer plant. */
function finishClinic(data) {
  for (const q of arr(data?.requests)) {
    const plant = arr(data.plants).find((p) => p.id === q?.answer?.plantId);
    if (isObj(q.requestMatch) && plant) q.requestMatch.crop = plant.crop;
  }
}

/** The shelf plants that fit what a client describes. */
export const plantsThatFit = (data, request) => {
  const m = request?.requestMatch ?? {};
  return arr(data?.plants).filter((p) => p.crop === m.crop && arr(m.symptoms).every((s) => arr(p.diagnosis?.symptoms).includes(s)));
};

function clinicProblems(data, { terms } = {}) {
  const out = [];
  const add = (key, message) => out.push({ key, message });
  const plants = arr(data?.plants);
  const names = (p) => str(p?.tag) || cropName(p?.crop);
  if (plants.length !== 4) add('plants', 'A level needs exactly 4 plants.');
  plants.forEach((p, i) => {
    const twin = plants.findIndex((x) => x.crop === p.crop);
    if (twin !== i) add(`plants.${p.id}.crop`, `${names(p)} and ${names(plants[twin])} are the same crop. Use 4 different crops.`);
    const tagTwin = plants.findIndex((x) => str(x.tag).trim().toLowerCase() === str(p.tag).trim().toLowerCase());
    if (str(p.tag).trim() && tagTwin !== i) add(`plants.${p.id}.tag`, 'Two plants have the same name.');
  });
  const used = new Map();
  arr(data?.requests).forEach((q, i) => {
    const key = `requests.${q.id}`;
    const who = str(q.from) || `Client ${i + 1}`;
    const plant = plants.find((p) => p.id === q?.answer?.plantId);
    if (!plant) return add(`${key}.@plant`, `Choose the right plant for ${who}.`);
    if (plant.diagnosis?.status !== 'sick') return add(`${key}.@plant`, `${who}'s plant must be a sick one. ${names(plant)} is healthy.`);
    if (used.has(plant.id)) add(`${key}.@plant`, `${who} and ${used.get(plant.id)} ask about the same plant.`);
    used.set(plant.id, who);
    const fit = plantsThatFit(data, q);
    if (arr(q.requestMatch?.symptoms).length && (fit.length !== 1 || fit[0].id !== plant.id)) {
      add(`${key}.requestMatch.symptoms`, fit.length > 1
        ? `${who}'s message fits more than one plant: ${fit.map(names).join(', ')}.`
        : `${who}'s message must fit ${names(plant)}. That plant does not have all of these symptoms.`);
    }
    return undefined;
  });
  const lists = [['symptomOptions', 'symptoms', 'symptom'], ['diseaseOptions', 'diseases', 'disease']];
  for (const [list, kind, word] of lists) {
    const ids = arr(data?.[list]).map((o) => o?.id);
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) add(`${list}.${i}`, `The same ${word} is in the list two times.`);
      if (terms?.[kind] && !terms[kind].some((t) => t.id === id)) add(`${list}.${i}`, `This ${word} is not in the approved list.`);
    });
  }
  return out;
}

// ── Module 3: Bug Lab ────────────────────────────────────────────────

const pestSrc = (photo) => (photo?.src ? photo.src : photo?.file ? `${PEST_PHOTO_BASE}${photo.file}` : null);

function pestPhotoField(view, path, label, name, rest = {}) {
  return field('photo', view, `${path}.photo`, label, {
    ...rest,
    get: (d) => {
      const v = valueAt(d, `${path}.photo`);
      const src = pestSrc(v);
      if (!src) return null;
      const c = v.credit;
      return {
        src, small: v.src ? v.small ?? null : `${PEST_PHOTO_BASE}thumbs/${v.file}`, width: num(v.width), height: num(v.height),
        alt: typeof v.alt === 'string' ? v.alt : name(d), credit: cleanCredit(c && { ...c, source: c.page || c.source }),
      };
    },
    set: (d, v) => {
      const old = valueAt(d, `${path}.photo`);
      const credit = v.credit ? { author: v.credit.author, licence: v.credit.licence, licenceUrl: v.credit.licenceUrl, page: v.credit.source } : null;
      if (pestSrc(old) === v.src) {
        old.alt = v.alt;
        const before = cleanCredit(old.credit && { ...old.credit, source: old.credit.page || old.credit.source });
        if (!same(before, v.credit)) old.credit = credit;
        return;
      }
      putAt(d, `${path}.photo`, { src: v.src, small: v.small ?? v.src, width: v.width, height: v.height, alt: v.alt, credit });
    },
  });
}

function pestFields(data) {
  const out = [...common(), text('intro', 'topic', 'Topic (top bar of the game)', 80)];
  const group = levelGroup(data);
  const species = arr(data?.speciesOptions);
  const speciesOptions = species.map((o) => ({ value: o.id, label: str(o.label) || o.id }));
  const results = Object.entries(isObj(data?.key?.results) ? data.key.results : {}).map(([id, r]) => ({ value: id, label: str(r?.label) || id }));
  const named = pestRules(data).species;
  arr(data?.specimens).forEach((s, i) => {
    const v = s.id;
    const p = `specimens.${s.id}`;
    const nameOf = (d) => `Specimen ${i + 1}, ${str(valueAt(d, `${p}.dex.common`)) || 'photo'}`.replace(/, photo$/, '');
    if (s.photo) out.push(pestPhotoField(v, p, 'Photo', nameOf, { help: 'After you change the photo, check that every circle still sits on its part.' }));
    arr(s.features).forEach((f) => {
      const q = `${p}.features.${f.id}`;
      const part = catLabel(f.cat, group) || cap(f.cat);
      if (f.hotspot) out.push(field('spot', v, `${q}.hotspot`, `${part}: circle on the photo`, {
        photo: `${p}.photo`, name: part, state: { spots: true },
        get: (d) => {
          const h = valueAt(d, `${q}.hotspot`);
          return h ? { x: num(h.x, 50), y: num(h.y, 50), r: num(h.r, 5) } : null;
        },
        set: (d, val) => putAt(d, `${q}.hotspot`, { ...valueAt(d, `${q}.hotspot`), ...val }),
      }));
      out.push(
        text(v, `${q}.title`, `${part}: name of the part`, 40, { state: { feature: f.id } }),
        long(v, `${q}.text`, `${part}: fact`, 200, { state: { feature: f.id } }),
      );
    });
    out.push(field('answer', v, `${p}.answer.kind`, 'Right answer of the key', { options: results, state: { key: true } }));
    if (named) {
      arr(s.speciesChoices).forEach((_, n) => out.push(field('choice', v, `${p}.speciesChoices.${n}`, `Name card ${n + 1}`, { options: speciesOptions, state: { names: true } })));
      out.push(field('answer', v, `${p}.answer.species`, 'Right name', {
        options: arr(s.speciesChoices).map((id) => speciesOptions.find((o) => o.value === id) ?? { value: id, label: id }), state: { names: true },
        mark: (id) => `${p}.speciesChoices.${arr(s.speciesChoices).indexOf(id)}`,
      }));
    }
    out.push(
      long(v, `${p}.why`, 'Why (shown after the answer)', 300, { state: { done: true } }),
      long(v, `${p}.tip`, 'Tip', 240, { required: false, state: { done: true } }),
    );
    if (isObj(s.dex)) {
      const dex = { state: { dex: true } };
      out.push(
        text(v, `${p}.dex.common`, 'Pest Dex: common name', 50, dex),
        text(v, `${p}.dex.scientific`, 'Pest Dex: scientific name', 60, { ...dex, required: false }),
        text(v, `${p}.dex.order`, 'Pest Dex: order', 60, { ...dex, required: false }),
        long(v, `${p}.dex.damage`, 'Pest Dex: damage', 160, { ...dex, required: false }),
      );
    }
  });
  const nodes = Object.entries(isObj(data?.key?.nodes) ? data.key.nodes : {});
  nodes.forEach(([id, n], i) => {
    const p = `key.nodes.${id}`;
    const state = { node: id };
    out.push(text('key', `${p}.q`, `Question ${i + 1}`, 110, { state }));
    arr(n?.options).forEach((o, k) => out.push(
      text('key', `${p}.options.${o.id}.label`, `Question ${i + 1}, answer ${k + 1}`, 80, { state }),
      long('key', `${p}.options.${o.id}.whyNot`, `Question ${i + 1}, answer ${k + 1}: shown when it is wrong`, 200, { state: { node: id, wrong: o.id } }),
    ));
  });
  Object.keys(isObj(data?.key?.results) ? data.key.results : {}).forEach((id, i) => out.push(
    text('key', `key.results.${id}.label`, `Result ${i + 1}: name`, 80, { state: { result: id } }),
    text('key', `key.results.${id}.note`, `Result ${i + 1}: short note`, 60, { required: false, state: { result: id } }),
  ));
  if (data?.key?.note !== undefined) out.push(text('key', 'key.note', 'Note above the questions', 90));
  if (named) species.forEach((o, i) => out.push(
    text('names', `speciesOptions.${o.id}.label`, `Pest name ${i + 1}`, 50, { state: { name: o.id } }),
    text('names', `speciesOptions.${o.id}.note`, `Pest name ${i + 1}: note`, 110, { required: false, state: { name: o.id } }),
  ));
  if (isObj(data?.defense)) {
    const trayName = (id) => str(arr(data.defense.tray).find((t) => t.id === id)?.label) || id;
    const tray = arr(data.defense.tray).map((t) => ({ value: t.id, label: str(t.label) || t.id }));
    out.push(long('field', 'defense.intro', 'Instruction above the field', 200));
    arr(data.defense.pests).forEach((p, i) => {
      const q = `defense.pests.${p.id}`;
      out.push(text('field', `${q}.label`, `Pest ${i + 1}: name`, 40));
      if (p.photo) out.push(pestPhotoField('field', q, `Pest ${i + 1}: photo`, (d) => str(valueAt(d, `${q}.label`))));
      out.push(field('answers', 'field', `${q}.accept`, `Pest ${i + 1}: right cards`, { options: tray }));
      if (typeof p.how === 'string') out.push(long('field', `${q}.how`, `Pest ${i + 1}: why it works`, 200, { state: { say: `${q}.how` } }));
      else if (isObj(p.how)) for (const id of Object.keys(p.how)) out.push(long('field', `${q}.how.${id}`, `Pest ${i + 1}: why ${trayName(id)} works`, 200, { state: { say: `${q}.how.${id}` } }));
    });
    arr(data.defense.tray).forEach((t, i) => {
      const q = `defense.tray.${t.id}`;
      out.push(text('field', `${q}.label`, `Card ${i + 1}: name`, 40));
      if (t.photo) out.push(pestPhotoField('field', q, `Card ${i + 1}: photo`, (d) => str(valueAt(d, `${q}.label`))));
      if (t.how !== undefined) out.push(long('field', `${q}.how`, `Card ${i + 1}: how it helps`, 200, { state: { say: `${q}.how` } }));
      out.push(long('field', `${q}.whyNot`, `Card ${i + 1}: shown when it is wrong`, 200, { state: { say: `${q}.whyNot` } }));
    });
  }
  return out;
}

/** How close two circles may be: their middles stay at least half of both radii apart. */
export const SPOT_GAP = 0.5;
export function spotProblem(spot, others = [], shape = 0.7) {
  if (!spot) return 'Put the circle on the photo.';
  const inside = spot.x - spot.r >= -0.5 * spot.r && spot.x + spot.r <= 100 + 0.5 * spot.r && spot.y >= 0 && spot.y <= 100;
  if (!inside || spot.x < 0 || spot.x > 100) return 'The circle is outside the photo.';
  const hit = others.find((o) => o && Math.hypot(o.x - spot.x, (o.y - spot.y) * shape) < SPOT_GAP * (o.r + spot.r));
  return hit ? `The circle covers another one${hit.name ? ` (${hit.name})` : ''}. Move them apart.` : '';
}

function pestProblems(data) {
  const out = [];
  const add = (key, message) => out.push({ key, message });
  const rules = pestRules(data);
  const group = levelGroup(data);
  arr(data?.specimens).forEach((s, i) => {
    const p = `specimens.${s.id}`;
    const spots = arr(s.features).filter((f) => f.hotspot).map((f) => ({ ...f.hotspot, id: f.id, name: catLabel(f.cat, group) }));
    const shape = s.photo?.width && s.photo?.height ? s.photo.height / s.photo.width : 0.7;
    spots.forEach((h, n) => {
      const bad = spotProblem(h, spots.slice(0, n), shape);
      if (bad) add(`${p}.features.${h.id}.hotspot`, `Specimen ${i + 1}, ${h.name}: ${bad.charAt(0).toLowerCase()}${bad.slice(1)}`);
    });
    if (!keyPath(data, s.answer?.kind)) add(`${p}.answer.kind`, `Specimen ${i + 1}: choose the right answer of the key.`);
    else {
      const cats = arr(s.features).map((f) => f.cat);
      const lost = neededCats(data, s).filter((c) => !cats.includes(c)).map((c) => catLabel(c, group).toLowerCase());
      if (lost.length) add(`${p}.answer.kind`, `Specimen ${i + 1}: this answer needs a question about the ${lost.join(' and the ')}, and the photo has no such part.`);
    }
    if (rules.species) {
      const cards = arr(s.speciesChoices);
      cards.forEach((c, n) => { if (cards.indexOf(c) !== n) add(`${p}.speciesChoices.${n}`, `Specimen ${i + 1}: two name cards are the same.`); });
      if (!cards.includes(s.answer?.species)) add(`${p}.answer.species`, `Specimen ${i + 1}: the right name must be on one of its cards.`);
    }
  });
  for (const [id, n] of Object.entries(isObj(data?.key?.nodes) ? data.key.nodes : {})) {
    const labels = arr(n?.options).map((o) => str(o.label).trim().toLowerCase());
    labels.forEach((l, k) => { if (l && labels.indexOf(l) !== k) add(`key.nodes.${id}.options.${n.options[k].id}.label`, 'Two answers of one question are the same.'); });
  }
  if (isObj(data?.defense)) {
    const used = new Set(arr(data.defense.pests).flatMap((p) => arr(p.accept)));
    if (arr(data.defense.tray).length && arr(data.defense.tray).every((t) => used.has(t.id))) {
      const last = arr(data.defense.pests).at(-1);
      add(`defense.pests.${last?.id}.accept`, 'At least one card must fit no pest.');
    }
  }
  if (!out.length) for (const message of validatePestScenario(data)) if (!/needs? (a|its|at least one accepted)/i.test(message)) add('specimens', message);
  return out;
}

// ── Module 4: label the plant ────────────────────────────────────────

function labellingFields(data) {
  const out = common();
  const sides = SIDES.map((s) => ({ value: s, label: SIDE_LABELS[s] ?? cap(s) }));
  arr(data?.rounds).forEach((r) => {
    const v = r.id;
    const p = `rounds.${r.id}`;
    out.push(
      text(v, `${p}.title`, 'Title of the photo', 60),
      long(v, `${p}.intro`, 'Description', 300, { required: false, state: { intro: true } }),
      field('photo', v, `${p}.photo`, 'Photo', {
        help: 'After you change the photo, drag every pin to its part.',
        get: (d) => {
          const x = valueAt(d, p);
          if (!x?.image) return null;
          return {
            src: x.image, small: x.imageSmall ?? null, width: num(x.width), height: num(x.height), alt: typeof x.alt === 'string' ? x.alt : str(x.title),
            credit: cleanCredit({ author: x.credit, licence: x.license, licenceUrl: x.licenseUrl, source: x.source }),
          };
        },
        set: (d, val) => {
          const x = valueAt(d, p);
          if (x.image !== val.src) {
            Object.assign(x, { image: val.src, width: val.width, height: val.height });
            if (val.small) x.imageSmall = val.small;
          }
          Object.assign(x, { alt: val.alt, credit: val.credit?.author ?? '', license: val.credit?.licence ?? '' });
          if (val.credit?.licenceUrl) x.licenseUrl = val.credit.licenceUrl; else delete x.licenseUrl;
          if (val.credit?.source) x.source = val.credit.source; else delete x.source;
        },
      }),
    );
    arr(r.labels).forEach((l, i) => {
      const q = `${p}.labels.${l.id}`;
      out.push(
        field('pin', v, `${q}.pin`, `Pin ${i + 1}: place on the photo`, {
          photo: `${p}.photo`, name: `Pin ${i + 1}`, number: i + 1,
          get: (d) => {
            const x = valueAt(d, q);
            return x ? { x: num(x.x, 50), y: num(x.y, 50) } : null;
          },
          set: (d, val) => Object.assign(valueAt(d, q), val),
        }),
        text(v, `${q}.text`, `Pin ${i + 1}: right label`, 40, { help: 'This text is the right answer for the pin.' }),
        long(v, `${q}.fact`, `Pin ${i + 1}: fact`, 240, { required: false, state: { facts: true } }),
        choice(v, `${q}.side`, `Pin ${i + 1}: where its box sits`, sides, { required: false, get: (d) => valueAt(d, q)?.side ?? 'auto' }),
      );
    });
    arr(r.decoys).forEach((x, i) => out.push(text(v, `${p}.decoys.${x.id}.text`, `Extra card ${i + 1} (fits no pin)`, 40)));
  });
  return out;
}

function labellingProblems(data) {
  const out = [];
  arr(data?.rounds).forEach((r, n) => {
    const p = `rounds.${r.id}`;
    const seen = new Map();
    const cards = [...arr(r.labels).map((l) => [`${p}.labels.${l.id}.text`, l.text]), ...arr(r.decoys).map((l) => [`${p}.decoys.${l.id}.text`, l.text])];
    for (const [key, value] of cards) {
      const t = str(value).trim().toLowerCase();
      if (!t) continue;
      if (seen.has(t)) out.push({ key, message: `Photo ${n + 1}: the card "${str(value).trim()}" is there two times. Every card must be different.` });
      seen.set(t, key);
    }
    arr(r.labels).forEach((l, i) => {
      if (!(l.x >= 0 && l.x <= 100 && l.y >= 0 && l.y <= 100)) out.push({ key: `${p}.labels.${l.id}.pin`, message: `Photo ${n + 1}, pin ${i + 1}: the pin is outside the photo.` });
      const near = arr(r.labels).slice(0, i).findIndex((o) => Math.hypot(o.x - l.x, o.y - l.y) < 3);
      if (near >= 0) out.push({ key: `${p}.labels.${l.id}.pin`, message: `Photo ${n + 1}: pins ${near + 1} and ${i + 1} are on the same place.` });
    });
  });
  return out;
}

// ── Module 5: IPM farm ───────────────────────────────────────────────

const farmControls = (data) => [...arr(data?.farm?.options), ...arr(data?.farm?.products)].filter((id) => CONTROL_TEXT[id] || PRODUCT_TEXT[id]);
const farmPests = (data) => [...new Set(arr(data?.farm?.plots).flatMap((p) => arr(p.pests).map((x) => x.id)))].filter((id) => PEST_TEXT[id]);
export const FARM_PEST_NAMES = Object.freeze({
  stemBorer: 'Rice stem borer', planthopper: 'Brown planthopper', snail: 'Golden apple snail', armyworm: 'Fall armyworm', efsb: 'Eggplant fruit and shoot borer', aphid: 'Aphids',
});

function farmFields(data) {
  const out = [...common(),
    long('result', 'explanation', 'Why it matters (shown after the season)', 1000),
  ];
  arr(data?.farm?.plots).forEach((p, i) => out.push(text('map', `farm.plots.${p.id}.name`, `Plot ${i + 1}: name`, 24, { state: { plot: p.id } })));
  const word = (view, kind, id, line, label, limit, read, state) => long(view, `farm.words.${kind}.${id}.${line}`, label, limit, { get: (d) => read(d, id)[line], state });
  for (const id of farmControls(data)) {
    const name = CONTROL_TEXT[id]?.name ?? cap(id);
    const state = { control: id };
    out.push(
      word('controls', 'controls', id, 'does', `${name}: what it does`, 130, controlWords, state),
      word('controls', 'controls', id, 'goodFor', `${name}: good for`, 110, controlWords, state),
      word('controls', 'controls', id, 'watch', `${name}: watch out`, 110, controlWords, state),
    );
  }
  for (const id of farmPests(data)) {
    const name = FARM_PEST_NAMES[id] ?? id;
    const state = { pest: id };
    out.push(
      word('pests', 'pests', id, 'what', `${name}: what it is`, 130, pestWords, state),
      word('pests', 'pests', id, 'eats', `${name}: what it eats`, 110, pestWords, state),
      word('pests', 'pests', id, 'signs', `${name}: signs to look for`, 150, pestWords, state),
    );
  }
  return out;
}

function farmProblems(data) {
  const names = arr(data?.farm?.plots).map((p) => str(p.name).trim().toLowerCase());
  return names.flatMap((n, i) => (n && names.indexOf(n) !== i ? [{ key: `farm.plots.${data.farm.plots[i].id}.name`, message: 'Two plots have the same name.' }] : []));
}

// ── The game table ───────────────────────────────────────────────────

const INTRO = { id: 'intro', label: 'Start screen' };
const GAMES = {
  'decision-making': {
    fields: decisionFields, problems: decisionProblems,
    views: (d) => [INTRO, ...arr(d?.scenarios).map((s, i) => ({ id: s.id, label: `Situation ${i + 1}` }))],
    locked: (d) => [['Situations', arr(d?.scenarios).length], ['Cards in each situation', arr(d?.scenarios?.[0]?.choices).length], ['Points of the cards', 'fixed'], ['Scenes and characters', 'fixed']],
  },
  'population-sim': {
    fields: populationFields, problems: () => [],
    views: () => [INTRO, { id: 'field', label: 'The field' }, { id: 'result', label: 'Result screen' }],
    locked: (d) => [['Days in the season', d?.sim?.days], ['Action line (ET)', d?.sim?.et], ['Damage line (EIL)', d?.sim?.eil], ['Money and costs', 'fixed'], ['Pest growth', 'fixed']],
  },
  'plant-clinic': {
    fields: clinicFields, problems: clinicProblems, finish: finishClinic,
    views: (d) => [INTRO, { id: 'clients', label: 'Clients' }, ...arr(d?.plants).map((p) => ({ id: p.id, label: str(p.tag) || cropName(p.crop) })), { id: 'lists', label: 'Answer lists' }],
    locked: (d) => [['Plants', arr(d?.plants).length], ['Clients', arr(d?.requests).length], ['Sick and healthy plants', 'fixed'], ['Tools', 'fixed'], ['Hints', d?.hintsPerLevel ?? 3], ['Symptom and disease choices', `${arr(d?.symptomOptions).length} and ${arr(d?.diseaseOptions).length}`]],
  },
  'pest-identification': {
    fields: pestFields, problems: pestProblems,
    views: (d) => [INTRO, ...arr(d?.specimens).map((s, i) => ({ id: s.id, label: `Specimen ${i + 1}` })), { id: 'key', label: 'Questions' },
      ...(pestRules(d).species ? [{ id: 'names', label: 'Pest names' }] : []), ...(isObj(d?.defense) ? [{ id: 'field', label: 'Field' }] : [])],
    locked: (d) => [['Specimens', arr(d?.specimens).length], ['Parts on each photo', 'fixed'], ['Order of the questions', 'fixed'], ['Timer', clock(timeLimitOf(d))], ['Speed bonus', 'fixed'], ['Tries', pestRules(d).triesPerSpecimen ?? 3]],
  },
  'photo-labelling': {
    fields: labellingFields, problems: labellingProblems,
    views: (d) => [INTRO, ...arr(d?.rounds).map((r, i) => ({ id: r.id, label: `Photo ${i + 1}` }))],
    locked: (d) => [['Photos', arr(d?.rounds).length], ['Pins on each photo', arr(d?.rounds).map((r) => arr(r.labels).length).join(', ')], ['Extra cards', arr(d?.rounds).map((r) => arr(r.decoys).length).join(', ')], ['Tries', labellingRules(d).triesPerRound], ['Hints', labellingRules(d).hintsPerRound]],
  },
  'ipm-farm': {
    fields: farmFields, problems: farmProblems,
    views: () => [INTRO, { id: 'map', label: 'Farm map' }, { id: 'controls', label: 'Controls' }, { id: 'pests', label: 'Pests' }, { id: 'result', label: 'Result screen' }],
    locked: (d) => [['Weeks', d?.farm?.weeks], ['Budget', `${d?.farm?.currency ?? ''}${num(d?.farm?.budget).toLocaleString('en-US')}`], ['Plots', arr(d?.farm?.plots).length], ['Tools and controls', 'fixed'], ['Goals and challenges', 'fixed'], ['Pictures (drawn by the game)', 'fixed']],
  },
};
const clock = (s) => `${Math.floor(num(s) / 60)}:${String(num(s) % 60).padStart(2, '0')}`;

export const isEditableGame = (gameType) => Boolean(GAMES[gameType]);

/** Locked for every level, whatever the game. */
const LOCKED_ALWAYS = [['Order and number of levels', 'fixed'], ['Pass mark', '70%'], ['Unlock rules', 'fixed'], ['Scoring', 'fixed']];

/**
 * The editable fields of a level as it is now (`data` with the changes in
 * it), its views (the screens of the editor) and its locked rules.
 */
export function describeContent(gameType, data, ctx = {}) {
  const g = GAMES[gameType];
  if (!g) return { views: [], fields: [], locked: [] };
  return {
    views: g.views(data),
    fields: g.fields(data, ctx),
    locked: [...g.locked(data), ...LOCKED_ALWAYS].map(([label, value]) => ({ label, value: String(value ?? 'fixed'), reason: LOCK_REASON })),
  };
}

const TAG = /<\s*\/?\s*[a-z!][^>]*>?/i;
// Letters and marks only: no control characters, no invisible direction marks.
// eslint-disable-next-line no-control-regex
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

function cleanText(value, f) {
  if (typeof value !== 'string') return { error: 'must be text.' };
  let v = value.replace(/\r\n?/g, '\n').replace(HIDDEN, '');
  v = f.kind === 'long' ? v.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : v.replace(/\s+/g, ' ');
  v = v.trim();
  if (TAG.test(v)) return { error: 'is plain text only. Take out the code between < and >.' };
  if (v.length > f.limit) return { error: `can have up to ${f.limit} characters.` };
  return { value: v };
}

const isLink = (v) => v === '' || /^https?:\/\/[^\s<>"']+$/i.test(v);

function cleanPhoto(value, f, base) {
  if (!isObj(value)) return { error: 'must be a photo.' };
  const own = f.get(base);
  const uploaded = MISSION_PICTURE_PATH.test(str(value.src)) && !str(value.src).includes('?');
  if (!uploaded && value.src !== own?.src) return { error: 'must be a photo uploaded here.' };
  const alt = cleanText(value.alt ?? '', { kind: 'text', limit: PHOTO_RULES.maxAlt });
  if (alt.error) return { error: `description ${alt.error}` };
  let credit = null;
  if (value.credit !== null && value.credit !== undefined) {
    if (!isObj(value.credit)) return { error: 'credit is not readable.' };
    const parts = {};
    for (const k of ['author', 'licence', 'licenceUrl', 'source']) {
      const c = cleanText(value.credit[k] ?? '', { kind: 'text', limit: k === 'licence' ? 60 : k === 'author' ? PHOTO_RULES.maxCredit : 400 });
      if (c.error) return { error: `credit ${c.error}` };
      parts[k] = c.value;
    }
    if (!isLink(parts.licenceUrl) || (value.src !== own?.src && !isLink(parts.source))) return { error: 'credit link must start with http:// or https://.' };
    credit = cleanCredit(parts);
  }
  return {
    value: uploaded
      ? { src: value.src, small: `${value.src}?size=small`, width: num(value.width), height: num(value.height), alt: alt.value, credit }
      : { ...own, alt: alt.value, credit },
  };
}

function cleanPlace(value, f) {
  if (!isObj(value)) return { error: 'needs a place on the photo.' };
  const out = {};
  for (const k of f.kind === 'spot' ? ['x', 'y', 'r'] : ['x', 'y']) {
    const v = value[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) return { error: 'needs a place on the photo.' };
    out[k] = round1(v);
  }
  if (out.x < 0 || out.x > 100 || out.y < 0 || out.y > 100) return { error: 'must be inside the photo.' };
  if (f.kind === 'spot' && (out.r < 1 || out.r > 30)) return { error: 'must have a size from 1 to 30.' };
  if (Object.keys(value).some((k) => !(k in out))) return { error: 'has a part that cannot be changed.' };
  return { value: out };
}

/** One value for one field: { value } (cleaned) or { error }. An empty text is allowed in a draft. */
export function cleanValue(f, value, base) {
  if (f.kind === 'text' || f.kind === 'long') return cleanText(value, f);
  if (f.kind === 'photo') return cleanPhoto(value, f, base);
  if (f.kind === 'spot' || f.kind === 'pin') return cleanPlace(value, f);
  const ids = new Set(arr(f.options).map((o) => o.value));
  if (f.kind === 'answers') {
    if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) return { error: 'must be a list.' };
    const list = [...new Set(value)];
    if (list.some((v) => !ids.has(v))) return { error: 'has a choice that is not in the list.' };
    return { value: arr(f.options).map((o) => o.value).filter((v) => list.includes(v)) };
  }
  if (typeof value !== 'string' || !ids.has(value)) return { error: 'must be one of the choices.' };
  return { value };
}

/**
 * The level with the changes on top of its default. Unknown keys and values
 * that no longer fit are skipped, so an old version can never break a level.
 */
export function applyChanges(gameType, base, changes, ctx = {}) {
  const list = arr(changes);
  if (!list.length || !GAMES[gameType]) return base;
  const data = copy(base);
  const byKey = new Map(list.filter((c) => isObj(c) && typeof c.key === 'string').map((c) => [c.key, c]));
  // In the order of the fields: the choice lists come first, so an answer can use a new choice.
  const order = (f) => (f.term ? 0 : f.kind === 'choice' ? 1 : 2);
  for (const f of describeContent(gameType, base, ctx).fields.slice().sort((a, b) => order(a) - order(b))) {
    const c = byKey.get(f.key);
    if (c) f.set(data, copy(c.value), c);
  }
  GAMES[gameType].finish?.(data);
  return data;
}

/**
 * Checks a list of changes from an editor. Returns { changes, errors }:
 * `changes` cleaned and without the ones equal to the default; `errors` lists
 * keys that are locked or unknown (code 'locked') and values that do not fit
 * (code 'invalid').
 */
export function cleanChanges(gameType, base, input, ctx = {}) {
  if (!Array.isArray(input)) return { changes: [], errors: [{ key: '', code: 'invalid', message: 'The changes must be a list.' }] };
  const errors = [];
  const seen = new Set();
  // A choice may be one that another change adds, so the fields are read from the level with all changes in it.
  const known = new Map(describeContent(gameType, base, ctx).fields.map((f) => [f.key, f]));
  const usable = input.filter((c) => isObj(c) && known.has(c.key));
  let now = base;
  try {
    now = applyChanges(gameType, base, usable.filter((c) => typeof c.value === 'string' || Array.isArray(c.value)), ctx);
  } catch {
    now = base;
  }
  const current = new Map(describeContent(gameType, now, ctx).fields.map((f) => [f.key, f]));
  const out = [];
  for (const c of input) {
    const key = isObj(c) ? str(c.key) : '';
    const f = current.get(key);
    if (!f) {
      errors.push({ key, code: 'locked', message: `"${key || 'This field'}" is set by the system. It cannot be changed here.` });
      continue;
    }
    if (seen.has(key)) {
      errors.push({ key, code: 'invalid', message: `"${key}" is in the list two times.` });
      continue;
    }
    seen.add(key);
    const r = cleanValue(f, c.value, base);
    if (r.error) {
      errors.push({ key, code: 'invalid', message: `${f.label} ${r.error}` });
      continue;
    }
    const before = known.get(key).get(base);
    if (same(r.value, before) || (f.kind === 'answers' && same([...r.value].sort(), [...arr(before)].sort()))) continue;
    out.push({ key, value: r.value });
  }
  return { changes: out, errors };
}

/** A problem with the XP reward, or ''. */
export function xpProblem(value) {
  const { min, max } = XP_REWARD_RANGE;
  if (typeof value !== 'number' || !Number.isInteger(value)) return 'The XP reward must be a whole number.';
  if (value < min || value > max) return `The XP reward must be from ${min} to ${max}.`;
  return '';
}

/** The sum of a module's rewards, and whether it is far from the default. */
export function xpTotals(levels) {
  const total = levels.reduce((n, l) => n + num(l.maxXP), 0);
  const normal = levels.reduce((n, l) => n + num(l.defaultXP), 0);
  return { total, normal, far: normal > 0 && Math.abs(total - normal) > normal * XP_TOTAL_WARN_SHARE };
}

const isEmpty = (f, v) => (f.kind === 'answers' ? arr(v).length === 0 : v === undefined || v === null || (typeof v === 'string' && !v.trim()));

/** The words for an empty required field. */
const emptyMessage = (f) => {
  if (f.kind === 'photo') return `${f.label}: add a photo.`;
  if (f.kind === 'answer' || f.kind === 'answers') return `${f.label}: choose the right answer.`;
  if (f.kind === 'choice') return `${f.label}: choose one.`;
  return `${f.label}: add text.`;
};

/**
 * What is still wrong with a level before it can be published:
 * [{ key, view, message }]. Empty means ready. `data` is the level with its
 * changes in it, `maxXP` its reward.
 */
export function contentProblems({ gameType, data, maxXP, base = data, ctx = {} }) {
  const g = GAMES[gameType];
  if (!g) return [{ key: '', view: 'intro', message: 'This game has no editor.' }];
  const { fields, views } = describeContent(gameType, data, ctx);
  const viewLabel = new Map(views.map((v) => [v.id, v.label]));
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const out = [];
  const add = (f, message) => out.push({ key: f.key, view: f.view, message: `${viewLabel.get(f.view) ?? ''}: ${message}` });
  for (const f of fields) {
    const v = f.get(data);
    if (isEmpty(f, v)) {
      if (f.required) add(f, emptyMessage(f));
      continue;
    }
    if ((f.kind === 'text' || f.kind === 'long') && v.length > f.limit) add(f, `${f.label} can have up to ${f.limit} characters.`);
    if (f.kind === 'photo') {
      if (!str(v.alt).trim()) add(f, `${f.label}: write a description of the photo.`);
      const isNew = v.src !== f.get(base)?.src;
      if (isNew && Math.max(num(v.width), num(v.height)) < PHOTO_RULES.blockBelow) add(f, `${f.label}: the photo is too small. The long side needs ${PHOTO_RULES.blockBelow} pixels or more.`);
    }
    if (['choice', 'answer'].includes(f.kind) && !arr(f.options).some((o) => o.value === v)) add(f, `${f.label}: the choice is no longer in the list. Choose again.`);
    if (f.kind === 'answers' && v.some((x) => !arr(f.options).some((o) => o.value === x))) add(f, `${f.label}: a choice is no longer in the list. Choose again.`);
  }
  const taken = new Set(out.map((p) => p.key));
  for (const p of g.problems(data, ctx)) {
    if (taken.has(p.key)) continue;
    const f = byKey.get(p.key);
    out.push({ key: p.key, view: f?.view ?? 'intro', message: p.message });
  }
  const bad = xpProblem(maxXP);
  if (bad) out.push({ key: '@xp', view: 'intro', message: bad });
  return out;
}

/** Every uploaded picture named in a list of changes: [key]. */
export const pictureKeysOf = (changes) => [...new Set(arr(changes).map((c) => MISSION_PICTURE_PATH.exec(str(c?.value?.src))?.[1]).filter(Boolean))];
