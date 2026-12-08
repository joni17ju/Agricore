import { ActivityLog } from '../models/index.js';
import { httpError, toObjectId } from '../utils/http.js';
import { withActorNames } from '../utils/editorNames.js';

/**
 * GET /api/activity-log           filters: action, actorId, entityType, q (item), from, to, page, limit
 * GET /api/activity-log/export    the same filters, as a CSV file
 * GET /api/activity-log/options   the actions and people to filter by
 * For the admin and instructors who can edit course content.
 */
const PAGE_MAX = 100;
const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function filterFrom(query) {
  const filter = {};
  if (query.action) filter.action = String(query.action);
  if (query.entityType) filter.entityType = String(query.entityType);
  if (query.actorId) filter.actorId = query.actorId === 'system' ? null : toObjectId(query.actorId, 'actorId');
  if (query.q) filter.entityTitle = new RegExp(escapeRegex(String(query.q).slice(0, 80)), 'i');
  const at = {};
  if (query.from) {
    const d = new Date(String(query.from));
    if (Number.isNaN(d.getTime())) throw httpError(400, 'from must be a date.');
    at.$gte = d;
  }
  if (query.to) {
    const d = new Date(String(query.to));
    if (Number.isNaN(d.getTime())) throw httpError(400, 'to must be a date.');
    // A date with no time means the whole of that day.
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) d.setUTCHours(23, 59, 59, 999);
    at.$lte = d;
  }
  if (Object.keys(at).length) filter.at = at;
  return filter;
}

const FIELDS = 'entityType entityId entityTitle action actorId actorName actorRole at summary changedFields details';

export async function listActivity(req, res) {
  const filter = filterFrom(req.query);
  const limit = Math.min(PAGE_MAX, Math.max(1, Number(req.query.limit) || 25));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [total, items] = await Promise.all([
    ActivityLog.countDocuments(filter),
    ActivityLog.find(filter).select(FIELDS).sort({ at: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
  ]);
  // The current account name when it still exists, and a role badge (Admin, Instructor, System).
  const named = await withActorNames(items, { idKey: 'actorId', nameKey: 'actorName', roleKey: 'actorRole' });
  res.json({ items: named, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
}

export async function activityOptions(req, res) {
  const [actions, actors] = await Promise.all([
    ActivityLog.distinct('action'),
    ActivityLog.aggregate([{ $group: { _id: '$actorId', name: { $last: '$actorName' } } }, { $sort: { name: 1 } }]),
  ]);
  res.json({ actions: actions.sort(), actors: actors.map((a) => ({ id: a._id ? String(a._id) : 'system', name: a.name })) });
}

/** A CSV cell: quoted, and a leading = + - @ is made harmless for spreadsheets. */
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function exportActivity(req, res) {
  const filter = filterFrom(req.query);
  const rows = await ActivityLog.find(filter).select(FIELDS).sort({ at: -1, _id: -1 }).limit(20000).lean();
  const lines = [['Date', 'User', 'Role', 'Action', 'Item type', 'Item', 'Summary', 'Changed fields'].map(csvCell).join(',')];
  for (const r of rows) {
    lines.push([new Date(r.at).toISOString(), r.actorName, r.actorRole, r.action, r.entityType, r.entityTitle, r.summary, (r.changedFields ?? []).join(' ')].map(csvCell).join(','));
  }
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="agricore-activity-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`﻿${lines.join('\r\n')}\r\n`);
}
