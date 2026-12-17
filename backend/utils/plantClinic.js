/**
 * Plant Clinic: the rules of the Module 2 investigation game (examine plants
 * in a greenhouse clinic with tools, keep a journal, diagnose each client's
 * plant), shared by the browser and the server.
 *
 * IDENTICAL COPIES live in backend/utils/plantClinic.js and
 * frontend/src/utils/plantClinic.js (a test compares them byte for byte).
 * No DOM, no imports: it runs unchanged in Node.
 *
 * A level's scenarioData holds the answer key (each plant's diagnosis, which
 * of its spots are real symptoms, the clue each tool gives, which plant each
 * client means). The key never reaches a student's browser:
 *
 *   - publicClinic() is what students receive with the mission: the plants'
 *     pictures (spots included, but not which are symptoms), the client
 *     requests and the answer lists, with no diagnosis and no clues;
 *   - applyToolUse() runs on the server for each tool use: it gives that tool's
 *     clue for that plant (or "Nothing unusual."), and the server counts the
 *     uses, so the limits cannot be skipped;
 *   - hintFor() picks a plant worth examining (the server records the hint);
 *   - submitClinicPage() checks and locks one journal page at a time (no
 *     verdict is returned before the level is finished);
 *   - checkClinicAnswers() refuses unfinished or malformed journals;
 *   - scoreClinic() scores the journal against the key and the server's own
 *     record of tool uses and hints; reviewClinic() explains it afterwards.
 *
 * The instructor's preview runs the same functions in the browser on the
 * unsaved draft (the instructor already sees the key there).
 *
 * Answers: { pages: { [plantId]: { status: 'healthy' | 'sick', symptoms: [id],
 *   cause, disease, request, marks: [{ x, y, zoom }], pinned: [tool] } } }
 *   (request 'none' = the student chose None; pinned = the tools whose clue is on the page)
 * Record (server): { uses: { [tool]: n }, seen: { [plantId:tool]: true }, hints, hinted: [plantId], spotHints: [plantId:spotId],
 *   pages: { [plantId]: page } }  (the pages submitted one by one, locked; see submitClinicPage)
 *
 * The four tools: scope (Closer Inspection, the zoom scope, unlimited),
 * stem (Stem & Roots), microscope (opt-in per level), and notes (Field
 * Notes: the field's history, unlimited). Uses of stem and microscope are
 * limited per level. The old Underside tool was removed: the server refuses
 * it, and its uses in older attempts are ignored.
 */

export const CLINIC_TOOLS = Object.freeze(['scope', 'stem', 'microscope', 'notes']);
/** Tools with no limit (they do not count against efficient tool use either). */
export const UNLIMITED_TOOLS = Object.freeze(['scope', 'notes']);
const limited = (t) => !UNLIMITED_TOOLS.includes(t);
// The image inspector zooms smoothly from 1x to 4x; a symptom's magnification is one of these.
export const ZOOM_STEPS = Object.freeze([1, 2, 3, 4]);

export const CLINIC_CAUSES = Object.freeze([
  { id: 'fungus', name: 'Fungus' },
  { id: 'oomycete', name: 'Oomycete (water mould)' },
  { id: 'bacterium', name: 'Bacterium' },
  { id: 'virus', name: 'Virus' },
  { id: 'nematode', name: 'Nematode' },
  { id: 'abiotic', name: 'Abiotic or environmental (not a living cause)' },
]);

export const CLINIC_DEFAULTS = Object.freeze({
  // Uses per level; the zoom scope is not limited.
  toolLimits: { stem: 3, microscope: 3 },
  hintPenalty: 5,
  hintsPerLevel: 3,
  wrongMarkPenalty: 2,
  wrongMarkCap: 10,
  // Plants with a page in the journal, at most.
  maxPages: 12,
  maxMarks: 30,
});

/** Points of a level (they add up to 100). */
export const CLINIC_POINTS = Object.freeze({ match: 15, cause: 10, disease: 20, status: 10, symptoms: 10, marks: 25, tools: 10 });

export const NEUTRAL_CLUE = 'Nothing unusual.';
const NEUTRAL = {
  scope: 'Use the zoom buttons to look closer. Some symptoms only show at high magnification.',
  stem: 'The cut stem is clean and green inside, and the roots are white and branching. Nothing unusual.',
  microscope: 'No fungal threads, spores, bacteria or worms under the microscope. Nothing unusual.',
  notes: 'No special history for this plant: normal weather, watering and care. Nothing unusual.',
};

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const str = (v) => (typeof v === 'string' ? v : '');

/** The level's rules with defaults filled in. */
export function clinicRules(data) {
  const d = CLINIC_DEFAULTS;
  const tools = isObj(data?.tools) ? data.tools : {};
  const limits = { ...d.toolLimits, ...(isObj(data?.toolLimits) ? data.toolLimits : {}) };
  const enabled = CLINIC_TOOLS.filter((t) => tools[t] !== false && (t !== 'microscope' || tools.microscope === true));
  const requests = arr(data?.requests);
  return {
    tools: enabled,
    limits: Object.fromEntries(enabled.filter(limited).map((t) => [t, clamp(Math.round(num(limits[t], 3)), 1, 12)])),
    // Tool uses that still earn full marks for working efficiently.
    toolPar: clamp(Math.round(num(data?.toolPar, requests.length * 3 + 2)), 1, 60),
    hintPenalty: clamp(num(data?.hintPenalty, d.hintPenalty), 0, 20),
    hintsPerLevel: clamp(Math.round(num(data?.hintsPerLevel, d.hintsPerLevel)), 0, 6),
    wrongMarkPenalty: clamp(num(data?.wrongMarkPenalty, d.wrongMarkPenalty), 0, 10),
    wrongMarkCap: d.wrongMarkCap,
  };
}

const plantsOf = (data) => arr(data?.plants).filter((p) => isObj(p) && typeof p.id === 'string');
const plantById = (data, id) => plantsOf(data).find((p) => p.id === id) ?? null;
const spotsOf = (plant) => arr(plant?.art?.spots).filter((s) => isObj(s) && typeof s.id === 'string');
const isSick = (plant) => plant?.diagnosis?.status === 'sick';
/** The art spots of a plant that are real symptoms (the others are harmless marks: decoys). */
const findingsOf = (plant) => arr(plant?.findings).filter((f) => isObj(f) && spotsOf(plant).some((s) => s.id === f.spot));
const spotMinZoom = (spot) => clamp(num(spot?.minZoom, 1), 1, 20);
/**
 * Hotspots: one forgiving region per symptom, an ellipse (rx, ry) or a circle
 * (r), in percent of the leaf photo. A tap counts within TAP_TOLERANCE of the
 * edge. MIN_HOTSPOT_RADIUS keeps every region at least a 48 px target on a
 * 360 px wide screen (the scope is about 300 px wide there).
 */
export const TAP_TOLERANCE = 3;
export const MIN_HOTSPOT_RADIUS = 8;
export const MAX_HOTSPOTS_PER_VIEW = 2;
const spotRadii = (spot) => {
  const r = num(spot?.r, 3);
  return [num(spot?.rx, r), num(spot?.ry, r)];
};
/** Whether a mark (x, y in percent) lands on a spot, with the tap tolerance. */
export function onSpot(spot, mark) {
  const [rx, ry] = spotRadii(spot);
  const dx = (mark.x - num(spot?.x, 50)) / (rx + TAP_TOLERANCE);
  const dy = (mark.y - num(spot?.y, 50)) / (ry + TAP_TOLERANCE);
  return dx * dx + dy * dy <= 1;
}

/**
 * Real plant photos. Files have opaque names (8 random hex digits) so a path
 * never tells the answer. The whole plant is public; a close-up (leaf, stem
 * or roots) is sent only with the clue of the tool that reveals it.
 */
export const CLINIC_PHOTO_PATH = /^\/images\/inspection\/module-2\/c\/[a-f0-9]{8}(-s)?\.webp$/;
export const CLINIC_PHOTO_VIEWS = Object.freeze(['plant', 'leaf', 'stem']);
const TOOL_VIEW = { scope: 'leaf', stem: 'stem' };
export function clinicPhoto(v) {
  if (!isObj(v) || !CLINIC_PHOTO_PATH.test(str(v.src))) return null;
  const out = { src: v.src, w: num(v.w, 0), h: num(v.h, 0) };
  if (CLINIC_PHOTO_PATH.test(str(v.small))) out.small = v.small;
  return out;
}
/** The whole-plant cut-out, with where its stem base sits (anchor, 0 to 1 of the picture) and its size in the pot. */
export function clinicPlantPhoto(plant) {
  const v = plant?.photos?.plant;
  const ph = clinicPhoto(v);
  if (!ph) return null;
  const a = arr(v.anchor);
  return { ...ph, anchor: [clamp(num(a[0], 0.5), 0, 1), clamp(num(a[1], 1), 0, 1)], scale: clamp(num(v.scale, 1), 0.4, 1.2), flip: Boolean(v.flip) };
}
/** Photo credits, shown only after the level (they name the source pages). */
export function clinicCredits(plant) {
  return arr(plant?.photos?.credits)
    .filter(isObj)
    .map((c) => ({ view: str(c.view), author: str(c.author), licence: str(c.licence), licenceUrl: str(c.licenceUrl), source: str(c.source) }));
}

/** What a student's browser receives: the scene, never the key. */
export function publicClinic(data) {
  const rules = clinicRules(data);
  return {
    title: data?.title,
    instructions: data?.instructions,
    topic: data?.topic,
    public: true,
    tools: rules.tools,
    limits: rules.limits,
    hintPenalty: rules.hintPenalty,
    hintsPerLevel: rules.hintsPerLevel,
    causes: CLINIC_CAUSES,
    symptomOptions: arr(data?.symptomOptions).map((o) => ({ id: str(o?.id), label: str(o?.label) })),
    diseaseOptions: arr(data?.diseaseOptions).map((o) => ({ id: str(o?.id), name: str(o?.name) })),
    // The request card's short field history is context the client tells everyone (not the answer).
    requests: arr(data?.requests).map((q) => ({ id: str(q?.id), from: str(q?.from), role: str(q?.role), avatar: str(q?.avatar), text: str(q?.text), history: str(q?.history) })),
    plants: plantsOf(data).map((p) => ({
      id: p.id,
      tag: str(p.tag),
      crop: str(p.crop),
      shelf: num(p.shelf, 0),
      art: {
        look: str(p.art?.look) || 'healthy',
        fruit: Boolean(p.art?.fruit),
        // A drawn leaf gets its spots (symptoms and harmless marks alike; which is which stays here).
        // A real leaf photo shows the symptoms itself, so its hotspot regions never leave the server.
        spots: clinicPhoto(p.photos?.leaf) ? [] : spotsOf(p).map((s) => ({ id: s.id, x: num(s.x, 50), y: num(s.y, 50), r: num(s.r, 3), ...(typeof s.rx === 'number' ? { rx: s.rx, ry: num(s.ry, s.rx) } : {}), look: str(s.look) || 'brown-spot', minZoom: spotMinZoom(s) })),
      },
      ...(clinicPlantPhoto(p) ? { plantPhoto: clinicPlantPhoto(p) } : {}),
      // Only that a leaf photo exists (every plant of a level has one); the file comes with the hand lens clue.
      ...(clinicPhoto(p.photos?.leaf) ? { leafPhoto: true } : {}),
      ...(isObj(p.photo) && p.photo.base ? { photo: { base: str(p.photo.base), reveal: str(p.photo.reveal) || str(p.photo.base) } } : {}),
    })),
  };
}

const NEUTRAL_VISUAL = { stem: 'healthy', microscope: 'empty' };

/**
 * The clue a tool gives for a plant: { text, visual, image? }. Tools a plant
 * does not list give the neutral message.
 */
export function toolClue(data, plantId, tool) {
  const plant = plantById(data, plantId);
  if (!plant || !CLINIC_TOOLS.includes(tool)) return null;
  const own = isObj(plant.tools) ? plant.tools[tool] : null;
  const clue = typeof own === 'string' ? { text: own } : isObj(own) ? own : null;
  const photo = TOOL_VIEW[tool] ? clinicPhoto(plant.photos?.[TOOL_VIEW[tool]]) : null;
  return {
    text: str(clue?.text) || NEUTRAL[tool] || NEUTRAL_CLUE,
    visual: str(clue?.visual) || NEUTRAL_VISUAL[tool] || null,
    ...(clue?.image ? { image: str(clue.image) } : {}),
    ...(photo ? { photo } : {}),
    neutral: !clue,
  };
}

/**
 * One tool use, on the record: repeated uses of the same tool on the same
 * plant are free; a new one needs a use left. Returns { ok, clue, record,
 * left } or { ok: false, error }.
 */
export function applyToolUse(data, record, plantId, tool) {
  const rules = clinicRules(data);
  if (!plantById(data, plantId)) return { ok: false, error: 'Unknown plant.' };
  if (!rules.tools.includes(tool)) return { ok: false, error: 'That tool is not available in this level.' };
  const rec = { uses: { ...(record?.uses ?? {}) }, seen: { ...(record?.seen ?? {}) }, hints: record?.hints ?? 0, hinted: [...(record?.hinted ?? [])] };
  const key = `${plantId}:${tool}`;
  const left = (t) => (limited(t) ? Math.max(0, rules.limits[t] - (rec.uses[t] ?? 0)) : null);
  if (!rec.seen[key]) {
    if (limited(tool) && left(tool) <= 0) return { ok: false, error: 'No uses of this tool left in this level.', code: 'tool_limit' };
    rec.seen[key] = true;
    rec.uses[tool] = (rec.uses[tool] ?? 0) + 1;
  }
  return { ok: true, clue: toolClue(data, plantId, tool), record: rec, left: Object.fromEntries(rules.tools.filter(limited).map((t) => [t, left(t)])) };
}

/** A plant worth examining: a client's plant not looked at yet (then any sick one). */
export function hintFor(data, record) {
  const seenPlant = (id) => Object.keys(record?.seen ?? {}).some((k) => k.startsWith(`${id}:`));
  const hinted = new Set(record?.hinted ?? []);
  const wanted = arr(data?.requests).map((q) => q?.answer?.plantId).filter((id) => plantById(data, id));
  const sick = plantsOf(data).filter(isSick).map((p) => p.id);
  const order = [...wanted.filter((id) => !seenPlant(id) && !hinted.has(id)), ...wanted.filter((id) => !hinted.has(id)), ...sick.filter((id) => !hinted.has(id))];
  const plantId = order[0] ?? null;
  if (!plantId) return null;
  const plant = plantById(data, plantId);
  return { plantId, text: `Take a closer look at ${plant.tag || 'this plant'}.` };
}

const cleanMarks = (marks) => arr(marks)
  .filter((m) => isObj(m) && Number.isFinite(Number(m.x)) && Number.isFinite(Number(m.y)))
  .slice(0, CLINIC_DEFAULTS.maxMarks)
  .map((m) => ({ x: Number(m.x), y: Number(m.y), zoom: Number.isFinite(Number(m.zoom)) ? clamp(Math.round(Number(m.zoom) * 10) / 10, 1, 20) : 1 }));

/**
 * One circle on a leaf, checked for the inspector's friendly feedback:
 * 'found' (on a symptom, at its zoom or closer), 'closer' (on a symptom, zoom
 * in more) or 'miss'. Only after Closer Inspection was used on that plant.
 * It changes nothing: the page is still scored from its marks as before.
 */
export function checkClinicMark(data, record, plantId, mark) {
  const plant = plantById(data, String(plantId ?? ''));
  if (!plant) return { ok: false, error: 'This plant is not in the level.' };
  if (!record?.seen?.[`${plant.id}:scope`]) return { ok: false, error: 'Use Closer Inspection on this plant first.' };
  const m = cleanMarks([mark])[0];
  if (!m) return { ok: false, error: 'That mark is not on the leaf.' };
  const on = spotsOf(plant).filter((s) => onSpot(s, m));
  if (on.some((s) => m.zoom >= spotMinZoom(s) - 0.01)) return { ok: true, result: 'found' };
  return { ok: true, result: on.length ? 'closer' : 'miss' };
}

/**
 * A spot hint for one plant's leaf: where to look (the next symptom not
 * hinted yet), or no spot when the leaf shows none. It is one of the level's
 * hints, with the same cost as the plant hint. Only after Closer Inspection.
 */
export function spotHintFor(data, record, plantId) {
  const plant = plantById(data, String(plantId ?? ''));
  if (!plant) return { ok: false, error: 'This plant is not in the level.' };
  if (!record?.seen?.[`${plant.id}:scope`]) return { ok: false, error: 'Use Closer Inspection on this plant first.' };
  const spots = spotsOf(plant);
  if (!spots.length) return { ok: true, key: `${plant.id}:none`, spot: null, text: 'Look all over the leaf. Not every leaf has a sick spot.' };
  const done = new Set(record?.spotHints ?? []);
  const s = spots.find((x) => !done.has(`${plant.id}:${x.id}`)) ?? spots[0];
  const r = Math.max(num(s.rx, num(s.r, 8)), num(s.ry, num(s.r, 8)));
  return { ok: true, key: `${plant.id}:${s.id}`, spot: { x: num(s.x, 50), y: num(s.y, 50), r, zoom: spotMinZoom(s) }, text: spotMinZoom(s) > 1 ? 'Look here, and zoom in close.' : 'Look here.' };
}

/**
 * Refuses journals that are not finished or not well formed: every client
 * request answered by exactly one page, each with a status, a cause and a
 * disease; only this level's plants and answer ids.
 */
export function checkClinicAnswers(data, answers) {
  if (!isObj(answers) || !isObj(answers.pages)) return { ok: false, error: 'The journal is missing.' };
  const pages = Object.entries(answers.pages);
  if (pages.length > CLINIC_DEFAULTS.maxPages) return { ok: false, error: 'Too many journal pages.' };
  const causes = new Set(CLINIC_CAUSES.map((c) => c.id));
  const diseases = new Set(arr(data?.diseaseOptions).map((o) => o?.id));
  const symptoms = new Set(arr(data?.symptomOptions).map((o) => o?.id));
  const requests = new Set(arr(data?.requests).map((q) => q?.id));
  const claimed = new Map();
  for (const [plantId, page] of pages) {
    if (!plantById(data, plantId)) return { ok: false, error: 'A journal page is about a plant that is not in this level.' };
    if (!isObj(page)) return { ok: false, error: 'A journal page is not readable.' };
    if (page.status !== undefined && page.status !== null && page.status !== 'healthy' && page.status !== 'sick') return { ok: false, error: 'Unknown status.' };
    if (page.cause && !causes.has(page.cause)) return { ok: false, error: 'Unknown cause.' };
    if (page.disease && page.disease !== 'none' && !diseases.has(page.disease)) return { ok: false, error: 'Unknown disease.' };
    if (page.symptoms !== undefined && (!Array.isArray(page.symptoms) || page.symptoms.some((s) => !symptoms.has(s)))) return { ok: false, error: 'Unknown symptom.' };
    if (page.marks !== undefined && !Array.isArray(page.marks)) return { ok: false, error: 'The marks are not readable.' };
    if (page.request && page.request !== NO_REQUEST) {
      if (!requests.has(page.request)) return { ok: false, error: 'Unknown client request.' };
      if (claimed.has(page.request)) return { ok: false, error: 'Two pages answer the same client request.' };
      claimed.set(page.request, plantId);
      if (!page.status || (page.status === 'sick' && (!page.cause || !page.disease))) return { ok: false, error: 'Finish every page that answers a client: Healthy or Sick, and for a sick plant the cause and disease.', code: 'unfinished' };
    }
  }
  const missing = [...requests].filter((id) => !claimed.has(id));
  if (missing.length) return { ok: false, error: 'Answer every client request before submitting.', code: 'unfinished' };
  return { ok: true };
}

/** The value a page holds when the student chose "None" in "Match to client request". */
export const NO_REQUEST = 'none';

/**
 * What a journal page still needs before it can be submitted ([] when it is
 * ready). Every page needs Healthy or Sick and a choice in "Match to client
 * request" (a client, or None for a plant no client asked about: extra
 * practice). A sick page also needs the symptoms, the likely cause and the
 * disease. (A client can bring a plant that turns out to be healthy, so a
 * Healthy page can answer a client too.)
 */
export function pageMissing(page) {
  if (page?.status !== 'healthy' && page?.status !== 'sick') return ['Healthy or Sick'];
  const missing = [];
  if (page.status === 'sick') {
    if (!arr(page.symptoms).length) missing.push('the symptoms');
    if (!page.cause) missing.push('the likely cause');
    if (!page.disease || page.disease === 'none') missing.push('the disease');
  }
  if (typeof page.request !== 'string' || !page.request) missing.push('the client match (a client, or None if no client asked about this plant)');
  return missing;
}

/** The version of the stored page format: pages stored before it had no client match on a Healthy page. */
export const PAGE_FORMAT = 2;

/** A page as the server stores and scores it: only the fields of its status, its client (any status), and the tools whose clue was pinned. */
export function cleanPage(page) {
  const sick = page?.status === 'sick';
  return {
    status: page?.status,
    symptoms: sick ? [...new Set(arr(page.symptoms).map(String))] : [],
    cause: sick ? str(page.cause) || null : null,
    disease: sick ? str(page.disease) || null : 'none',
    request: page?.request && page.request !== NO_REQUEST ? str(page.request) : null,
    marks: cleanMarks(page?.marks),
    pinned: [...new Set(arr(page?.pinned).map(String))].filter((t) => CLINIC_TOOLS.includes(t)),
    ver: PAGE_FORMAT,
  };
}

/** The submitted (locked) pages in a server record. */
export const submittedPages = (record) => (isObj(record?.pages) ? record.pages : {});

/** Two stored pages are the same answer when everything but the format version matches. */
const samePage = (a, b) => {
  const strip = ({ ver: _v, amended: _a, ...rest } = {}) => rest;
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
};

/**
 * A Healthy page stored before Healthy pages could answer a client: it has no
 * client match and no format version. Its match may be added once (nothing
 * else changes), so such an attempt can still be completed.
 */
export const legacyUnmatched = (pg) => isObj(pg) && !pg.ver && pg.status === 'healthy' && !pg.request;

/**
 * THE rule for client requests, shared by the browser and the server: a
 * request is answered when ONE submitted page is matched to it, whatever that
 * page says (Healthy or Sick, right or wrong). Pages matched to no client are
 * extra practice and do not count. `pages` are the submitted pages only.
 * Returns { answered: { requestId: plantId }, count, total, done }.
 */
export function clinicProgress(data, pages) {
  const answered = {};
  for (const [plantId, pg] of Object.entries(isObj(pages) ? pages : {})) {
    const req = isObj(pg) && pg.request && pg.request !== NO_REQUEST ? pg.request : null;
    if (req && !(req in answered) && arr(data?.requests).some((q) => q?.id === req)) answered[req] = plantId;
  }
  const total = arr(data?.requests).length;
  const count = Object.keys(answered).length;
  return { answered, count, total, done: total > 0 && count === total };
}

/**
 * One journal page submitted and locked (POST …/clinic/page), checked against
 * the level and the server's record. Submitting the same page again changes
 * nothing; a different page for a locked plant, a second page for the same
 * client, unknown ids, or a clue "pinned" from a tool never used on that plant
 * are refused. The one exception: a Healthy page stored before Healthy pages
 * could answer a client may get its client match added. Nothing about
 * correctness is returned.
 * Returns { ok, record, page, repeat, amended } or { ok: false, error, code }.
 */
export function submitClinicPage(data, record, plantId, page) {
  const fail = (error, code = 'page_invalid') => ({ ok: false, error, code });
  if (!plantById(data, plantId)) return fail('A journal page is about a plant that is not in this level.');
  if (!isObj(page)) return fail('The journal page is not readable.');
  if (page.status !== 'healthy' && page.status !== 'sick') return fail('Choose Healthy or Sick first.', 'page_unfinished');
  const missing = pageMissing(page);
  if (missing.length) return fail(`Finish the page first: ${missing.join(', ')}.`, 'page_unfinished');
  if (page.status === 'sick') {
    if (!CLINIC_CAUSES.some((c) => c.id === page.cause)) return fail('Unknown cause.');
    if (!arr(data?.diseaseOptions).some((o) => o?.id === page.disease)) return fail('Unknown disease.');
    const symptoms = new Set(arr(data?.symptomOptions).map((o) => o?.id));
    if (!Array.isArray(page.symptoms) || page.symptoms.some((s) => !symptoms.has(s))) return fail('Unknown symptom.');
  }
  if (page.request !== NO_REQUEST && !arr(data?.requests).some((q) => q?.id === page.request)) return fail('Unknown client request.');
  if (page.marks !== undefined && !Array.isArray(page.marks)) return fail('The marks are not readable.');
  if (page.pinned !== undefined && (!Array.isArray(page.pinned) || page.pinned.some((t) => !CLINIC_TOOLS.includes(t)))) return fail('Unknown tool.');
  // Evidence must be real: a pinned clue comes from a tool the server answered for this plant.
  const seen = isObj(record?.seen) ? record.seen : {};
  if (arr(page.pinned).some((t) => !seen[`${plantId}:${t}`])) return fail('A clue was pinned from a tool that was not used on this plant.', 'page_tampered');
  const clean = cleanPage(page);
  const done = submittedPages(record);
  const taken = (req) => Object.entries(done).some(([id, pg]) => id !== plantId && pg?.request === req);
  if (done[plantId]) {
    if (samePage(done[plantId], clean)) return { ok: true, repeat: true, record, page: done[plantId] };
    // An older Healthy page with no client: only its client match may be added.
    if (legacyUnmatched(done[plantId]) && clean.request && samePage({ ...done[plantId], request: clean.request }, clean)) {
      if (taken(clean.request)) return fail('That client already has a submitted diagnosis.', 'request_taken');
      const amended = { ...clean, amended: true };
      return { ok: true, repeat: false, amended: true, page: amended, record: { ...record, pages: { ...done, [plantId]: amended } } };
    }
    return fail('This page was already submitted and cannot be changed.', 'page_locked');
  }
  if (clean.request && taken(clean.request)) return fail('That client already has a submitted diagnosis.', 'request_taken');
  if (Object.keys(done).length >= CLINIC_DEFAULTS.maxPages) return fail('Too many journal pages.');
  return { ok: true, repeat: false, page: clean, record: { ...record, pages: { ...done, [plantId]: clean } } };
}

/** Whether every client request has a submitted page (the level can be finished): clinicProgress(...).done. */
export function clinicReady(data, record) {
  return clinicProgress(data, submittedPages(record)).done;
}

/** Which real symptoms of a plant the marks found (inside the spot, at or above its magnification). */
function markedFindings(plant, marks) {
  const real = findingsOf(plant);
  const spots = spotsOf(plant);
  const hit = (spot, m) => Boolean(spot) && onSpot(spot, m) && m.zoom >= spotMinZoom(spot) - 0.01;
  const found = real.filter((f) => marks.some((m) => hit(spots.find((s) => s.id === f.spot), m))).map((f) => f.spot);
  const wrong = marks.filter((m) => !real.some((f) => hit(spots.find((s) => s.id === f.spot), m))).length;
  return { found, wrong, required: real.filter((f) => f.required !== false).map((f) => f.spot) };
}

const jaccard = (a, b) => {
  const A = new Set(a);
  const B = new Set(b);
  const union = new Set([...A, ...B]).size;
  if (!union) return 1;
  return [...A].filter((x) => B.has(x)).length / union;
};

/**
 * The level's score from the journal and the server's record (tool uses and
 * hints come from the record, never from the browser). Marks count only on
 * plants that were put under the zoom scope.
 */
export function scoreClinic(data, answers, record) {
  const rules = clinicRules(data);
  const P = CLINIC_POINTS;
  const pages = isObj(answers?.pages) ? answers.pages : {};
  const rec = isObj(record) ? record : {};
  const scoped = (id) => Boolean(rec.seen?.[`${id}:scope`]);
  const requests = arr(data?.requests);
  const reqResults = requests.map((q) => {
    const want = plantById(data, q?.answer?.plantId);
    const pickedId = Object.keys(pages).find((id) => pages[id]?.request === q.id) ?? null;
    const page = pickedId ? pages[pickedId] : {};
    // The cause and disease are judged for the plant the student matched (diagnosing the wrong plant earns nothing).
    const picked = pickedId ? plantById(data, pickedId) : null;
    const truth = picked && isSick(picked) ? picked.diagnosis : null;
    return {
      requestId: q.id,
      plantId: pickedId,
      rightPlantId: want?.id ?? null,
      match: Boolean(want && pickedId === want.id),
      cause: Boolean(truth && page.cause === truth.cause),
      disease: Boolean(truth && page.disease === truth.disease),
    };
  });
  const n = Math.max(1, requests.length);
  const requestPoints = reqResults.reduce((s, r) => s + (r.match ? P.match : 0) + (r.cause ? P.cause : 0) + (r.disease ? P.disease : 0), 0) / n;

  const written = Object.entries(pages).filter(([id, pg]) => plantById(data, id) && (pg?.status === 'healthy' || pg?.status === 'sick'));
  const statusRight = written.filter(([id, pg]) => pg.status === (plantById(data, id).diagnosis?.status ?? 'healthy')).length;
  const statusPoints = written.length ? (P.status * statusRight) / written.length : 0;

  const clientPlants = requests.map((q) => plantById(data, q?.answer?.plantId)).filter(Boolean);
  const symptomScores = clientPlants.map((p) => jaccard(arr(pages[p.id]?.symptoms), arr(p.diagnosis?.symptoms)));
  const symptomPoints = symptomScores.length ? (P.symptoms * symptomScores.reduce((a, b) => a + b, 0)) / symptomScores.length : 0;

  let required = 0;
  let found = 0;
  let wrong = 0;
  const marksByPlant = {};
  for (const [id, pg] of Object.entries(pages)) {
    const plant = plantById(data, id);
    if (!plant) continue;
    const marks = scoped(id) ? cleanMarks(pg?.marks) : [];
    const m = markedFindings(plant, marks);
    marksByPlant[id] = m;
    wrong += m.wrong;
  }
  for (const p of clientPlants) {
    const m = marksByPlant[p.id] ?? markedFindings(p, []);
    required += m.required.length;
    found += m.required.filter((s) => m.found.includes(s)).length;
  }
  const markPoints = required ? (P.marks * found) / required : P.marks;
  const wrongPenalty = Math.min(rules.wrongMarkCap, wrong * rules.wrongMarkPenalty);

  const toolUses = Object.entries(rec.uses ?? {}).filter(([t]) => limited(t)).reduce((s, [, v]) => s + (Number(v) || 0), 0);
  const toolPoints = clamp(P.tools - Math.max(0, toolUses - rules.toolPar) * 2, 0, P.tools);
  const hints = clamp(Math.round(Number(rec.hints) || 0), 0, 20);
  const hintPenalty = hints * rules.hintPenalty;

  const raw = requestPoints + statusPoints + symptomPoints + markPoints + toolPoints - wrongPenalty - hintPenalty;
  const score = clamp(Math.round(raw), 0, 100);
  const review = reviewClinic(data, answers, marksByPlant);
  const points = clinicPoints({ data, pages, reqResults, written, clientPlants, symptomScores, marksByPlant, required, markPoints, toolPoints, toolUses, toolPar: rules.toolPar, wrongPenalty, wrongMarkPenalty: rules.wrongMarkPenalty, hints, hintPenalty, raw, score, review });
  return {
    score,
    breakdown: {
      clinic: true,
      requests: reqResults,
      parts: {
        requests: Math.round(requestPoints),
        status: Math.round(statusPoints),
        symptoms: Math.round(symptomPoints),
        marks: Math.round(markPoints),
        tools: Math.round(toolPoints),
        wrongMarks: -wrongPenalty,
        hints: -hintPenalty,
      },
      marks: { found, required, wrong },
      toolUses,
      toolPar: rules.toolPar,
      hints,
      review,
      fields: fieldTotals(review),
      points,
    },
  };
}

/**
 * Whole numbers that add up to `total` from exact shares (largest remainder):
 * each value is rounded down, then the largest fractions get one more. A share
 * of exactly 0 never receives a point.
 */
export function apportion(values, total) {
  const exact = values.map((v) => Math.max(0, Number(v) || 0));
  const out = exact.map((v) => Math.floor(v + 1e-9));
  let rest = Math.round(total) - out.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => [v - Math.floor(v + 1e-9), i]).filter(([fr]) => fr > 1e-9).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < order.length && rest > 0; k += 1, rest -= 1) out[order[k][1]] += 1;
  for (let k = order.length - 1; k >= 0 && rest < 0; k -= 1) if (out[order[k][1]] > 0) { out[order[k][1]] -= 1; rest += 1; }
  return out;
}

/**
 * Where the level's points came from, plant by plant (display only: the same
 * numbers as scoreClinic, no new weights). Every part is a whole number and
 * all parts add up exactly to the score:
 *   - per page: the Healthy or Sick call, and for the page answering a client
 *     the client match, likely cause and disease name (that client's share);
 *   - per client plant: the symptoms ticked, and each hidden symptom circled
 *     (found: its share of the circling points; missed: 0);
 *   - per page: circles on healthy tissue (a small penalty, capped per level);
 *   - for the whole level: using the tools efficiently, and hints.
 */
function clinicPoints(x) {
  const P = CLINIC_POINTS;
  const n = Math.max(1, arr(x.data?.requests).length);
  const items = []; // positive parts: { row, id, label, exact, max, right }
  const symptomLines = []; // the same, for each hidden symptom
  const rowOf = new Map();
  const row = (plantId) => {
    if (!rowOf.has(plantId)) rowOf.set(plantId, { plantId, items: [], symptoms: [], wrongMarks: { count: 0, penalty: 0 } });
    return rowOf.get(plantId);
  };
  for (const r of x.review) row(r.plantId);
  const writtenShare = x.written.length ? P.status / x.written.length : 0;
  for (const [id, pg] of x.written) {
    const right = pg.status === (plantById(x.data, id)?.diagnosis?.status ?? 'healthy');
    items.push({ row: id, id: 'status', label: 'Healthy or Sick call', exact: right ? writtenShare : 0, max: writtenShare, right });
  }
  x.clientPlants.forEach((p, i) => {
    const share = P.symptoms / Math.max(1, x.clientPlants.length);
    const j = x.symptomScores[i] ?? 0;
    items.push({ row: p.id, id: 'symptoms', label: 'Symptoms ticked', exact: share * j, max: share, right: j === 1 });
  });
  for (const r of x.reqResults) {
    const at = r.plantId ?? r.rightPlantId;
    if (!at) continue;
    items.push({ row: at, id: 'cause', label: 'Likely cause', exact: r.cause ? P.cause / n : 0, max: P.cause / n, right: r.cause });
    items.push({ row: at, id: 'disease', label: 'Disease name', exact: r.disease ? P.disease / n : 0, max: P.disease / n, right: r.disease });
    items.push({ row: at, id: 'match', label: 'Client match', exact: r.match ? P.match / n : 0, max: P.match / n, right: r.match });
  }
  const perSymptom = x.required ? P.marks / x.required : 0;
  for (const p of x.clientPlants) {
    const m = x.marksByPlant[p.id] ?? markedFindings(p, []);
    for (const fd of findingsOf(p)) {
      const req = m.required.includes(fd.spot);
      const found = m.found.includes(fd.spot);
      symptomLines.push({ row: p.id, spot: fd.spot, name: str(fd.name), exact: req && found ? perSymptom : 0, max: req ? perSymptom : 0, found, required: req });
    }
  }
  // Whole numbers: the earned parts add up to the score (before its floor at 0); the possible parts to 100.
  const level = { tools: { earned: x.toolPoints, possible: P.tools, uses: x.toolUses, par: x.toolPar }, hints: { count: x.hints, penalty: x.hintPenalty }, wrongMarks: { penalty: x.wrongPenalty }, marksFlat: x.required ? 0 : x.markPoints };
  const all = [...items, ...symptomLines];
  const target = Math.round(x.raw) - x.toolPoints - level.marksFlat + x.wrongPenalty + x.hintPenalty;
  const earned = apportion(all.map((it) => it.exact), target);
  const possibleTotal = 100 - P.tools - level.marksFlat;
  // Possible points: never below what was earned, and still adding up to the total (a point taken back from a part with room).
  const possible = apportion(all.map((it) => it.max), possibleTotal).map((v, i) => Math.max(v, earned[i]));
  for (let excess = possible.reduce((a, b) => a + b, 0) - possibleTotal; excess > 0; excess -= 1) {
    let at = -1;
    possible.forEach((v, i) => {
      if (v > earned[i] && (at < 0 || v - all[i].max > possible[at] - all[at].max)) at = i;
    });
    if (at < 0) break;
    possible[at] -= 1;
  }
  all.forEach((it, i) => {
    const entry = { id: it.id, label: it.label, earned: earned[i], possible: possible[i], right: it.right };
    if ('spot' in it) row(it.row).symptoms.push({ spot: it.spot, name: it.name, found: it.found, required: it.required, earned: earned[i], possible: possible[i] });
    else row(it.row).items.push(entry);
  });
  // Circles on healthy tissue: each page's share of the (capped) penalty.
  const wrongIds = Object.keys(x.marksByPlant).filter((id) => x.marksByPlant[id].wrong > 0);
  const penalties = apportion(wrongIds.map((id) => (x.wrongPenalty * x.marksByPlant[id].wrong) / Math.max(1, wrongIds.reduce((s, k) => s + x.marksByPlant[k].wrong, 0))), x.wrongPenalty);
  wrongIds.forEach((id, i) => { row(id).wrongMarks = { count: x.marksByPlant[id].wrong, penalty: penalties[i] }; });
  const ORDER = ['status', 'symptoms', 'cause', 'disease', 'match'];
  const rows = [...rowOf.values()].map((r) => {
    r.items.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    const sum = (k) => r.items.reduce((s, it) => s + it[k], 0) + r.symptoms.reduce((s, it) => s + it[k], 0);
    return { ...r, earned: sum('earned') - r.wrongMarks.penalty, possible: sum('possible') };
  });
  const total = rows.reduce((s, r) => s + r.earned, 0) + level.tools.earned + level.marksFlat - level.hints.penalty;
  return { score: x.score, total, floored: total < x.score || total < 0, rows, level };
}

/**
 * Each diagnosis's share of the XP earned (display only), in proportion to the
 * points it earned, in whole numbers that add up exactly to `xp`. Points from
 * the whole level (tool use) are shared the same way. With no points, nothing
 * to share: every share is 0 and the XP is shown for the level only.
 */
export function xpShares(points, xp) {
  const rows = arr(points?.rows);
  const weights = rows.map((r) => Math.max(0, Number(r.earned) || 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  const total = Math.max(0, Math.round(Number(xp) || 0));
  if (!sum || !total) return Object.fromEntries(rows.map((r) => [r.plantId, 0]));
  const shares = apportion(weights.map((w) => (total * w) / sum), total);
  return Object.fromEntries(rows.map((r, i) => [r.plantId, shares[i]]));
}

/**
 * The journal's totals over the submitted pages (they do not change the
 * score): fields right and wrong, and guesses (fields answered on a page with
 * no clue pinned from any tool).
 */
export function fieldTotals(review) {
  const fields = arr(review).filter((r) => r.submitted).flatMap((r) => r.fields);
  return {
    correct: fields.filter((f) => f.right).length,
    wrong: fields.filter((f) => !f.right).length,
    guesses: fields.filter((f) => f.guess).length,
    luckyGuesses: fields.filter((f) => f.guess && f.right).length,
    pages: arr(review).filter((r) => r.submitted).length,
  };
}

/** The page-by-page review after submitting (the key is shown only now). */
export function reviewClinic(data, answers, marksByPlant = {}) {
  const pages = isObj(answers?.pages) ? answers.pages : {};
  const causeName = (id) => CLINIC_CAUSES.find((c) => c.id === id)?.name ?? 'Unknown';
  const diseaseName = (id) => (id === 'none' ? 'None (healthy)' : arr(data?.diseaseOptions).find((o) => o?.id === id)?.name ?? 'Unknown');
  const symptomName = (id) => arr(data?.symptomOptions).find((o) => o?.id === id)?.label ?? id;
  const ids = new Set([...Object.keys(pages), ...arr(data?.requests).map((q) => q?.answer?.plantId)]);
  const clientName = (id) => arr(data?.requests).find((q) => q?.id === id)?.from || 'a client';
  return plantsOf(data).filter((p) => ids.has(p.id)).map((p) => {
    const pg = isObj(pages[p.id]) ? pages[p.id] : {};
    const d = p.diagnosis ?? {};
    const spots = spotsOf(p);
    const m = marksByPlant[p.id] ?? { found: [] };
    const sickTruth = d.status === 'sick';
    const wanted = arr(data?.requests).find((q) => q?.answer?.plantId === p.id)?.id ?? null;
    const picked = pg.request && pg.request !== NO_REQUEST ? pg.request : null;
    const ticked = arr(pg.symptoms);
    const truthSymptoms = sickTruth ? arr(d.symptoms) : [];
    /*
     * The fields of the diagnosis form, each right or wrong. The symptoms are
     * right when the ticks are exactly the plant's symptoms (the score gives
     * partial credit for them; this mark does not change it). A "guess" is a
     * field answered on a page with no clue pinned from any tool for this
     * plant; it is for learning only and does not change the score.
     */
    const guess = Array.isArray(pg.pinned) && pg.pinned.length === 0;
    const field = (id, label, answered, correct, right) => ({ id, label, answered, correct, right, guess: guess && answered !== null });
    const fields = [field('status', 'Healthy or sick', pg.status ?? null, d.status ?? 'healthy', pg.status === (d.status ?? 'healthy'))];
    if (pg.status === 'sick' || sickTruth) {
      fields.push(
        field('symptoms', 'Symptoms', pg.status === 'sick' ? ticked.map(symptomName).join(', ') || null : null, truthSymptoms.map(symptomName).join(', ') || 'None',
          ticked.length === truthSymptoms.length && ticked.every((s) => truthSymptoms.includes(s))),
        field('cause', 'Likely cause', pg.cause ? causeName(pg.cause) : null, sickTruth ? causeName(d.cause) : 'None (healthy)', sickTruth ? pg.cause === d.cause : !pg.cause),
        field('disease', 'Disease', pg.disease && pg.disease !== 'none' ? diseaseName(pg.disease) : null, sickTruth ? diseaseName(d.disease) : 'None (healthy)', sickTruth ? pg.disease === d.disease : (!pg.disease || pg.disease === 'none')),
      );
    }
    // The client match: on every page that answers a client, every page of a client's plant, and every sick page.
    if (pg.status === 'sick' || sickTruth || picked || wanted) {
      fields.push(field('match', 'Client match', pg.status ? (picked ? clientName(picked) : 'None') : null, wanted ? clientName(wanted) : 'None', picked === wanted));
    }
    return {
      plantId: p.id,
      tag: str(p.tag),
      crop: str(p.crop),
      submitted: Boolean(pages[p.id] && (pg.status === 'healthy' || pg.status === 'sick')),
      fields,
      rightCount: fields.filter((f) => f.right).length,
      guess,
      request: wanted,
      answered: { status: pg.status ?? null, cause: pg.cause ? causeName(pg.cause) : null, disease: pg.disease ? diseaseName(pg.disease) : null },
      correct: {
        status: d.status ?? 'healthy',
        cause: d.status === 'sick' ? causeName(d.cause) : 'None',
        disease: d.status === 'sick' ? diseaseName(d.disease) : 'None (healthy)',
        pathogen: str(d.pathogen),
        symptoms: arr(d.symptoms).map(symptomName),
      },
      right: {
        status: pg.status === (d.status ?? 'healthy'),
        cause: d.status !== 'sick' || pg.cause === d.cause,
        disease: d.status !== 'sick' ? (!pg.disease || pg.disease === 'none') : pg.disease === d.disease,
      },
      symptoms: findingsOf(p).map((f) => {
        const s = spots.find((x) => x.id === f.spot);
        return { spot: f.spot, name: str(f.name), x: num(s?.x, 50), y: num(s?.y, 50), r: num(s?.r, 3), ...(typeof s?.rx === 'number' ? { rx: s.rx, ry: num(s.ry, s.rx) } : {}), minZoom: spotMinZoom(s), found: m.found.includes(f.spot) };
      }),
      why: str(p.why),
      tip: str(p.tip),
      photos: { plant: clinicPlantPhoto(p), leaf: clinicPhoto(p.photos?.leaf) },
      credits: clinicCredits(p),
    };
  });
}

export const CLINIC_LIMITS = Object.freeze({ minPlants: 2, maxPlants: 12, minRequests: 1, maxRequests: 4, maxSpots: 12, maxText: 500 });
export const SPOT_LOOKS = Object.freeze(['brown-spot', 'dark-lesion', 'diamond', 'white-powder', 'orange-pustule', 'water-soaked', 'canker', 'yellow-streak', 'necrotic-edge', 'dusty-brown', 'mosaic-patch', 'ooze-drop', 'tear', 'insect-bite', 'dust', 'water-drop']);
export const PLANT_LOOKS = Object.freeze(['healthy', 'wilted', 'yellow', 'mottled', 'stunted', 'pale', 'scorched']);

/**
 * True when saved journal pages name a plant, disease, symptom or client that
 * the level no longer has (the level was updated during the play). Such a
 * play is restarted with a clear message, never scored against the new key.
 */
export function clinicPagesStale(data, pages) {
  const diseases = new Set(arr(data?.diseaseOptions).map((o) => o?.id));
  const symptoms = new Set(arr(data?.symptomOptions).map((o) => o?.id));
  const requests = new Set(arr(data?.requests).map((q) => q?.id));
  return Object.entries(isObj(pages) ? pages : {}).some(([plantId, p]) =>
    !plantById(data, plantId)
    || (isObj(p) && p.disease && p.disease !== 'none' && !diseases.has(p.disease))
    || (isObj(p) && arr(p.symptoms).some((x) => !symptoms.has(x)))
    || (isObj(p) && p.request && p.request !== NO_REQUEST && !requests.has(p.request)));
}

/** What a level's data must contain for the game to run (the mission editor shows these messages). */
export function validateClinicScenario(data) {
  const errors = [];
  const warnings = [];
  const err = (path, message) => errors.push({ path, message });
  const L = CLINIC_LIMITS;
  const plants = arr(data?.plants);
  const requests = arr(data?.requests);
  if (plants.length < L.minPlants || plants.length > L.maxPlants) err('plants', `A level needs ${L.minPlants} to ${L.maxPlants} plants.`);
  if (requests.length < L.minRequests || requests.length > L.maxRequests) err('requests', `A level needs ${L.minRequests} to ${L.maxRequests} client requests.`);
  const ids = new Set();
  const diseases = new Set(arr(data?.diseaseOptions).map((o) => o?.id));
  const symptoms = new Set(arr(data?.symptomOptions).map((o) => o?.id));
  const causes = new Set(CLINIC_CAUSES.map((c) => c.id));
  if (!diseases.size) err('diseaseOptions', 'List the diseases students can choose from.');
  if (!symptoms.size) err('symptomOptions', 'List the symptoms students can tick.');
  plants.forEach((p, i) => {
    const at = `plants.${i}`;
    if (!isObj(p) || !/^[a-z0-9-]{1,20}$/i.test(str(p?.id))) return err(at, `Plant ${i + 1} needs an id (letters, digits, dashes).`);
    if (ids.has(p.id)) err(`${at}.id`, `Two plants use the id "${p.id}".`);
    ids.add(p.id);
    if (!str(p.tag)) err(`${at}.tag`, `Plant ${i + 1} needs a name tag.`);
    const d = p.diagnosis ?? {};
    if (d.status !== 'healthy' && d.status !== 'sick') err(`${at}.diagnosis.status`, `Plant ${i + 1}: status must be healthy or sick.`);
    if (d.status === 'sick') {
      if (!causes.has(d.cause)) err(`${at}.diagnosis.cause`, `Plant ${i + 1}: choose a cause.`);
      if (!diseases.has(d.disease)) err(`${at}.diagnosis.disease`, `Plant ${i + 1}: its disease must be in the disease list.`);
      for (const s of arr(d.symptoms)) if (!symptoms.has(s)) err(`${at}.diagnosis.symptoms`, `Plant ${i + 1}: "${s}" is not in the symptom list.`);
    }
    const spots = arr(p.art?.spots);
    if (spots.length > L.maxSpots) err(`${at}.art.spots`, `Plant ${i + 1}: at most ${L.maxSpots} spots.`);
    spots.forEach((s, k) => {
      if (!str(s?.id) || ![s.x, s.y, s.r].every((v) => typeof v === 'number' && v >= 0 && v <= 100)) err(`${at}.art.spots.${k}`, `Plant ${i + 1}, spot ${k + 1}: needs an id and x, y, r between 0 and 100.`);
      if ((s?.rx !== undefined || s?.ry !== undefined) && ![s.rx, s.ry].every((v) => typeof v === 'number' && v > 0 && v <= 100)) err(`${at}.art.spots.${k}`, `Plant ${i + 1}, spot ${k + 1}: rx and ry must be between 0 and 100.`);
      if (s?.minZoom !== undefined && !ZOOM_STEPS.includes(s.minZoom)) err(`${at}.art.spots.${k}.minZoom`, `Plant ${i + 1}, spot ${k + 1}: magnification must be one of ${ZOOM_STEPS.join(', ')}.`);
      if (s?.look && !SPOT_LOOKS.includes(s.look)) warnings.push({ path: `${at}.art.spots.${k}.look`, message: `Unknown spot look "${s.look}": it is drawn as a brown spot.` });
    });
    for (const f of arr(p.findings)) if (!spots.some((s) => s?.id === f?.spot)) err(`${at}.findings`, `Plant ${i + 1}: a symptom refers to a spot that does not exist.`);
    if (p.photos !== undefined) {
      if (!isObj(p.photos)) err(`${at}.photos`, `Plant ${i + 1}: photos must be an object.`);
      else {
        for (const v of CLINIC_PHOTO_VIEWS) {
          if (p.photos[v] !== undefined && !clinicPhoto(p.photos[v])) err(`${at}.photos.${v}`, `Plant ${i + 1}: the ${v} photo must be a .webp file in /images/inspection/module-2/c/ with an 8 letter id.`);
        }
        for (const k of Object.keys(p.photos)) if (![...CLINIC_PHOTO_VIEWS, 'credits'].includes(k)) err(`${at}.photos.${k}`, `Plant ${i + 1}: unknown photo view "${k}".`);
      }
    }
    if (p.tools !== undefined && !isObj(p.tools)) err(`${at}.tools`, `Plant ${i + 1}: tools must be an object of clues.`);
    for (const [t, v] of Object.entries(isObj(p.tools) ? p.tools : {})) {
      if (!CLINIC_TOOLS.includes(t)) err(`${at}.tools.${t}`, `Plant ${i + 1}: unknown tool "${t}".`);
      const text = typeof v === 'string' ? v : str(v?.text);
      if (!text || text.length > L.maxText) err(`${at}.tools.${t}`, `Plant ${i + 1}: the ${t} clue needs text (up to ${L.maxText} characters).`);
    }
  });
  const answered = new Set();
  requests.forEach((q, i) => {
    const at = `requests.${i}`;
    if (!str(q?.id) || !str(q?.text)) return err(at, `Request ${i + 1} needs an id and a message.`);
    const pid = q?.answer?.plantId;
    if (!ids.has(pid)) err(`${at}.answer.plantId`, `Request ${i + 1} must name one of the plants.`);
    else if (plants.find((p) => p?.id === pid)?.diagnosis?.status !== 'sick') err(`${at}.answer.plantId`, `Request ${i + 1}: the client's plant must be a sick one.`);
    if (answered.has(pid)) err(`${at}.answer.plantId`, `Two requests are about the same plant.`);
    answered.add(pid);
  });
  return { errors, warnings };
}
