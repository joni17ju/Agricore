/**
 * Every place that shows a section's name must show its batch too, through
 * the one helper: formatSectionLabel (frontend/src/utils/sectionLabel.js,
 * backend/utils/sectionLabel.js) or the BatchBadge chip
 * (frontend/src/components/common/BatchBadge.jsx).
 *
 * Fails on a section name put on screen or in a message without them:
 *   - frontend: `{x.sectionName}` in JSX, `${x.sectionName}` in a template,
 *     or `label: x.sectionName` in a list of options;
 *   - backend (notifications, emails, exports): `${x.sectionName}` in a template.
 * Form values, requests to the server, sorting and comparing are not shown,
 * so they are not checked. A line that truly must show the bare name can end
 * with the comment `batch-label: ok (<why>)`.
 *
 *   npm run check:batch-labels
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCAN = [
  { dir: 'frontend/src', ext: /\.(jsx?|mjs)$/, skip: /(^|\/)(services|data)\/|utils\/sectionLabel\.js$|utils\/registerForm\.js$|\.test\./ },
  { dir: 'backend/controllers', ext: /\.js$/, skip: /^$/ },
  { dir: 'backend/utils', ext: /\.js$/, skip: /utils\/sectionLabel\.js$/ },
  { dir: 'backend/mail', ext: /\.js$/, skip: /^$/ },
];
const HELPER = /formatSectionLabel|BatchBadge|sectionLabelById|batch-label: ok/;
// A section name being shown: in JSX braces, in a template, or as an option label.
const SHOWN = [
  /\{[^{}]*\b\w+(\?\.|\.)sectionName\b[^{}]*\}/,
  /\$\{[^}]*\bsectionName\b[^}]*\}/,
  /\blabel:\s*[^,}]*\bsectionName\b/,
];
// Not shown: form state, values sent to the server, sorting, comparing, ids.
const NOT_SHOWN = [
  /value=\{form\.sectionName\}/,
  /\bupdate\('sectionName'\)/,
  /errors\.sectionName/,
  /\bsectionName:\s/,
  /localeCompare|toLowerCase\(\)\s*===|\.trim\(\)\.toLowerCase\(\)/,
  /new RegExp\(/,
  /<option key=\{s\._id\} value=\{s\.sectionName\} \/>/, // the datalist value is what the instructor types
];

const problems = [];
const places = new Set();
function walk(dir, rule) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, rule); continue; }
    const rel = path.relative(ROOT, p).replace(/\\/g, '/');
    if (!rule.ext.test(e.name) || rule.skip.test(rel)) continue;
    fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      if (/formatSectionLabel|BatchBadge|sectionLabelById/.test(line) && !/^\s*import /.test(line)) places.add(rel);
      if (!/sectionName/.test(line) || HELPER.test(line)) return;
      if (!SHOWN.some((re) => re.test(line))) return;
      if (NOT_SHOWN.some((re) => re.test(line)) && !/\{[^{}]*\.sectionName\}\s*</.test(line)) return;
      problems.push(`${rel}:${i + 1}: a section name is shown without its batch (use formatSectionLabel or BatchBadge): ${line.trim().slice(0, 140)}`);
    });
  }
}
for (const rule of SCAN) walk(path.join(ROOT, rule.dir), rule);

if (problems.length) {
  for (const p of problems) console.log(`error: ${p}`);
  console.log(`${problems.length} section name(s) shown without the batch.`);
  process.exit(1);
}
console.log(`Batch labels OK: every section name is shown with its batch (${places.size} files use the helper).`);
if (process.argv.includes('--list')) for (const p of [...places].sort()) console.log(`  ${p}`);
