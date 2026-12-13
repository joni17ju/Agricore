/**
 * Catches imports whose letter case differs from the real file name.
 *
 *   npm run check:imports        (from backend/)
 *
 * Windows and macOS ignore case in file names, so `import './Utils.js'` works
 * there for a file named utils.js, but fails on Linux, where Render (the API)
 * and Vercel (the web app) build. This compares every relative import in the
 * backend and in frontend/src with the exact file names git tracks, and also
 * flags imports of files git does not track (ignored or never committed).
 * Exit code 1 when anything is found.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const tracked = new Set(git('ls-files'));
const lower = new Map([...tracked].map((f) => [f.toLowerCase(), f]));
const SOURCES = [...tracked].filter((f) => /^(backend|frontend\/src|frontend\/scripts)\//.test(f) && /\.(m?js|cjs|jsx)$/.test(f) && !f.includes('node_modules') && fs.existsSync(path.join(ROOT, f)));
const EXT = ['', '.js', '.jsx', '.mjs', '.cjs', '.json', '/index.js', '/index.jsx'];
const IMPORT = /(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\(\s*|export\s[^'"]*?from\s*|import\s+)['"](\.{1,2}\/[^'"?]+)['"]/g;

const caseErrors = [];
const untracked = [];
for (const file of SOURCES) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  for (const m of src.matchAll(IMPORT)) {
    const spec = m[1];
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
    const candidates = EXT.map((e) => base + e);
    if (candidates.some((c) => tracked.has(c))) continue;
    const wrongCase = candidates.map((c) => lower.get(c.toLowerCase())).find(Boolean);
    if (wrongCase) caseErrors.push(`${file}: '${spec}' — the file is ${wrongCase}`);
    else if (!/\/test\//.test(file) && candidates.some((c) => fs.existsSync(path.join(ROOT, c)))) untracked.push(`${file}: '${spec}' — exists here but is not committed (git-ignored?)`);
  }
}

if (caseErrors.length) console.log(`Imports with the wrong letter case (they fail on Linux):\n  ${caseErrors.join('\n  ')}`);
if (untracked.length) console.log(`Imports of files that are not committed:\n  ${untracked.join('\n  ')}`);
if (!caseErrors.length && !untracked.length) console.log(`All ${SOURCES.length} source files: every relative import matches a committed file, letter case included.`);
process.exit(caseErrors.length || untracked.length ? 1 : 0);
