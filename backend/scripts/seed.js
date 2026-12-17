/**
 * Seed Atlas from the frontend's mock data.
 *
 * The mock files under frontend/src/data are the source of truth for content:
 * they hold the scenarioData the five mission games actually render, the rich
 * lesson HTML, and the generated activity history. This script loads them,
 * swaps their readable string ids (usr_stu_001, mod_1, les_1_1) for real
 * ObjectIds, rewires every reference, and replaces the contents of the seven
 * collections.
 *
 * The seven collections and their field shapes are unchanged — only the id
 * type and the reference wiring differ from the mock files.
 *
 * Usage:  node scripts/seed.js          (replaces seeded data)
 *         node scripts/seed.js --dry    (report only, writes nothing)
 */
import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MOCK_SEED_ANCHOR_DAY } from '../constants/rules.js';
import { addDays, calendarDaysBetween } from '../utils/dates.js';
import { Lesson, Mission, Module, Notification, User } from '../models/index.js';
import { completeCourseFor } from './lib/studentCompletion.js';
import { TEMPORARY_SECTION_PASSWORD } from './lib/sectionsInstall.js';
import { SALT_ROUNDS } from '../constants/auth.js';

const DATA_DIR = path.resolve(process.cwd(), '..', 'frontend', 'src', 'data');
const isDryRun = process.argv.includes('--dry');

/**
 * Every seeded account gets this password, hashed properly with bcrypt, so the
 * demo accounts can sign in immediately after a seed. Without it a re-seed
 * would silently lock everyone out until scripts/set-passwords.js was run —
 * a bad surprise right before a demo.
 */
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'agricore123';

/**
 * DEMO ONLY: the section password (join password) of every seeded section
 * (BSA 1-A to 1-C): the school's temporary password, the same one
 * scripts/install-sections.js sets, flagged as temporary so each instructor is
 * asked to change it. Set SEED_SECTION_PASSWORD to choose another one (it is
 * then not flagged). See docs/section-passwords.md.
 */
const SEED_SECTION_PASSWORD = process.env.SEED_SECTION_PASSWORD ?? TEMPORARY_SECTION_PASSWORD;
const SEED_SECTION_PASSWORD_IS_TEMPORARY = SEED_SECTION_PASSWORD === TEMPORARY_SECTION_PASSWORD;

const COLLECTIONS = ['users', 'sections', 'modules', 'lessons', 'missions', 'missionAttempts', 'progress'];

/**
 * The seeded student's course history is generated rather than listed in the
 * data files: scores, XP and badges all have to agree with the server's own
 * rules, and the only way to guarantee that is to run those rules.
 */
const SEEDED_STUDENT_EMAIL = 'juan.delacruz@dorsu.edu.ph';

/** Which fields point at which collection, so references can be rewritten. */
const REFERENCES = {
  users: { sectionId: 'sections', assignedSectionIds: 'sections' },
  sections: { instructorId: 'users' },
  modules: {},
  lessons: { moduleId: 'modules' },
  missions: { lessonId: 'lessons' },
  missionAttempts: { studentId: 'users', missionId: 'missions' },
  progress: { studentId: 'users', lessonId: 'lessons' },
};

/** ISO strings that should land in Mongo as real Dates. */
const DATE_FIELDS = { missionAttempts: ['attemptedAt'] };

/**
 * The generated activity ends on MOCK_SEED_ANCHOR_DAY. Seeding those dates
 * verbatim means the data ages: a week later every student looks inactive and
 * the at-risk count balloons. Shifting the whole history so the anchor day
 * becomes "yesterday" keeps streaks, weekly activity and at-risk status
 * realistic whenever the seed is run — the same trick the mock layer used.
 */
const SEED_DATE_OFFSET_DAYS = calendarDaysBetween(new Date(`${MOCK_SEED_ANCHOR_DAY}T12:00:00`), new Date()) - 1;

const shiftDate = (value) =>
  SEED_DATE_OFFSET_DAYS === 0 ? new Date(value) : addDays(value, SEED_DATE_OFFSET_DAYS);

async function loadMockData() {
  const data = {};
  for (const name of COLLECTIONS) {
    const module = await import(pathToFileURL(path.join(DATA_DIR, `${name}.js`)).href);
    data[name] = module.default;
    if (!Array.isArray(data[name])) throw new Error(`${name}.js did not default-export an array`);
  }
  return data;
}

/** oldStringId -> new ObjectId, for every document in every collection. */
function buildIdMap(data) {
  const map = {};
  for (const name of COLLECTIONS) {
    map[name] = new Map(data[name].map((doc) => [doc._id, new mongoose.Types.ObjectId()]));
  }
  return map;
}

function resolve(map, collection, value, field, sourceCollection) {
  if (value === null || value === undefined) return value;
  const found = map[collection].get(value);
  if (!found) throw new Error(`${sourceCollection}.${field} points at missing ${collection} id "${value}"`);
  return found;
}

function transform(data, idMap, passwordHash, sectionPasswordHash) {
  const seededAt = new Date();
  const out = {};
  for (const name of COLLECTIONS) {
    out[name] = data[name].map((source) => {
      const doc = { ...source, _id: idMap[name].get(source._id) };

      for (const [field, target] of Object.entries(REFERENCES[name])) {
        if (!(field in doc)) continue;
        doc[field] = Array.isArray(doc[field])
          ? doc[field].map((value) => resolve(idMap, target, value, field, name))
          : resolve(idMap, target, doc[field], field, name);
      }

      for (const field of DATE_FIELDS[name] ?? []) {
        if (doc[field]) doc[field] = shiftDate(doc[field]);
      }

      if (name === 'users') {
        doc.passwordHash = passwordHash;
        // Seeded instructors have a confirmed email and may edit course content.
        if (doc.role === 'instructor') {
          doc.emailVerified = true;
          doc.canEditCourseContent = true;
        }
        doc.earnedBadges = (source.earnedBadges ?? []).map((badge) => ({
          ...badge,
          earnedAt: shiftDate(badge.earnedAt),
        }));
      }

      if (name === 'sections') {
        // Seeded sections are open, with the temporary section password (hashed).
        doc.joinPasswordHash = sectionPasswordHash;
        doc.joinPasswordSetAt = seededAt;
        doc.joinPasswordUpdatedBy = null;
        doc.joinPasswordIsTemporary = SEED_SECTION_PASSWORD_IS_TEMPORARY;
      }

      // Seeded lessons and modules were made by a script: they show "System" as creator and last editor.
      if (name === 'lessons' || name === 'modules') {
        doc.createdBy = null;
        doc.createdByName = 'System';
        doc.updatedBy = null;
        doc.updatedByName = 'System';
      }

      // Marks documents this script owns, matching the flag already in Atlas.
      doc.isSeedData = true;
      // Written explicitly because insertMany bypasses Mongoose's timestamps.
      doc.createdAt = seededAt;
      doc.updatedAt = seededAt;
      return doc;
    });
  }
  return out;
}

const data = await loadMockData();
const idMap = buildIdMap(data);
// One hash reused across the demo accounts: bcrypt is slow by design.
const seedPasswordHash = await bcrypt.hash(SEED_PASSWORD, 10);
const seedSectionPasswordHash = await bcrypt.hash(SEED_SECTION_PASSWORD, SALT_ROUNDS);
const documents = transform(data, idMap, seedPasswordHash, seedSectionPasswordHash);

console.log(
  `Loaded from frontend/src/data — any dated content shifted ${SEED_DATE_OFFSET_DAYS} day(s) ` +
    `(today is ${new Date().toISOString().slice(0, 10)}):`,
);
for (const name of COLLECTIONS) console.log(`  ${name.padEnd(16)} ${String(documents[name].length).padStart(4)} documents`);

if (isDryRun) {
  console.log('\n--dry: nothing written. Sample transformed documents:');
  console.log('  lesson  :', JSON.stringify(documents.lessons[0]).slice(0, 180));
  console.log('  mission :', JSON.stringify({ ...documents.missions[0], scenarioData: '…' }).slice(0, 180));
  process.exit(0);
}

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
const db = mongoose.connection.db;
console.log(`\nConnected to "${db.databaseName}".`);

console.log('\nReplacing collection contents:');
for (const name of COLLECTIONS) {
  const before = await db.collection(name).countDocuments();
  await db.collection(name).deleteMany({});
  // insertMany refuses an empty list (a mock file may have no rows).
  if (documents[name].length) await db.collection(name).insertMany(documents[name]);
  const after = await db.collection(name).countDocuments();
  console.log(`  ${name.padEnd(16)} ${String(before).padStart(4)} → ${String(after).padStart(4)}`);
}

/*
 * Notifications are not in COLLECTIONS — nothing seeds them — but every row
 * points at a user that has just been replaced. Clearing them stops the bell
 * showing notifications addressed to accounts that no longer exist.
 */
const clearedNotifications = await Notification.deleteMany({});
console.log(`  ${'notifications'.padEnd(16)} ${String(clearedNotifications.deletedCount ?? 0).padStart(4)} →    0`);

/*
 * The seeded student previews the whole student side, so they finish the
 * course. Generated through the same helpers the server uses, so XP, badges,
 * level, rank and streak all agree with the real rules.
 */
const student = await User.findOne({ email: SEEDED_STUDENT_EMAIL });
if (student) {
  const [missions, lessons, modules] = await Promise.all([
    Mission.find().select('_id lessonId maxXP scenarioData'),
    Lesson.find().select('_id'),
    Module.find().select('_id moduleNumber title'),
  ]);
  const completion = await completeCourseFor(student._id, { missions, lessons, modules });
  console.log(`\n${student.firstName}'s course history:`);
  console.log(`  ${String(completion.attempts).padStart(4)} passing attempts`);
  console.log(`  ${String(completion.progress).padStart(4)} completed lessons`);
  console.log(`  badges: ${completion.badges.join(', ') || 'none'}`);
} else {
  console.log(`\nNo ${SEEDED_STUDENT_EMAIL} in the seed data — skipped the course history.`);
}

await mongoose.disconnect();
console.log('\nSeed complete.');
