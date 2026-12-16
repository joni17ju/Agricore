/**
 * check:mission-gate: the server rule that a module's mission starts only after
 * the whole module is read.
 * - startMissionAttempt calls assertModuleRead before a session is created;
 * - only students are gated (staff preview freely);
 * - the gate counts the Abstraction read step (or a finished lesson);
 * - the 403 carries only a message and a code (no answers or hints);
 * - GET /modules/:id/reading exists for the lock in the app;
 * - submitting a session already started is not gated.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const problems = [];
const fail = (message) => problems.push(message);

const controller = read('controllers/missionAttempt.controller.js');
const start = controller.slice(controller.indexOf('export async function startMissionAttempt'));
const body = start.slice(0, start.indexOf('\nexport ', 10));
const gateAt = body.indexOf('assertModuleRead(');
const createAt = body.indexOf('MissionSession.create(');
if (gateAt < 0) fail('startMissionAttempt does not call assertModuleRead');
else if (createAt >= 0 && gateAt > createAt) fail('the reading gate runs after the session is created');
const submit = controller.slice(controller.indexOf('export async function createMissionAttempt'));
if (/assertModuleRead\(/.test(submit.slice(0, submit.indexOf('\nexport ', 10)))) fail('submitting a started session must not be gated');

const gate = read('utils/missionGate.js');
if (!/user\.role !== 'student'\) return/.test(gate)) fail('staff must not be gated');
if (!/includes\('abstraction'\)/.test(gate)) fail('the gate must count the Abstraction read step');
if (!/isPublished: \{ \$ne: false \}/.test(gate)) fail('only published lessons may count');
if (!/httpError\(403/.test(gate) || /error\.(?!code)\w+ =/.test(gate)) fail('the 403 must carry only a message and a code');
if (!/'\/modules\/:id\/reading'/.test(read('routes/module.routes.js'))) fail('GET /modules/:id/reading is missing');
if (/[–—]/.test(gate)) fail('long dash in missionGate.js');

if (problems.length) {
  console.error(`check:mission-gate FAILED\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('check:mission-gate PASS');
