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
 * Record (server): { uses: { [tool]: n }, seen: { [plantId:tool]: true }, hints, hinted: [plantId],
 *   pages: { [plantId]: page } }  (the pages submitted one by one, locked; see submitClinicPage)
 *
 * The five tools: scope (Closer Inspection, the zoom scope, unlimited),
 * underside, stem (Stem & Roots), microscope (opt-in per level), and notes
 * (Field Notes: the field's history, unlimited). Uses of underside, stem and
 * microscope are limited per level.
 */

export const CLINIC_TOOLS = Object.freeze(['scope', 'underside', 'stem', 'microscope', 'notes']);
/** Tools with no limit (they do not count against efficient tool use either). */
export const UNLIMITED_TOOLS = Object.freeze(['scope', 'notes']);
const limited = (t) => !UNLIMITED_TOOLS.includes(t);
export const ZOOM_STEPS = Object.freeze([1, 2, 3, 5, 10, 20]);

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
  toolLimits: { underside: 4, stem: 3, microscope: 3 },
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
  underside: 'The underside of the leaf looks clean. Nothing unusual.',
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
        // Every spot is drawn (symptoms and harmless marks alike); which is which stays here.
        spots: spotsOf(p).map((s) => ({ id: s.id, x: num(s.x, 50), y: num(s.y, 50), r: num(s.r, 3), look: str(s.look) || 'brown-spot', minZoom: spotMinZoom(s) })),
      },
      ...(isObj(p.photo) && p.photo.base ? { photo: { base: str(p.photo.base), reveal: str(p.photo.reveal) || str(p.photo.base) } } : {}),
    })),
  };
}

const NEUTRAL_VISUAL = { underside: 'clean', stem: 'healthy', microscope: 'empty' };

/**
 * The clue a tool gives for a plant: { text, visual, image? }. Tools a plant
 * does not list give the neutral message.
 */
export function toolClue(data, plantId, tool) {
  const plant = plantById(data, plantId);
  if (!plant || !CLINIC_TOOLS.includes(tool)) return null;
  const own = isObj(plant.tools) ? plant.tools[tool] : null;
  const clue = typeof own === 'string' ? { text: own } : isObj(own) ? own : null;
  return {
    text: str(clue?.text) || NEUTRAL[tool] || NEUTRAL_CLUE,
    visual: str(clue?.visual) || NEUTRAL_VISUAL[tool] || null,
    ...(clue?.image ? { image: str(clue.image) } : {}),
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
  .map((m) => ({ x: Number(m.x), y: Number(m.y), zoom: ZOOM_STEPS.includes(Number(m.zoom)) ? Number(m.zoom) : 1 }));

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
    if (page.request) {
      if (!requests.has(page.request)) return { ok: false, error: 'Unknown client request.' };
      if (claimed.has(page.request)) return { ok: false, error: 'Two pages answer the same client request.' };
      claimed.set(page.request, plantId);
      if (!page.status || !page.cause || !page.disease) return { ok: false, error: 'Finish every page that answers a client: status, cause and disease.', code: 'unfinished' };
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
 * ready): Healthy or Sick, and for a sick plant the symptoms, the likely
 * cause, the disease and a choice in "Match to client request" (a client or
 * None).
 */
export function pageMissing(page) {
  if (page?.status !== 'healthy' && page?.status !== 'sick') return ['Healthy or Sick'];
  if (page.status === 'healthy') return [];
  const missing = [];
  if (!arr(page.symptoms).length) missing.push('the symptoms');
  if (!page.cause) missing.push('the likely cause');
  if (!page.disease || page.disease === 'none') missing.push('the disease');
  if (typeof page.request !== 'string' || !page.request) missing.push('the client match');
  return missing;
}

/** A page as the server stores and scores it: only the fields of its status, and the tools whose clue was pinned. */
export function cleanPage(page) {
  const sick = page?.status === 'sick';
  return {
    status: page?.status,
    symptoms: sick ? [...new Set(arr(page.symptoms).map(String))] : [],
    cause: sick ? str(page.cause) || null : null,
    disease: sick ? str(page.disease) || null : 'none',
    request: sick && page.request && page.request !== NO_REQUEST ? str(page.request) : null,
    marks: cleanMarks(page?.marks),
    pinned: [...new Set(arr(page?.pinned).map(String))].filter((t) => CLINIC_TOOLS.includes(t)),
  };
}

/** The submitted (locked) pages in a server record. */
export const submittedPages = (record) => (isObj(record?.pages) ? record.pages : {});

/**
 * One journal page submitted and locked (POST …/clinic/page), checked against
 * the level and the server's record. Submitting the same page again changes
 * nothing; a different page for a locked plant, a second page for the same
 * client, unknown ids, or a clue "pinned" from a tool never used on that plant
 * are refused. Nothing about correctness is returned.
 * Returns { ok, record, page, repeat } or { ok: false, error, code }.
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
    if (page.request !== NO_REQUEST && !arr(data?.requests).some((q) => q?.id === page.request)) return fail('Unknown client request.');
  }
  if (page.marks !== undefined && !Array.isArray(page.marks)) return fail('The marks are not readable.');
  if (page.pinned !== undefined && (!Array.isArray(page.pinned) || page.pinned.some((t) => !CLINIC_TOOLS.includes(t)))) return fail('Unknown tool.');
  // Evidence must be real: a pinned clue comes from a tool the server answered for this plant.
  const seen = isObj(record?.seen) ? record.seen : {};
  if (arr(page.pinned).some((t) => !seen[`${plantId}:${t}`])) return fail('A clue was pinned from a tool that was not used on this plant.', 'page_tampered');
  const clean = cleanPage(page);
  const done = submittedPages(record);
  if (done[plantId]) {
    const same = JSON.stringify(done[plantId]) === JSON.stringify(clean);
    return same ? { ok: true, repeat: true, record, page: done[plantId] } : fail('This page was already submitted and cannot be changed.', 'page_locked');
  }
  if (clean.request && Object.values(done).some((pg) => pg?.request === clean.request)) return fail('That client already has a submitted diagnosis.', 'request_taken');
  if (Object.keys(done).length >= CLINIC_DEFAULTS.maxPages) return fail('Too many journal pages.');
  return { ok: true, repeat: false, page: clean, record: { ...record, pages: { ...done, [plantId]: clean } } };
}

/** Whether every client request has a submitted page (the level can be finished). */
export function clinicReady(data, record) {
  const done = Object.values(submittedPages(record));
  return arr(data?.requests).every((q) => done.some((pg) => pg?.request === q?.id));
}

/** Which real symptoms of a plant the marks found (inside the spot, at or above its magnification). */
function markedFindings(plant, marks) {
  const real = findingsOf(plant);
  const spots = spotsOf(plant);
  const hit = (spot, m) => Math.hypot(m.x - num(spot.x, 50), m.y - num(spot.y, 50)) <= num(spot.r, 3) + 2 && m.zoom >= spotMinZoom(spot) - 0.01;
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
    },
  };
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
  const causeName = (id) => CLINIC_CAUSES.find((c) => c.id === id)?.name ?? '—';
  const diseaseName = (id) => (id === 'none' ? 'None (healthy)' : arr(data?.diseaseOptions).find((o) => o?.id === id)?.name ?? '—');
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
        field('match', 'Client match', pg.status === 'sick' ? (picked ? clientName(picked) : 'None') : null, wanted ? clientName(wanted) : 'None', picked === wanted),
      );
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
        cause: d.status === 'sick' ? causeName(d.cause) : '—',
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
        return { spot: f.spot, name: str(f.name), x: num(s?.x, 50), y: num(s?.y, 50), r: num(s?.r, 3), minZoom: spotMinZoom(s), found: m.found.includes(f.spot) };
      }),
      why: str(p.why),
      tip: str(p.tip),
    };
  });
}

export const CLINIC_LIMITS = Object.freeze({ minPlants: 2, maxPlants: 12, minRequests: 1, maxRequests: 4, maxSpots: 12, maxText: 500 });
export const SPOT_LOOKS = Object.freeze(['brown-spot', 'dark-lesion', 'diamond', 'white-powder', 'orange-pustule', 'water-soaked', 'canker', 'yellow-streak', 'necrotic-edge', 'dusty-brown', 'mosaic-patch', 'ooze-drop', 'tear', 'insect-bite', 'dust', 'water-drop']);
export const PLANT_LOOKS = Object.freeze(['healthy', 'wilted', 'yellow', 'mottled', 'stunted', 'pale', 'scorched']);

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
      if (s?.minZoom !== undefined && !ZOOM_STEPS.includes(s.minZoom)) err(`${at}.art.spots.${k}.minZoom`, `Plant ${i + 1}, spot ${k + 1}: magnification must be one of ${ZOOM_STEPS.join(', ')}.`);
      if (s?.look && !SPOT_LOOKS.includes(s.look)) warnings.push({ path: `${at}.art.spots.${k}.look`, message: `Unknown spot look "${s.look}": it is drawn as a brown spot.` });
    });
    for (const f of arr(p.findings)) if (!spots.some((s) => s?.id === f?.spot)) err(`${at}.findings`, `Plant ${i + 1}: a symptom refers to a spot that does not exist.`);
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
