import crypto from 'node:crypto';
import { missionGameType } from '../constants/gameTypes.js';
import { Lesson, Mission, MissionContent, MissionContentVersion, MissionPicture, MissionTerm, Module } from '../models/index.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { findOr404, httpError, toObjectId } from '../utils/http.js';
import { preparePicture } from '../utils/imageBytes.js';
import {
  MISSION_PICTURE_PATH, PHOTO_RULES, applyChanges, cleanChanges, contentProblems, describeContent, isEditableGame, pictureKeysOf, xpProblem, xpTotals,
} from '../utils/missionContent.js';
import { approvedTerms } from '../utils/missionVersions.js';
import { hasPermission } from '../utils/permissions.js';
import { isPlayable, playableModuleMissions } from '../utils/playableMissions.js';

/**
 * The mission content editor (docs/mission-editor.md). Only the changes of a
 * level come in, never a whole level: each key is checked against the list of
 * editable fields, so the rules of a game cannot be changed from here.
 */

const MAX_CHANGES = 400;
const MAX_MAIN_BYTES = 2 * 1024 * 1024;
const MAX_SMALL_BYTES = 700 * 1024;
const KIND_WORDS = { seed: 'Default content', publish: 'Published', restore: 'Restored', reset: 'Reset to default' };

const editorOf = (user) => {
  const a = actorOf(user);
  return { id: a._id, name: a.name, role: a.role };
};
const levelTitle = (data, n) => String(data?.title ?? '') || `Level ${n}`;
const duplicate = (error) => error?.code === 11000;

/** The level, its module, its game and its place in the module's mission. Only levels students can play. */
async function levelOf(id) {
  const mission = await Mission.findById(toObjectId(id, 'Mission id')).lean();
  if (!mission || !isPlayable(mission) || mission.isArchived) throw httpError(404, 'This level was not found, or it is not published.');
  const lesson = await Lesson.findById(mission.lessonId).select('moduleId lessonNumber title').lean();
  const module = lesson ? await Module.findById(lesson.moduleId).select('moduleNumber title gameType').lean() : null;
  if (!module) throw httpError(404, 'This level is not part of a module.');
  const gameType = missionGameType(module, mission);
  if (!isEditableGame(gameType)) throw httpError(400, 'This game has no content editor.');
  const levels = await playableModuleMissions(module._id, { _id: 1, lessonId: 1, levelNumber: 1, maxXP: 1 });
  const position = levels.findIndex((m) => String(m._id) === String(mission._id)) + 1;
  return { mission, lesson, module, gameType, levels, position };
}

/** Only known parts of a request; anything else is a rule or the flow of the game. */
function onlyKeys(body, allowed) {
  const b = body ?? {};
  if (typeof b !== 'object' || Array.isArray(b)) throw httpError(400, 'The request is not readable.');
  const extra = Object.keys(b).filter((k) => !allowed.includes(k));
  if (extra.length) {
    const error = httpError(400, `"${extra[0]}" is set by the system. It cannot be changed here.`);
    error.code = 'locked_field';
    throw error;
  }
  return b;
}

/** Cleans what the browser sent, or a 400 that names every problem. Pictures must exist; their size comes from the server. */
async function readChanges({ mission, gameType }, body, terms) {
  const input = body.changes ?? [];
  if (Array.isArray(input) && input.length > MAX_CHANGES) throw httpError(400, 'Too many changes in one level.');
  const { changes, errors } = cleanChanges(gameType, mission.scenarioData, input, { terms });
  if (errors.length) {
    const locked = errors.find((e) => e.code === 'locked');
    const error = httpError(400, (locked ?? errors[0]).message);
    error.code = locked ? 'locked_field' : 'invalid_field';
    error.problems = errors;
    throw error;
  }
  const keys = pictureKeysOf(changes);
  if (keys.length) {
    const found = await MissionPicture.find({ _id: { $in: keys } }).select('width height small').lean();
    const byKey = new Map(found.map((p) => [p._id, p]));
    for (const c of changes) {
      const key = MISSION_PICTURE_PATH.exec(c.value?.src ?? '')?.[1];
      if (!key) continue;
      const p = byKey.get(key);
      if (!p) throw httpError(400, 'A photo was not found. Upload it again.');
      c.value = { ...c.value, width: p.width, height: p.height };
    }
  }
  const all = { symptomOptions: terms?.symptoms, diseaseOptions: terms?.diseases };
  for (const c of changes) {
    const list = all[c.key.split('.')[0]];
    if (list) c.term = list.find((t) => t.id === c.value);
  }
  let maxXP = null;
  if (body.maxXP !== undefined && body.maxXP !== null) {
    const bad = xpProblem(body.maxXP);
    if (bad) {
      const error = httpError(400, bad);
      error.code = 'invalid_xp';
      throw error;
    }
    maxXP = body.maxXP === mission.maxXP ? null : body.maxXP;
  }
  return { changes, maxXP };
}

const problemsOf = ({ mission, gameType }, { changes, maxXP }, terms) => {
  const ctx = { terms };
  return contentProblems({
    gameType, base: mission.scenarioData, data: applyChanges(gameType, mission.scenarioData, changes, ctx), maxXP: maxXP ?? mission.maxXP, ctx,
  });
};

const termsFor = (gameType) => (gameType === 'plant-clinic' ? approvedTerms() : undefined);

const statusOf = (state) => ({
  status: state?.current && !state.current.isDefault ? 'published' : 'default',
  hasDraft: Boolean(state?.draft),
});

/** GET /api/modules/:id/mission-content: the module's mission, its levels and their status. No level content, so no answers. */
export async function getModuleMissionContent(req, res) {
  const module = await findOr404(Module, req.params.id, 'Module');
  const missions = await playableModuleMissions(module._id);
  const states = new Map((await MissionContent.find({ _id: { $in: missions.map((m) => m._id) } }).lean()).map((s) => [String(s._id), s]));
  const levels = missions.map((m, i) => {
    const s = states.get(String(m._id));
    const gameType = missionGameType(module, m);
    const title = s?.current?.changes?.find((c) => c.key === 'title')?.value ?? levelTitle(m.scenarioData, i + 1);
    const last = s?.draft ? { by: s.draft.editor?.name, at: s.draft.updatedAt } : s?.current && !s.current.isDefault ? { by: s.current.editor?.name, at: s.current.publishedAt } : null;
    return {
      missionId: m._id, position: i + 1, title, gameType, canEdit: isEditableGame(gameType),
      ...statusOf(s),
      versionNumber: s?.current?.versionNumber ?? null,
      maxXP: s?.current?.maxXP ?? m.maxXP,
      defaultXP: m.maxXP,
      lastChange: last,
    };
  });
  res.json({
    module: { _id: module._id, moduleNumber: module.moduleNumber, title: module.title, gameType: module.gameType },
    levels,
    xp: xpTotals(levels),
    canEdit: hasPermission(req.user, 'editMissionContent'),
  });
}

/** What the editor needs for one level. It holds the answers, so the route needs the permission. */
async function editorView(level) {
  const { mission, lesson, module, gameType, levels, position } = level;
  const [state, others, terms] = await Promise.all([
    MissionContent.findById(mission._id).lean(),
    MissionContent.find({ _id: { $in: levels.map((m) => m._id) } }).select('current.maxXP').lean(),
    termsFor(gameType),
  ]);
  const xpOf = new Map(others.map((s) => [String(s._id), s.current?.maxXP]));
  return {
    missionId: mission._id,
    position,
    levelNumber: mission.levelNumber,
    gameType,
    module: { _id: module._id, moduleNumber: module.moduleNumber, title: module.title, gameType: module.gameType },
    lesson: { _id: lesson._id, title: lesson.title },
    base: mission.scenarioData,
    defaultXP: mission.maxXP,
    current: state?.current ? { ...state.current, title: undefined } : null,
    draft: state?.draft ?? null,
    revision: state?.revision ?? 0,
    ...statusOf(state),
    levels: levels.map((m, i) => ({ missionId: m._id, position: i + 1, maxXP: xpOf.get(String(m._id)) ?? m.maxXP, defaultXP: m.maxXP })),
    terms: terms ?? null,
  };
}

/** GET /api/missions/:id/content */
export async function getMissionContent(req, res) {
  res.json(await editorView(await levelOf(req.params.id)));
}

/** Changes the level's state only when nobody else changed it since `revision` was read. */
async function writeState(missionId, revision, update) {
  const known = Number.isInteger(revision) ? revision : 0;
  const set = { ...update, $inc: { revision: 1 } };
  try {
    const doc = await MissionContent.findOneAndUpdate(
      { _id: missionId, ...(known === 0 ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] } : { revision: known }) },
      set,
      { returnDocument: 'after', upsert: known === 0, setDefaultsOnInsert: true },
    ).lean();
    if (doc) return doc;
  } catch (error) {
    // The document is there with another revision: someone else was first.
    if (!duplicate(error)) throw error;
  }
  const now = await MissionContent.findById(missionId).select('draft.editor current.editor').lean();
  const who = now?.draft?.editor?.name ?? now?.current?.editor?.name ?? 'Someone';
  const error = httpError(409, `${who} changed this level while you were editing. Reload to see the newest content.`);
  error.code = 'content_conflict';
  throw error;
}

/** PUT /api/missions/:id/content/draft  { changes, maxXP, revision } */
export async function saveMissionDraft(req, res) {
  const level = await levelOf(req.params.id);
  const body = onlyKeys(req.body, ['changes', 'maxXP', 'revision']);
  const terms = await termsFor(level.gameType);
  const clean = await readChanges(level, body, terms);
  const revision = Number.isInteger(body.revision) ? body.revision : 0;
  const state = await writeState(level.mission._id, revision, {
    $set: { draft: { revision: revision + 1, ...clean, editor: editorOf(req.user), updatedAt: new Date() } },
  });
  res.json({ draft: state.draft, revision: state.revision, ...statusOf(state), problems: problemsOf(level, clean, terms) });
}

/** DELETE /api/missions/:id/content/draft  { revision }: back to what students see now. */
export async function discardMissionDraft(req, res) {
  const level = await levelOf(req.params.id);
  const body = onlyKeys(req.body, ['revision']);
  await writeState(level.mission._id, body.revision, { $set: { draft: null } });
  res.json(await editorView(level));
}

/**
 * Makes a new version and gives it to students. Used by publish, restore and
 * reset. The version is written first, then the level points to it, so a
 * play can always find the version it is pinned to.
 */
async function publishVersion(req, level, { kind, changes, maxXP, revision, fromVersion = null }) {
  const { mission, module, position } = level;
  const before = await MissionContent.findById(mission._id).lean();
  if ((before?.revision ?? 0) !== (Number.isInteger(revision) ? revision : 0)) await writeState(mission._id, revision, {});
  const editor = editorOf(req.user);
  const publishedAt = new Date();
  const isDefault = changes.length === 0 && maxXP === null;
  let number = Math.max(before?.lastVersion ?? 0, (await newestVersion(mission._id)) ?? 0) + 1;
  let version = null;
  for (let tries = 0; !version && tries < 5; tries += 1) {
    try {
      version = await MissionContentVersion.create({
        _id: `${mission._id}:v${number}`, missionId: mission._id, moduleId: module._id, versionNumber: number, kind, fromVersion, isDefault, changes, maxXP, editor, publishedAt,
      });
    } catch (error) {
      if (!duplicate(error)) throw error;
      number += 1;
    }
  }
  if (!version) throw httpError(409, 'This level is being published by someone else. Try again.');
  let state;
  try {
    state = await writeState(mission._id, revision, {
      $set: { current: { versionId: version._id, versionNumber: number, isDefault, changes, maxXP, editor, publishedAt }, draft: null, lastVersion: number },
    });
  } catch (error) {
    // Nobody can be playing it: students never got this version.
    await MissionContentVersion.deleteOne({ _id: version._id });
    throw error;
  }

  const title = `Module ${module.moduleNumber}, Level ${position}: ${levelTitle(applyChanges(level.gameType, mission.scenarioData, changes), position)}`;
  const words = { publish: `Published version ${number}`, restore: `Restored version ${fromVersion} as version ${number}`, reset: `Reset to the default content (version ${number})` };
  const details = { moduleId: module._id, moduleNumber: module.moduleNumber, level: position, versionNumber: number, ...(fromVersion ? { fromVersion } : {}) };
  await logActivity({
    entityType: 'mission', entityId: mission._id, entityTitle: title, action: { publish: 'missionPublish', restore: 'missionRestore', reset: 'missionReset' }[kind], actor: actorOf(req.user),
    summary: `${words[kind]} of ${title}.`, changedFields: changes.map((c) => c.key).slice(0, 60), details,
  });
  const oldXP = before?.current?.maxXP ?? mission.maxXP;
  const newXP = maxXP ?? mission.maxXP;
  if (oldXP !== newXP) {
    await logActivity({
      entityType: 'mission', entityId: mission._id, entityTitle: title, action: 'missionXp', actor: actorOf(req.user),
      summary: `Changed the XP reward of ${title} from ${oldXP} to ${newXP}.`, changedFields: ['maxXP'], details: { ...details, from: oldXP, to: newXP },
    });
  }
  return state;
}

/** The newest version number of a level, read through _id ("<mission>:v<n>"). */
async function newestVersion(missionId) {
  const rows = await versionsOf(missionId).select('versionNumber').lean();
  return rows.reduce((n, v) => Math.max(n, v.versionNumber), 0);
}
/** All versions of a level. ";" comes right after ":", so this range is exactly the ids that start with "<mission>:". */
const versionsOf = (missionId) => MissionContentVersion.find({ _id: { $gte: `${missionId}:`, $lt: `${missionId};` } });

/** POST /api/missions/:id/content/publish  { changes, maxXP, revision } */
export async function publishMissionContent(req, res) {
  const level = await levelOf(req.params.id);
  const body = onlyKeys(req.body, ['changes', 'maxXP', 'revision']);
  const terms = await termsFor(level.gameType);
  const clean = await readChanges(level, body, terms);
  const problems = problemsOf(level, clean, terms);
  if (problems.length) {
    const error = httpError(400, `${problems.length} ${problems.length === 1 ? 'thing' : 'things'} to fix before you can publish. ${problems[0].message}`);
    error.code = 'content_incomplete';
    error.problems = problems;
    throw error;
  }
  await publishVersion(req, level, { kind: 'publish', ...clean, revision: body.revision });
  res.json(await editorView(level));
}

/** GET /api/missions/:id/content/versions: who published what and when (no content). */
export async function listMissionContentVersions(req, res) {
  const level = await levelOf(req.params.id);
  const [rows, state] = await Promise.all([
    versionsOf(level.mission._id).select('-snapshot').lean(),
    MissionContent.findById(level.mission._id).select('current.versionNumber').lean(),
  ]);
  const labels = new Map(describeContent(level.gameType, level.mission.scenarioData, { terms: await termsFor(level.gameType) }).fields.map((f) => [f.key, f.label]));
  res.json(rows.sort((a, b) => b.versionNumber - a.versionNumber).map((v) => ({
    versionNumber: v.versionNumber, kind: v.kind, label: KIND_WORDS[v.kind] ?? 'Published', fromVersion: v.fromVersion, isDefault: v.isDefault,
    editor: v.editor?.name ?? 'System', publishedAt: v.publishedAt, maxXP: v.maxXP ?? level.mission.maxXP,
    changed: v.changes.map((c) => labels.get(c.key) ?? c.key), isCurrent: state?.current?.versionNumber === v.versionNumber,
  })));
}

/** POST /api/missions/:id/content/versions/:number/restore  { revision } */
export async function restoreMissionContent(req, res) {
  const level = await levelOf(req.params.id);
  const body = onlyKeys(req.body, ['revision']);
  const number = Number(req.params.number);
  const old = Number.isInteger(number) ? await MissionContentVersion.findById(`${level.mission._id}:v${number}`).lean() : null;
  if (!old) throw httpError(404, 'That version was not found.');
  const terms = await termsFor(level.gameType);
  // The built-in level may have changed since: only what still fits is taken over.
  const { changes } = cleanChanges(level.gameType, level.mission.scenarioData, old.changes.map(({ key, value }) => ({ key, value })), { terms });
  for (const c of changes) {
    const term = old.changes.find((x) => x.key === c.key)?.term;
    if (term) c.term = term;
  }
  const problems = problemsOf(level, { changes, maxXP: old.maxXP }, terms);
  if (problems.length) {
    const error = httpError(400, `This version cannot be used any more: ${problems[0].message}`);
    error.code = 'content_incomplete';
    error.problems = problems;
    throw error;
  }
  await publishVersion(req, level, { kind: 'restore', changes, maxXP: old.maxXP, revision: body.revision, fromVersion: number });
  res.json(await editorView(level));
}

/** POST /api/missions/:id/content/reset  { revision }: the built-in content again. */
export async function resetMissionContent(req, res) {
  const level = await levelOf(req.params.id);
  const body = onlyKeys(req.body, ['revision']);
  await publishVersion(req, level, { kind: 'reset', changes: [], maxXP: null, revision: body.revision });
  res.json(await editorView(level));
}

/**
 * POST /api/missions/:id/content/pictures  { image, small }: a photo for the
 * level. The browser made it at most 2000 px and a 1000 px copy; the server
 * checks the real type and size and removes the metadata again.
 */
export async function uploadMissionPicture(req, res) {
  const level = await levelOf(req.params.id);
  const { image, small } = onlyKeys(req.body, ['image', 'small']);
  const main = preparePicture(image, { what: 'photo', maxBytes: MAX_MAIN_BYTES, maxSide: PHOTO_RULES.longSide });
  const long = Math.max(main.width, main.height);
  if (long < PHOTO_RULES.blockBelow) {
    const error = httpError(400, `This photo is too small (${main.width} by ${main.height}). The long side needs ${PHOTO_RULES.blockBelow} pixels or more.`);
    error.code = 'photo_too_small';
    throw error;
  }
  const variant = small ? preparePicture(small, { what: 'small photo', maxBytes: MAX_SMALL_BYTES, maxSide: PHOTO_RULES.smallSide }) : null;
  const key = crypto.randomBytes(12).toString('hex');
  await MissionPicture.create({
    _id: key, missionId: level.mission._id, type: main.type, data: main.bytes, width: main.width, height: main.height,
    ...(variant ? { small: variant.bytes, smallType: variant.type } : {}), bytes: main.bytes.length, createdBy: req.user?._id,
  });
  const src = `/api/mission-pictures/${key}`;
  res.status(201).json({
    src, small: `${src}?size=small`, width: main.width, height: main.height, bytes: main.bytes.length,
    ...(long < PHOTO_RULES.warnBelow ? { warning: `This photo is a bit small (${main.width} by ${main.height}). ${PHOTO_RULES.warnBelow} pixels or more looks sharper.` } : {}),
  });
}

/** GET /api/mission-pictures/:key[?size=small]: the bytes, for <img> tags. A picture never changes, so it is cached for a year. */
export async function serveMissionPicture(req, res) {
  const key = String(req.params.key ?? '');
  if (!/^[a-f0-9]{24}$/.test(key)) throw httpError(404, 'Picture not found.');
  const wantSmall = req.query.size === 'small';
  const picture = await MissionPicture.findById(key).select(wantSmall ? 'small smallType' : 'type data').lean()
    .then((p) => (p && wantSmall && !p.small ? MissionPicture.findById(key).select('type data').lean() : p));
  if (!picture) throw httpError(404, 'Picture not found.');
  const bytes = picture.small ?? picture.data;
  res.set({
    'Content-Type': picture.small ? picture.smallType : picture.type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
  res.send(Buffer.from(bytes.buffer ?? bytes));
}

const slug = (v) => String(v).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** POST /api/mission-terms  { kind, name, meaning, sign } (admin only): a new approved symptom or disease. */
export async function addMissionTerm(req, res) {
  const { kind, name, meaning, sign } = onlyKeys(req.body, ['kind', 'name', 'meaning', 'sign']);
  if (kind !== 'symptom' && kind !== 'disease') throw httpError(400, 'Choose symptom or disease.');
  const clean = (v, limit, what) => {
    const t = String(v ?? '').replace(/\s+/g, ' ').trim();
    if (/<\s*\/?\s*[a-z!]/i.test(t)) throw httpError(400, `The ${what} is plain text only.`);
    if (t.length > limit) throw httpError(400, `The ${what} can have up to ${limit} characters.`);
    return t;
  };
  const label = clean(name, 40, 'name');
  if (!label) throw httpError(400, 'Write the name.');
  const explain = clean(meaning, 80, 'meaning');
  if (kind === 'symptom' && !explain) throw httpError(400, 'Write what the symptom means.');
  const id = slug(label);
  if (!id) throw httpError(400, 'Use letters in the name.');
  const terms = await approvedTerms();
  const list = kind === 'symptom' ? terms.symptoms : terms.diseases;
  if (list.some((t) => t.id === id || String(t.label ?? t.name).toLowerCase() === label.toLowerCase())) throw httpError(409, 'That term is already in the list.');
  const term = kind === 'symptom' ? { id, label, meaning: explain, kind: sign ? 'sign' : 'symptom' } : { id, name: label };
  await MissionTerm.create({ _id: `${kind}:${id}`, kind, term, createdBy: req.user?._id });
  await logActivity({ entityType: 'settings', entityTitle: label, action: 'create', actor: actorOf(req.user), summary: `Added the ${kind} "${label}" to the approved list of the Plant Clinic.` });
  res.status(201).json(await approvedTerms());
}
