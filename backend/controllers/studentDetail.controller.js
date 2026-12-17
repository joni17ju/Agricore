/**
 * Student detail panel (instructor of the student's section, or the administrator).
 * The checks are in utils/studentDetail.js; ids from the request are never trusted.
 */
import { toObjectId } from '../utils/http.js';
import { avatarImage, sendReminder, studentDetail } from '../utils/studentDetail.js';

const CONTEXT_KEYS = ['list', 'section', 'module', 'range', 'status', 'bucket', 'q', 'sort', 'dir', 'level'];

export async function getStudentDetail(req, res) {
  const context = Object.fromEntries(CONTEXT_KEYS.filter((key) => typeof req.query[key] === 'string').map((key) => [key, req.query[key]]));
  res.set('Cache-Control', 'no-store');
  res.json(await studentDetail(req.user, toObjectId(req.params.id, 'student id'), context));
}

export async function postStudentReminder(req, res) {
  res.json(await sendReminder(req.user, toObjectId(req.params.id, 'student id')));
}

export async function getStudentAvatar(req, res) {
  const { type, bytes } = await avatarImage(req.user, toObjectId(req.params.id, 'student id'));
  res.set('Content-Type', type);
  // The address carries the picture's version (?v=), so a changed picture is a new address.
  res.set('Cache-Control', 'private, max-age=86400');
  res.send(bytes);
}
