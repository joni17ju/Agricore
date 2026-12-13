import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const failures = [];
const runtimeFiles = [];
for (const dir of ['backend/controllers', 'backend/middleware', 'backend/routes', 'backend/utils', 'frontend/src']) {
  const walk = (relative) => {
    for (const entry of fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true })) {
      const file = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(m?js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) runtimeFiles.push(file);
    }
  };
  walk(dir);
}
for (const file of runtimeFiles) {
  const source = read(file);
  if (/\bisAdmin\b|\brequireAdmin\b|['"`]\/admin(?:\/|['"`])/.test(source)) failures.push(`${file}: administrator authorization remains`);
}

for (const [file, routePatterns] of [
  ['backend/routes/module.routes.js', [/router\.(?:post|patch|delete)\('\/modules/, /router\.get\('\/modules\/[^']+\/(?:versions|archived)/]],
  ['backend/routes/lesson.routes.js', [/router\.(?:post|patch|delete)\('\/lessons/, /router\.get\('\/lessons\/[^']+\/(?:versions|archived)/]],
  ['backend/routes/term.routes.js', [/router\.(?:post|patch|delete)\('\/terms/, /router\.get\('\/terms(?:\/|')/]],
  ['backend/routes/user.routes.js', [/router\.(?:get|post|patch)\('\/users\/instructors\/course-access/, /router\.(?:post)\('\/users\/instructor-access-code/]],
]) {
  const source = read(file);
  for (const pattern of routePatterns) {
    for (const line of source.split('\n').filter((item) => pattern.test(item) && !item.includes('requireContentEditor') && !item.includes('...editor') && !item.includes('...viewer'))) {
      if (!source.includes('const editor = [requireAuth, requireRole(\'instructor\'), requireContentEditor]') && !source.includes('const viewer = [requireAuth, requireRole(\'instructor\'), requireContentEditor]')) failures.push(`${file}: Course access route lacks requireContentEditor: ${line.trim()}`);
    }
  }
}

if (failures.length) {
  console.error(`Role check failed:\n${failures.join('\n')}`);
  process.exitCode = 1;
} else console.log(`Role check passed across ${runtimeFiles.length} runtime files and protected route groups.`);
