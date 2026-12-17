/**
 * Role check for the three roles (student, instructor, admin).
 *
 *   - No old isAdmin flag anywhere in the running code.
 *   - Every route in routes/admin.routes.js is behind requireAdmin.
 *   - Every write route for shared course content is behind requireContentEditor (admin only).
 *   - A public sign up can never make an admin (the account types list has no admin).
 *   - Nothing public links to /admin/login: only the router, the route guard and the sign out.
 */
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
  if (/\.isAdmin\b|\bisAdmin:/.test(read(file))) failures.push(`${file}: the old isAdmin flag remains`);
}

const routeLines = (file) => read(file).split('\n').filter((line) => /^router\.(get|post|put|patch|delete)\(/.test(line.trim()));

for (const line of routeLines('backend/routes/admin.routes.js')) {
  if (!line.includes('...admin')) failures.push(`backend/routes/admin.routes.js: admin route without the admin guard: ${line.trim()}`);
}
if (!/const admin = \[requireAuth, requireAdmin\]/.test(read('backend/routes/admin.routes.js'))) failures.push('backend/routes/admin.routes.js: the admin guard is not requireAuth + requireAdmin');

for (const [file, patterns] of [
  ['backend/routes/module.routes.js', [/router\.(?:post|patch|delete)\('\/modules/, /router\.get\('\/modules\/[^']+\/(?:versions|archived)/]],
  ['backend/routes/lesson.routes.js', [/router\.(?:post|patch|delete)\('\/lessons(?!\/[^']+\/four-a\/)/, /router\.get\('\/lessons\/[^']+\/(?:versions|archived)/]],
  ['backend/routes/mission.routes.js', [/router\.(?:post|patch|delete)\('\/missions/]],
  ['backend/routes/term.routes.js', [/router\.(?:post|patch|delete)\('\/terms/, /router\.get\('\/terms(?!\/names)/]],
  ['backend/routes/syllabus.routes.js', [/router\.(?:post|patch|put)\('\/syllabus-versions/, /router\.put\('\/terms/]],
  ['backend/routes/gameSettings.routes.js', [/router\.(?:get|put)\('\/game-settings/]],
]) {
  const source = read(file);
  const guarded = (line) => /requireContentEditor|requireContentManager|requireAdmin|\.\.\.(editor|viewer|instructor)\b/.test(line);
  for (const line of routeLines(file).filter((item) => patterns.some((p) => p.test(item)))) {
    if (!guarded(line)) failures.push(`${file}: admin only route without a guard: ${line.trim()}`);
  }
  for (const array of source.match(/const (editor|viewer|instructor) = \[[^\]]*\]/g) ?? []) {
    if (!/requireContentEditor|requireContentManager|requireAdmin/.test(array)) failures.push(`${file}: ${array} does not use requireContentEditor or requireAdmin`);
  }
}

if (/ACCOUNT_TYPES = \[[^\]]*admin/.test(read('backend/controllers/auth.controller.js'))) failures.push('backend/controllers/auth.controller.js: a public sign up may make an admin');
if (/value: ROLES\.ADMIN|'admin'/.test(read('frontend/src/components/auth/RegisterForm.jsx'))) failures.push('frontend/src/components/auth/RegisterForm.jsx: the register form names the admin');

const allowedAdminLinks = new Set(['frontend/src/routes/AppRouter.jsx', 'frontend/src/routes/RequireRole.jsx', 'frontend/src/components/layout/AppShell.jsx', 'frontend/src/pages/auth/AdminLoginPage.jsx']);
for (const file of runtimeFiles.filter((f) => f.startsWith('frontend/src'))) {
  if (/['"`]\/admin\/login/.test(read(file)) && !allowedAdminLinks.has(file)) failures.push(`${file}: links to the hidden admin login`);
}

if (failures.length) {
  console.error(`Role check failed:\n${failures.join('\n')}`);
  process.exitCode = 1;
} else console.log(`Role check passed across ${runtimeFiles.length} runtime files and protected route groups.`);
