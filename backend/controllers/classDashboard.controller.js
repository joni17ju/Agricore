/**
 * Class Dashboard (instructor only). Every handler is scoped to the signed-in instructor's own
 * sections inside utils/classDashboard.js; a section, student or lesson id from the request is
 * never taken on trust. Nothing here returns emails, school ids, passwords or answer keys.
 */
import { User } from '../models/index.js';
import { httpError, toObjectId } from '../utils/http.js';
import { buildClassDashboard, lessonDetail, studentDetail, toCsv } from '../utils/classDashboard.js';

async function signedInInstructor(req) {
  const instructor = await User.findOne({ _id: req.user._id ?? req.user.id, role: 'instructor', status: 'active' })
    .select('assignedSectionIds role').lean();
  if (!instructor) throw httpError(403, 'Only instructors can open the Class Dashboard.');
  return instructor;
}

export async function getClassDashboard(req, res) {
  const instructor = await signedInInstructor(req);
  const { _all, _course, ...data } = await buildClassDashboard(instructor, req.query);
  res.set('Cache-Control', 'no-store');
  res.json(data);
}

export async function exportClassDashboard(req, res) {
  const instructor = await signedInInstructor(req);
  const { _all } = await buildClassDashboard(instructor, req.query);
  const day = new Date().toISOString().slice(0, 10);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="class-dashboard-${day}.csv"`);
  res.send(`﻿${toCsv(_all)}`);
}

export async function getDashboardStudent(req, res) {
  const instructor = await signedInInstructor(req);
  res.set('Cache-Control', 'no-store');
  res.json(await studentDetail(instructor, toObjectId(req.params.studentId, 'student id')));
}

export async function getDashboardLesson(req, res) {
  const instructor = await signedInInstructor(req);
  res.set('Cache-Control', 'no-store');
  res.json(await lessonDetail(instructor, String(toObjectId(req.params.lessonId, 'lesson id')), req.query));
}
