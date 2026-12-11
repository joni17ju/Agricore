import { ActivityLog, Lesson, Mission, Module } from '../models/index.js';
import { formatSectionLabel } from '../utils/sectionLabel.js';
import { withArchived } from '../models/archivable.js';
import { GAME_SETTINGS } from '../constants/gameSettings.js';
import { httpError, toObjectId } from '../utils/http.js';
import { withActorNames } from '../utils/editorNames.js';

/**
 * The history of ONE module: changes to the module itself, to any of its
 * lessons (archived ones too) and to the game settings of any of its levels.
 *
 * GET /api/modules/:moduleId/activity          kind=all|module|lessons|settings, lessonId, actorId, cursor, limit
 * GET /api/modules/:moduleId/activity/export   the same filters, as a CSV file
 *
 * For the admin and instructors who can edit course content. The log keeps
 * field names only, never content, answers or secrets.
 */
const PAGE_MAX = 50;
const KINDS = ['all', 'module', 'lessons', 'settings'];

/** The module, its lessons and its levels (numbered across the module, as on the Game settings page). */
async function moduleScope(moduleId) {
  const id = toObjectId(moduleId, 'module id');
  const module = await Module.findById(id).setOptions(withArchived).select('title').lean();
  if (!module) throw httpError(404, 'Module not found.');
  const lessons = await Lesson.find({ moduleId: id }).setOptions(withArchived).select('title lessonNumber archivedAt').sort({ lessonNumber: 1 }).lean();
  const missions = await Mission.find({ lessonId: { $in: lessons.map((l) => l._id) } }).select('lessonId levelNumber').lean();
  const lessonOrder = new Map(lessons.map((l, i) => [String(l._id), i]));
  missions.sort((a, b) => lessonOrder.get(String(a.lessonId)) - lessonOrder.get(String(b.lessonId)) || a.levelNumber - b.levelNumber);
  const levelOf = new Map(missions.map((m, i) => [String(m._id), i + 1]));
  return { id, module, lessons, missionIds: missions.map((m) => m._id), levelOf };
}

function filterFrom(query, scope) {
  const kind = KINDS.includes(String(query.kind ?? 'all')) ? String(query.kind ?? 'all') : null;
  if (!kind) throw httpError(400, 'kind must be all, module, lessons or settings.');
  const parts = [];
  if (kind === 'all' || kind === 'module') parts.push({ entityType: 'module', entityId: scope.id });
  if (kind === 'all' || kind === 'lessons') {
    let ids = scope.lessons.map((l) => l._id);
    if (query.lessonId) {
      const lessonId = String(query.lessonId);
      ids = ids.filter((l) => String(l) === lessonId);
      if (!ids.length) throw httpError(400, 'That lesson is not in this module.');
    }
    parts.push({ entityType: 'lesson', entityId: { $in: ids } });
  }
  if (kind === 'all' || kind === 'settings') {
    parts.push({ entityType: 'gameSettings', $or: [{ 'details.moduleId': scope.id }, { entityId: { $in: scope.missionIds } }] });
  }
  const filter = { $or: parts };
  if (query.actorId) filter.actorId = query.actorId === 'system' ? null : toObjectId(query.actorId, 'actorId');
  return filter;
}

/** "Load more": entries older than the last one shown. */
function cursorFilter(cursor) {
  if (!cursor) return null;
  const [time, id] = String(cursor).split('_');
  const at = new Date(Number(time));
  if (Number.isNaN(at.getTime())) throw httpError(400, 'Invalid cursor.');
  const lastId = toObjectId(id, 'cursor');
  return { $or: [{ at: { $lt: at } }, { at, _id: { $lt: lastId } }] };
}

const FIELDS = 'entityType entityId entityTitle action actorId actorName actorRole at summary changedFields details';
const TYPE = { create: 'created', edit: 'edited', restore: 'restored', archive: 'archived', unarchive: 'unarchived', baseline: 'original', settings: 'settings' };
const say = (v) => (typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v));
const lower = (label) => label.charAt(0).toLowerCase() + label.slice(1);

/** A short sentence in easy words, without the person's name ("edited the lesson Rice pests"). */
export function sentenceOf(entry, levelOf) {
  const thing = `the ${entry.entityType === 'module' ? 'module' : 'lesson'} ${entry.entityTitle}`;
  switch (entry.action) {
    case 'create': return `created ${thing}`;
    case 'restore': {
      const number = /version (\d+)/i.exec(entry.summary ?? '')?.[1];
      return number ? `restored version ${number} of ${thing}` : `restored an older version of ${thing}`;
    }
    case 'archive': return `archived ${thing}`;
    case 'unarchive': return `brought back ${thing}`;
    case 'baseline': return `saved the original ${entry.entityType === 'module' ? 'module' : 'lesson'} ${entry.entityTitle}`;
    case 'settings': {
      const level = levelOf.get(String(entry.entityId));
      const where = level ? `Level ${level}` : 'a level';
      const section = entry.details?.sectionName ? ` for ${formatSectionLabel(entry.details, { inline: true })}` : '';
      const changes = entry.details?.changes ?? [];
      if (!changes.length) return `changed the game settings of ${where}${section}`;
      const parts = changes.map((c) => {
        if (c.key === 'published') return `${c.to ? 'showed' : 'hid'} ${where}`;
        return `changed the ${lower(GAME_SETTINGS[c.key]?.label ?? c.label ?? c.key)} of ${where} to ${say(c.to)}`;
      });
      return `${parts.join(', ')}${section}`;
    }
    default:
      if (entry.entityType === 'module' && (entry.changedFields ?? []).includes('game')) return `changed the game of ${thing}`;
      return `edited ${thing}`;
  }
}

async function shape(items, scope) {
  const named = await withActorNames(items, { idKey: 'actorId', nameKey: 'actorName', roleKey: 'actorRole' });
  return named.map((e) => ({
    _id: e._id,
    at: e.at,
    type: TYPE[e.action] ?? 'edited',
    entityType: e.entityType,
    entityId: e.entityId,
    entityTitle: e.entityTitle,
    lessonId: e.entityType === 'lesson' ? e.entityId : null,
    actorId: e.actorId,
    actorName: e.actorName,
    role: e.role ?? e.actorRole,
    sentence: sentenceOf(e, scope.levelOf),
    changedFields: e.changedFields ?? [],
  }));
}

export async function moduleActivity(req, res) {
  const scope = await moduleScope(req.params.moduleId);
  const filter = filterFrom(req.query, scope);
  const after = cursorFilter(req.query.cursor);
  const limit = Math.min(PAGE_MAX, Math.max(1, Number(req.query.limit) || 20));
  const [total, rows] = await Promise.all([
    ActivityLog.countDocuments(filter),
    ActivityLog.find(after ? { $and: [filter, after] } : filter).select(FIELDS).sort({ at: -1, _id: -1 }).limit(limit + 1).lean(),
  ]);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  const body = {
    module: { _id: scope.id, title: scope.module.title },
    items: await shape(page, scope),
    total,
    nextCursor: rows.length > limit && last ? `${new Date(last.at).getTime()}_${last._id}` : null,
  };
  // The lessons and people to filter by, with the first page only.
  if (!req.query.cursor) {
    body.lessons = scope.lessons.map((l) => ({ _id: l._id, title: l.title, lessonNumber: l.lessonNumber, archived: Boolean(l.archivedAt) }));
    const everyone = filterFrom({ kind: 'all' }, scope);
    const actors = await ActivityLog.aggregate([{ $match: everyone }, { $sort: { at: 1 } }, { $group: { _id: '$actorId', name: { $last: '$actorName' }, role: { $last: '$actorRole' } } }]);
    const shown = await withActorNames(actors.map((a) => ({ actorId: a._id, actorName: a.name, actorRole: a.role })), { idKey: 'actorId', nameKey: 'actorName', roleKey: 'actorRole' });
    body.people = shown.map((a) => ({ id: a.actorId ? String(a.actorId) : 'system', name: a.actorName })).sort((a, b) => a.name.localeCompare(b.name));
  }
  res.json(body);
}

/** A CSV cell: quoted, and a leading = + - @ is made harmless for spreadsheets. */
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const ROLE_LABEL = { admin: 'Admin', instructor: 'Instructor', system: 'System' };
const TYPE_LABEL = { created: 'Created', edited: 'Edited', restored: 'Restored', archived: 'Archived', unarchived: 'Brought back', original: 'Original', settings: 'Setting changed' };

export async function exportModuleActivity(req, res) {
  const scope = await moduleScope(req.params.moduleId);
  const filter = filterFrom(req.query, scope);
  const rows = await shape(await ActivityLog.find(filter).select(FIELDS).sort({ at: -1, _id: -1 }).limit(20000).lean(), scope);
  const lines = [['Date', 'User', 'Role', 'Type', 'What happened', 'Changed fields'].map(csvCell).join(',')];
  for (const r of rows) {
    lines.push([new Date(r.at).toISOString(), r.actorName, ROLE_LABEL[r.role] ?? r.role, TYPE_LABEL[r.type] ?? r.type, `${r.actorName} ${r.sentence}`, r.changedFields.join(' ')].map(csvCell).join(','));
  }
  const slug = String(scope.module.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'module';
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="agricore-history-${slug}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`﻿${lines.join('\r\n')}\r\n`);
}
