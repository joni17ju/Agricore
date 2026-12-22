/**
 * Builds the report files: Excel (.xlsx, with exceljs) and CSV (UTF-8 with BOM). Shared by the
 * admin and instructor exports. The rows come from utils/gradebook.js, so the files show the same
 * numbers as the pages. Never a password, hash, token or section code.
 */
import ExcelJS from 'exceljs';
import { csvCell } from './classDashboard.js';
import { PASS_MARK } from './studentStatus.js';
import { REMARKS, REMARKS_HELP } from './gradebook.js';

export const COURSE_LINE = 'Principles of Crop Protection I, BS Agriculture, Davao Oriental State University';
export const PRIVACY_NOTE = 'This file has student information. Keep it private.';
export const TYPES = ['gradebook', 'progress', 'students'];
export const FORMATS = ['xlsx', 'csv'];

const GREEN = 'FF0E4D2C';
const GREEN_TEXT = 'FF0B3A22';
const ZEBRA = 'FFF3F8F4';
const BORDER = 'FFD5DED8';
const PASS_FILL = 'FFDCF2E3';
const FAIL_FILL = 'FFFBE1E1';
const BLANK_FILL = 'FFEDEDED';
const REMARK_FILLS = Object.freeze({
  [REMARKS.PASSED]: PASS_FILL,
  [REMARKS.IN_PROGRESS]: 'FFE3EEF9',
  [REMARKS.NEEDS_HELP]: FAIL_FILL,
  [REMARKS.NOT_STARTED]: BLANK_FILL,
});

/* ---------- Dates and file names ---------- */

/** "December 22, 2026, 3:15 PM" in Asia/Manila. */
export function manilaStamp(date = new Date()) {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', month: 'long', day: 'numeric', year: 'numeric' }).format(date);
  const time = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }).format(date);
  return `${day}, ${time}`;
}

/** YYYY-MM-DD in Asia/Manila. */
export function manilaDay(date) {
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date));
}

/** Only letters, digits and single hyphens: "A.Y. 2026-2027" becomes "AY2026-2027", "BSA 1-A" becomes "BSA-1-A". */
export function safeFilePart(text) {
  return String(text ?? '')
    .replace(/A\.Y\.\s*/gi, 'AY')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'All';
}

const TYPE_NAMES = { gradebook: 'Gradebook', progress: 'Progress', students: 'StudentList', student: 'StudentReport' };

/** AgriCore_Gradebook_<Section or All>_<A.Y.>_<YYYY-MM-DD>.<ext>. Built on the server only. */
export function exportFileName({ type, section, batch, format, now = new Date() }) {
  const batchPart = batch && !/^all batches$/i.test(batch) ? safeFilePart(batch) : 'AllBatches';
  return `AgriCore_${TYPE_NAMES[type]}_${safeFilePart(section)}_${batchPart}_${manilaDay(now)}.${format}`;
}

/* ---------- Columns ---------- */

const scoreOrBlank = (value) => (typeof value === 'number' ? value : null);

/** The gradebook columns: names first, one score column per module, then the totals. */
export function gradebookColumns(modules) {
  return [
    { header: 'No.', kind: 'int', get: (r) => r.no },
    { header: 'Last name', kind: 'name', get: (r) => r.lastName },
    { header: 'First name', kind: 'name', get: (r) => r.firstName },
    { header: 'Email', kind: 'text', get: (r) => r.email },
    { header: 'Section', kind: 'text', get: (r) => r.section },
    { header: 'Batch (A.Y.)', kind: 'text', get: (r) => r.batch },
    ...modules.map((m) => ({ header: `M${m.moduleNumber}`, title: m.title, kind: 'score', get: (r) => scoreOrBlank(r.scores[String(m._id)]) })),
    { header: 'Missions average', kind: 'score', get: (r) => scoreOrBlank(r.missionsAverage) },
    { header: 'Overall average', kind: 'score', get: (r) => scoreOrBlank(r.overall) },
    { header: 'Total XP', kind: 'xp', get: (r) => r.xp ?? 0 },
    { header: 'Completion %', kind: 'percent', get: (r) => r.completion ?? 0 },
    { header: 'Remarks', kind: 'remarks', get: (r) => r.remarks },
    { header: 'Last active', kind: 'date', get: (r) => manilaDay(r.lastActiveAt) },
  ];
}

export const PROGRESS_COLUMNS = [
  { header: 'Section', kind: 'name', get: (r) => r.section },
  { header: 'Batch (A.Y.)', kind: 'text', get: (r) => r.batch },
  { header: 'Students', kind: 'xp', get: (r) => r.students },
  { header: 'Average score', kind: 'score', get: (r) => scoreOrBlank(r.averageScore) },
  { header: 'Completion %', kind: 'percent', get: (r) => r.completion ?? 0 },
  { header: 'Passed', kind: 'xp', get: (r) => r.passed },
  { header: 'Needs help', kind: 'xp', get: (r) => r.needsHelp },
  { header: 'Total XP', kind: 'xp', get: (r) => r.totalXP },
];

export const STUDENT_LIST_COLUMNS = [
  { header: 'No.', kind: 'int', get: (r) => r.no },
  { header: 'Last name', kind: 'name', get: (r) => r.lastName },
  { header: 'First name', kind: 'name', get: (r) => r.firstName },
  { header: 'Email', kind: 'text', get: (r) => r.email },
  { header: 'Section', kind: 'text', get: (r) => r.section },
  { header: 'Batch (A.Y.)', kind: 'text', get: (r) => r.batch },
  { header: 'Completion %', kind: 'percent', get: (r) => r.completion ?? 0 },
  { header: 'Total XP', kind: 'xp', get: (r) => r.xp ?? 0 },
  { header: 'Remarks', kind: 'remarks', get: (r) => r.remarks },
  { header: 'Last active', kind: 'date', get: (r) => manilaDay(r.lastActiveAt) },
];

/* ---------- CSV ---------- */

/** CSV: UTF-8 with BOM, header row only, dot decimals, ISO dates, blanks for missing, formula safe. */
export function toCsv(columns, rows) {
  const cell = (col, row) => {
    const value = col.get(row);
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return String(value);
    return csvCell(value);
  };
  const lines = [columns.map((c) => csvCell(c.header)).join(','), ...rows.map((row) => columns.map((c) => cell(c, row)).join(','))];
  return `﻿${lines.join('\r\n')}\r\n`;
}

/* ---------- Excel ---------- */

const thin = { style: 'thin', color: { argb: BORDER } };
const BOX = { top: thin, left: thin, bottom: thin, right: thin };
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const FORMATS_BY_KIND = { score: '0.0', xp: '#,##0', percent: '0%', int: '0' };
const colName = (n) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

function excelValue(col, row) {
  const value = col.get(row);
  if (value === null || value === undefined || value === '') return null;
  if (col.kind === 'percent') return Number(value) / 100;
  return value;
}

function widthOf(col, rows) {
  const longest = rows.reduce((max, r) => Math.max(max, String(col.get(r) ?? '').length), 0);
  const head = Math.max(...col.header.split(' ').map((w) => w.length));
  const base = col.kind === 'int' ? 7 : col.kind === 'score' || col.kind === 'percent' || col.kind === 'xp' ? 10 : 11;
  return Math.min(Math.max(base, longest + 2, head + 3), col.kind === 'text' ? 34 : 28);
}

function titleBlock(ws, lines, span) {
  lines.forEach((text, i) => {
    const cell = ws.getCell(i + 1, 1);
    cell.value = text;
    cell.font = i === 0 ? { bold: true, size: 16, color: { argb: GREEN_TEXT } } : { size: 11, color: { argb: 'FF333333' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    if (span > 1) ws.mergeCells(i + 1, 1, i + 1, span);
  });
  ws.getRow(1).height = 24;
}

function styleHeader(row, count) {
  row.height = 32;
  for (let c = 1; c <= count; c += 1) {
    const cell = row.getCell(c);
    cell.fill = fill(GREEN);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BOX;
  }
}

/**
 * One styled table sheet: title block (rows 1 to 4), a blank row, the header, the data with
 * zebra stripes, score colors, frozen panes and an auto filter. `summary` adds formula rows.
 */
export function addTableSheet(wb, { name, titleLines, columns, rows, freezeCols = 0, summary = false, stamp }) {
  const headerRow = titleLines.length + 2;
  const ws = wb.addWorksheet(name, {
    views: [{ state: 'frozen', xSplit: freezeCols, ySplit: headerRow, showGridLines: false }],
    pageSetup: {
      orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: `${headerRow}:${headerRow}`,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });
  ws.headerFooter.oddFooter = `&LExported on ${stamp}&RPage &P of &N`;
  titleBlock(ws, titleLines, Math.min(columns.length, 8));
  columns.forEach((col, i) => { ws.getColumn(i + 1).width = widthOf(col, rows); });

  const head = ws.getRow(headerRow);
  columns.forEach((col, i) => {
    head.getCell(i + 1).value = col.header;
    if (col.title) head.getCell(i + 1).note = col.title;
  });
  styleHeader(head, columns.length);

  const first = headerRow + 1;
  rows.forEach((row, index) => {
    const r = ws.getRow(first + index);
    columns.forEach((col, i) => {
      const cell = r.getCell(i + 1);
      cell.value = excelValue(col, row);
      cell.border = BOX;
      cell.alignment = { vertical: 'middle', horizontal: col.kind === 'name' || col.kind === 'text' ? 'left' : 'center' };
      if (FORMATS_BY_KIND[col.kind]) cell.numFmt = FORMATS_BY_KIND[col.kind];
      if (col.kind === 'remarks' && REMARK_FILLS[cell.value]) {
        cell.fill = fill(REMARK_FILLS[cell.value]);
        cell.font = { bold: true, color: { argb: GREEN_TEXT } };
      } else if (index % 2 === 1) {
        cell.fill = fill(ZEBRA);
      }
    });
  });
  const last = first + Math.max(rows.length, 1) - 1;

  // Score colors: blank gray, below the pass mark light red, at or above light green.
  columns.forEach((col, i) => {
    if (col.kind !== 'score') return;
    const letter = colName(i + 1);
    const ref = `${letter}${first}`;
    ws.addConditionalFormatting({
      ref: `${letter}${first}:${letter}${last}`,
      rules: [
        { type: 'expression', priority: 1, formulae: [`LEN(TRIM(${ref}))=0`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: BLANK_FILL } } } },
        { type: 'expression', priority: 2, formulae: [`AND(ISNUMBER(${ref}),${ref}<${PASS_MARK})`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: FAIL_FILL } } } },
        { type: 'expression', priority: 3, formulae: [`AND(ISNUMBER(${ref}),${ref}>=${PASS_MARK})`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: PASS_FILL } } } },
      ],
    });
  });
  ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow + rows.length, column: columns.length } };

  if (summary) addSummaryRows(ws, columns, rows, { first, last, labelCol: freezeCols >= 2 ? 2 : 1 });
  return ws;
}

/** Real formulas under the table, so totals update when a teacher edits a score. */
function addSummaryRows(ws, columns, rows, { first, last, labelCol }) {
  const start = last + 2;
  const label = (rowNo, text) => {
    const cell = ws.getCell(rowNo, labelCol);
    cell.value = text;
    cell.font = { bold: true, color: { argb: GREEN_TEXT } };
  };
  label(start, 'Class average');
  columns.forEach((col, i) => {
    if (col.kind !== 'score') return;
    const letter = colName(i + 1);
    const values = rows.map((r) => col.get(r)).filter((v) => typeof v === 'number');
    const result = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : '';
    const cell = ws.getCell(start, i + 1);
    cell.value = { formula: `IFERROR(ROUND(AVERAGE(${letter}${first}:${letter}${last}),1),"")`, result };
    cell.numFmt = '0.0';
    cell.font = { bold: true };
    cell.alignment = { horizontal: 'center' };
    cell.border = { top: { style: 'medium', color: { argb: GREEN } } };
  });
  const nameLetter = colName(labelCol);
  label(start + 1, 'Number of students');
  ws.getCell(start + 1, labelCol + 1).value = { formula: `COUNTA(${nameLetter}${first}:${nameLetter}${last})`, result: rows.length };
  const remarksAt = columns.findIndex((c) => c.kind === 'remarks');
  if (remarksAt >= 0) {
    const letter = colName(remarksAt + 1);
    label(start + 2, 'Passed');
    ws.getCell(start + 2, labelCol + 1).value = { formula: `COUNTIF(${letter}${first}:${letter}${last},"${REMARKS.PASSED}")`, result: rows.filter((r) => r.remarks === REMARKS.PASSED).length };
  }
  for (let r = start + 1; r <= start + 2; r += 1) ws.getCell(r, labelCol + 1).alignment = { horizontal: 'center' };
}

/** The Notes sheet: how the numbers are made, and the privacy note. */
export function addNotesSheet(wb, extra = []) {
  const ws = wb.addWorksheet('Notes', { views: [{ showGridLines: false }] });
  ws.getColumn(1).width = 110;
  const lines = [
    ['How to read this file', true],
    [`Pass mark: ${PASS_MARK}.`],
    ['Module score (M1, M2 ...): the average of the student\'s best score on each mission level of that module. Blank means the module is not started yet (it is not a zero).'],
    ['Missions average: the average of every mission try.'],
    ['Overall average: the average of the best score on every mission level. It is the same "Average score" shown on Student Performance.'],
    ['Completion %: lessons finished out of all published lessons.'],
    ['Only published modules and real student accounts are counted.'],
    ['', false],
    ['Remarks', true],
    ...Object.entries(REMARKS_HELP).map(([key, text]) => [`${key}: ${text}`]),
    ['', false],
    ['There is no grade equivalent in this file. A grading scale can be added if the instructor provides one.'],
    ...extra.map((text) => [text]),
    ['', false],
    ['Privacy', true],
    [PRIVACY_NOTE],
  ];
  lines.forEach(([text, bold], i) => {
    const cell = ws.getCell(i + 1, 1);
    cell.value = text;
    cell.alignment = { wrapText: true, vertical: 'top' };
    if (bold) cell.font = { bold: true, size: 13, color: { argb: GREEN_TEXT } };
  });
  return ws;
}

export function newWorkbook(author) {
  const wb = new ExcelJS.Workbook();
  wb.creator = author || 'AgriCore';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;
  return wb;
}

/** The four title lines. */
export function titleLines({ title, batch, section, by, now }) {
  return [title, COURSE_LINE, `Batch: ${batch} | Section: ${section}`, `Exported on: ${manilaStamp(now)} by ${by}`];
}

/** Builds the Excel or CSV file for a report type from gradebook data. */
export async function buildReportFile({ type, format, data, by, now = new Date() }) {
  const { grades, modules, scopeLabel } = data;
  const stamp = manilaStamp(now);
  const meta = { batch: scopeLabel.batch, section: scopeLabel.section, by, now };
  const defs = {
    gradebook: { title: 'AgriCore Gradebook', sheet: 'Gradebook', columns: gradebookColumns(modules), rows: grades, freezeCols: 3, summary: true },
    progress: { title: 'AgriCore Progress per Section', sheet: 'Progress', columns: PROGRESS_COLUMNS, rows: data.summary, freezeCols: 1, summary: false },
    students: { title: 'AgriCore Student List', sheet: 'Students', columns: STUDENT_LIST_COLUMNS, rows: grades, freezeCols: 3, summary: false },
  };
  const def = defs[type];
  const rowCount = def.rows.length;
  if (format === 'csv') return { body: toCsv(def.columns, def.rows), rowCount, contentType: 'text/csv; charset=utf-8' };

  const wb = newWorkbook(by);
  addTableSheet(wb, { name: def.sheet, titleLines: titleLines({ ...meta, title: def.title }), columns: def.columns, rows: def.rows, freezeCols: def.freezeCols, summary: def.summary, stamp });
  if (type === 'gradebook') {
    addTableSheet(wb, { name: 'Summary', titleLines: titleLines({ ...meta, title: 'AgriCore Summary per Section' }), columns: PROGRESS_COLUMNS, rows: data.summary, freezeCols: 1, stamp });
  }
  addNotesSheet(wb);
  return { body: Buffer.from(await wb.xlsx.writeBuffer()), rowCount, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
}

/* ---------- One student's report ---------- */

export const STUDENT_REPORT_COLUMNS = [
  { header: 'Module', kind: 'text', get: (r) => r.module },
  { header: 'Module title', kind: 'name', get: (r) => r.title },
  { header: 'Module score', kind: 'score', get: (r) => scoreOrBlank(r.score) },
  { header: 'Lessons finished', kind: 'text', get: (r) => `${r.lessonsDone} of ${r.lessonsTotal}` },
  { header: 'Levels passed', kind: 'text', get: (r) => `${r.levelsPassed} of ${r.levelsTotal}` },
  { header: 'Status', kind: 'text', get: (r) => r.status },
];

const CSV_STUDENT_COLUMNS = [
  { header: 'Last name', get: (r) => r.grade.lastName },
  { header: 'First name', get: (r) => r.grade.firstName },
  { header: 'Section', get: (r) => r.grade.section },
  { header: 'Batch (A.Y.)', get: (r) => r.grade.batch },
  { header: 'Module', get: (r) => r.module },
  { header: 'Module title', get: (r) => r.title },
  { header: 'Module score', get: (r) => scoreOrBlank(r.score) },
  { header: 'Lessons finished', get: (r) => r.lessonsDone },
  { header: 'Lessons total', get: (r) => r.lessonsTotal },
  { header: 'Levels passed', get: (r) => r.levelsPassed },
  { header: 'Levels total', get: (r) => r.levelsTotal },
  { header: 'Missions average', get: (r) => scoreOrBlank(r.grade.missionsAverage) },
  { header: 'Overall average', get: (r) => scoreOrBlank(r.grade.overall) },
  { header: 'Total XP', get: (r) => r.grade.xp ?? 0 },
  { header: 'Completion %', get: (r) => r.grade.completion ?? 0 },
  { header: 'Remarks', get: (r) => r.grade.remarks },
  { header: 'Last active', get: (r) => manilaDay(r.grade.lastActiveAt) },
];

/** The module rows of one student, from the analysis row (published modules only). */
export function studentModuleRows(row, grade, course) {
  return course.modules.map((m) => {
    const state = row.chain.modules.find((x) => x.moduleId === String(m._id)) ?? {};
    const done = state.completedLessons ?? 0;
    const total = state.totalLessons ?? 0;
    const status = state.isCleared ? 'Cleared' : done === 0 && !grade.scores[String(m._id)] ? 'Not started' : 'In progress';
    return {
      module: `Module ${m.moduleNumber}`,
      title: m.title,
      score: grade.scores[String(m._id)] ?? null,
      lessonsDone: done,
      lessonsTotal: total,
      levelsPassed: state.passedLevels ?? 0,
      levelsTotal: state.totalLevels ?? 0,
      status,
      grade,
    };
  });
}

/** One student's report: a profile block, then one row per module (Excel), or module rows (CSV). */
export async function buildStudentFile({ format, grade, modules, by, now = new Date() }) {
  if (format === 'csv') return { body: toCsv(CSV_STUDENT_COLUMNS, modules), rowCount: 1, contentType: 'text/csv; charset=utf-8' };
  const wb = newWorkbook(by);
  const stamp = manilaStamp(now);
  const lines = titleLines({ title: 'AgriCore Student Report', batch: grade.batch || 'No batch', section: grade.section, by, now });
  addTableSheet(wb, { name: 'Student report', titleLines: [...lines, '', ...profileLines(grade)], columns: STUDENT_REPORT_COLUMNS, rows: modules, freezeCols: 0, stamp });
  addNotesSheet(wb);
  return { body: Buffer.from(await wb.xlsx.writeBuffer()), rowCount: 1, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
}

function profileLines(g) {
  const value = (v, suffix = '') => (v === null || v === undefined ? 'None yet' : `${v}${suffix}`);
  return [
    `Student: ${g.lastName}, ${g.firstName}`,
    `Email: ${g.email || 'None'}`,
    `Overall average: ${value(g.overall)} | Missions average: ${value(g.missionsAverage)} | Pass mark: ${PASS_MARK}`,
    `Total XP: ${(g.xp ?? 0).toLocaleString('en-US')} | Completion: ${value(g.completion, '%')}`,
    `Remarks: ${g.remarks} | Last active: ${manilaDay(g.lastActiveAt) || 'Never'}`,
  ];
}
