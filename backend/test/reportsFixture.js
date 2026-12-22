/** A small class for the report tests: two sections, real student emails, scores and a formula like name. */
import { seedFixture } from './helpers.js';
import { PASS_MARK } from '../utils/studentStatus.js';

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);

export async function readCsv(base, path, token) {
  const file = await readBinary(base, path, token);
  return { ...file, body: new TextDecoder('utf-8', { ignoreBOM: true }).decode(file.buffer) };
}

export async function readBinary(base, path, token) {
  const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: response.status, headers: response.headers, buffer: Buffer.from(await response.arrayBuffer()) };
}

export async function seedClass(ctx) {
  const fx = await seedFixture(ctx, { moduleFields: { title: 'Pest Basics' } });
  const { User, Lesson, Mission, MissionAttempt, Progress, Module, Section } = ctx.models;
  await Section.updateOne({ _id: fx.sectionA._id }, { $set: { sectionName: 'BSA  1 - A' } });
  await Section.updateOne({ _id: fx.sectionB._id }, { $set: { sectionName: 'BSA 1-B' } });
  const lesson2 = await Lesson.create({ moduleId: fx.module._id, lessonNumber: 2, title: 'Natural enemies' });
  const mission2 = await Mission.create({ lessonId: lesson2._id, levelNumber: 1, maxXP: 100, scenarioData: { title: 'Second', scenarios: [] } });
  const module2 = await Module.create({ moduleNumber: 2, title: 'Weeds', gameType: 'decision-making' });
  const lesson3 = await Lesson.create({ moduleId: module2._id, lessonNumber: 1, title: 'Weed kinds' });
  const mission3 = await Mission.create({ lessonId: lesson3._id, levelNumber: 1, maxXP: 100, scenarioData: { title: 'Third', scenarios: [] } });
  const make = async (first, last, section, extra = {}) => {
    const user = await User.create({ role: 'student', firstName: first, lastName: last, email: `${first.toLowerCase()}@class.agricore.local`, passwordHash: 'x', sectionId: section._id, status: 'active', ...extra });
    await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: ago(60) } });
    return user;
  };
  const top = await make('Tala', 'Reyes', fx.sectionA);
  const low = await make('Lito', 'Bautista', fx.sectionA);
  const quiet = await make('Quinn', 'Abad', fx.sectionA);
  const formula = await make('=HYPERLINK("x")', 'Cruz, Jr.', fx.sectionB);
  const at = (student, mission, score, days) => ({ studentId: student._id, missionId: mission._id, score, xpEarned: score, timeSpentSeconds: 60, isPassed: score >= PASS_MARK, attemptedAt: ago(days) });
  await MissionAttempt.create([
    at(top, fx.mission, 80, 2), at(top, fx.mission, 95, 1), at(top, mission2, 90, 1), at(top, mission3, 85, 1),
    at(low, fx.mission, 50, 2), at(low, fx.mission, 60, 1),
    at(formula, fx.mission, 75, 3),
  ]);
  await Progress.create([
    { studentId: top._id, lessonId: lesson2._id, status: 'completed' },
    { studentId: top._id, lessonId: lesson3._id, status: 'completed' },
    { studentId: top._id, lessonId: fx.lesson._id, status: 'completed' },
  ].filter(Boolean)).catch(() => {});
  await Progress.updateOne({ studentId: top._id, lessonId: fx.lesson._id }, { $set: { status: 'completed' } }, { upsert: true });
  // The fixture's own students (example.test emails) are test accounts and never counted.
  return { fx, top, low, quiet, formula, module2, mission2, mission3 };
}

