/**
 * Student Performance (instructor: own sections; administrator: every section).
 * The scope is checked in utils/studentPerformance.js; no email, password or answer key.
 */
import { buildStudentPerformance, performanceRows, toPerformanceCsv } from '../utils/studentPerformance.js';

export async function getStudentPerformance(req, res) {
  const { _all, ...data } = await buildStudentPerformance(req.user, req.query);
  res.set('Cache-Control', 'no-store');
  res.json(data);
}

export async function exportStudentPerformance(req, res) {
  const { tableAll } = await performanceRows(req.user, req.query);
  const day = new Date().toISOString().slice(0, 10);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="student-performance-${day}.csv"`);
  res.send(`﻿${toPerformanceCsv(tableAll)}`);
}
