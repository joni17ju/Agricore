import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { GAME_TYPES, missionGameType } from '../constants/gameTypes.js';
import { PROGRESS_STATUS } from '../constants/rules.js';
import { Lesson, Mission, MissionAttempt, MissionSession, Module, Progress, SESSION_STATUS, User } from '../models/index.js';
import { calculateXpAward } from '../utils/gamification.js';
import { detectAtRiskTransition, findClearedModuleNumbers, findNewBadges } from '../utils/awards.js';
import {
  notifyBadgesEarned,
  notifyMissionPassed,
  notifyModuleCleared,
  notifyStudentAtRisk,
} from '../utils/notify.js';
import { scoreMission } from '../utils/scoring.js';
import { validateActions } from '../utils/populationSim.js';
import { validateFarmLog } from '../utils/ipmFarm.js';
import { checkRound, dealCards, factsFor, hintFor, labellingRules, revealRound, roundsOf } from '../utils/photoLabelling.js';
import { checkClinicAnswers, clinicPagesStale, clinicProgress, clinicReady, clinicRules, hintFor as clinicHintFor, applyToolUse, submitClinicPage, submittedPages } from '../utils/plantClinic.js';
import { speedFactor, speedXp, timeLimitOf } from '../utils/speedBonus.js';
import { decisionReview, isDecisionScenario, situationOf, verdictOf } from '../utils/decisionCards.js';
import { LAB_VERSION, applyDefend, applyKey, applyReveal, applySpecies, checkPestAnswers, pestFinished, recOf } from '../utils/pestId.js';

/** Games scored by replaying the student's moves with the session's seed. */
const SEEDED_GAMES = [GAME_TYPES.POPULATION_SIM, GAME_TYPES.IPM_FARM];
/** Games that need a started session to be submitted at all (seeded, or checked on the server). */
// Checked round by round on the server, from a key dealt at the start (see utils/photoLabelling.js).
const LABELLING_GAMES = [GAME_TYPES.PHOTO_LABELLING, GAME_TYPES.DRAG_AND_DROP];
// Plant Clinic: each tool use is answered (and counted) by the server; the key never leaves it (utils/plantClinic.js).
const CLINIC_GAMES = [GAME_TYPES.PLANT_CLINIC];
// Bug Lab (Module 3): reveals, key answers, species picks, defence matches and hints are answered (and counted) by the server (utils/pestId.js).
const PEST_GAMES = [GAME_TYPES.PEST_ID];
const LAB_STALE = 'The Bug Lab was updated with a clock and a speed bonus. Please start this level again.';
const SESSION_GAMES = [...SEEDED_GAMES, ...LABELLING_GAMES, ...CLINIC_GAMES, ...PEST_GAMES];
import { httpError, toObjectId } from '../utils/http.js';
import { isPlayable as isPublished, playableLessonMissions } from '../utils/playableMissions.js';
import { applySettings, effectiveSettings, hiddenMissionIds, isPassedWith } from '../utils/gameSettings.js';
import { currentTermId, termFilter } from '../utils/terms.js';
import { assertStudentMissionAccessible } from '../utils/studentCurriculum.js';
import { assertModuleRead } from '../utils/missionGate.js';
import { missionForStudent } from '../utils/missionView.js';
import { pinnedContent, withContentOne } from '../utils/missionVersions.js';

/** Attempts longer than this are treated as an idle tab, not real play time. */
const MAX_TIME_SECONDS = 60 * 60;

/** Fewer seconds than this between starting and submitting is not a real play. */
export const MIN_PLAY_SECONDS = 3;

/*
 * A session times out after this much idle time (no answer, tool, journal
 * page or keep alive ping). Active play keeps it open.
 */
export const SESSION_IDLE_MS = 3 * 60 * 60 * 1000;

/** However active, a session can be used for at most this long from its start. */
export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const EXPIRED_MESSAGE = 'Your session timed out. Tap Restart level to continue.';

/** When the session was last used: its last activity, or its start. */
const lastActive = (session) => new Date(session.lastActiveAt ?? session.startedAt).getTime();

/** True when the session has been idle too long, or is past the hard cap. */
export function sessionExpired(session, now = Date.now()) {
  return now - lastActive(session) > SESSION_IDLE_MS || now - new Date(session.startedAt).getTime() > SESSION_MAX_AGE_MS;
}

/** Records activity on an open session, so active play never times out. */
async function touchSession(session) {
  await MissionSession.updateOne(
    { _id: session._id, status: SESSION_STATUS.IN_PROGRESS },
    { $set: { lastActiveAt: new Date() } },
  );
}

/** A submission stuck in "submitting" this long (a crash mid-request) no longer blocks a new start. */
const STUCK_SUBMIT_MS = 2 * 60 * 1000;

/*
 * Submissions without an attempt id come from the app as it was before
 * mission sessions existed. They are still accepted for a short while after
 * this change ships, so a student with the old page open is not cut off
 * mid-mission, and refused afterwards (they are the path the duplicate-tab
 * exploit used). LEGACY_ATTEMPTS_UNTIL can move the date without a code change.
 */
const LEGACY_ATTEMPTS_UNTIL = Date.parse(process.env.LEGACY_ATTEMPTS_UNTIL ?? '2026-11-29T00:00:00+08:00');

function sessionError(status, code, message) {
  const error = httpError(status, message);
  error.code = code;
  return error;
}

const isDuplicateKey = (error) => error?.code === 11000;

/** GET /api/missionAttempts?studentId=...&missionId=... */
export async function listMissionAttempts(req, res) {
  const filter = {};
  if (req.query.studentId) filter.studentId = toObjectId(req.query.studentId, 'studentId');
  if (req.query.missionId) filter.missionId = toObjectId(req.query.missionId, 'missionId');
  // Records kept from an account that is no longer a student are not listed.
  if (!req.query.studentId && req.user?.role !== 'student') filter.studentId = { $in: (await User.find({ role: 'student' }).select('_id').lean()).map((u) => u._id) };
  // Records by term (the first term also holds attempts from before terms existed).
  if (req.query.termId) Object.assign(filter, await termFilter(toObjectId(req.query.termId, 'termId')));
  res.json(await MissionAttempt.find(filter).sort({ attemptedAt: -1 }).lean());
}

/**
 * POST /api/missionAttempts/start  { missionId }
 *
 * Opens a play of one mission level and returns its server-generated
 * attemptId. A student holds at most one active play per level: starting
 * again (another tab, another browser, "Play again") replaces the earlier one,
 * so only the latest can be submitted.
 *
 * Every play also gets a random seed from the server. Simulation games build
 * their season from it, and the submission is replayed with the same seed, so
 * the browser can neither choose nor re-roll the field it is scored on.
 */
export async function startMissionAttempt(req, res) {
  if (req.user.role !== 'student') throw httpError(403, 'Only students can start missions.');
  const missionId = toObjectId(req.body?.missionId, 'missionId');
  // This play keeps the content that is published now, also when a new version comes out while it runs.
  const mission = await withContentOne(await Mission.findById(missionId).lean());
  if (!mission || !isPublished(mission)) throw httpError(404, 'Mission not found.');
  const gameType = await gameTypeOf(mission);
  // A level hidden for the student's section cannot be played (game settings).
  const sectionId = req.user.sectionId ?? null;
  if ((await hiddenMissionIds(sectionId)).has(String(mission._id))) throw httpError(404, 'Mission not found.');
  // The whole module must be read first (a session already started can still finish).
  await assertModuleRead(req.user, mission);
  await assertStudentMissionAccessible(req.user, mission._id);
  // The effective settings are copied into the session now: a later change never touches this play.
  const { values: settingsUsed } = await effectiveSettings(mission, gameType, sectionId);
  const termId = await currentTermId();

  const studentId = req.user._id;
  const sessionId = new mongoose.Types.ObjectId();

  /*
   * Two starts racing can both clear the old session and then collide on the
   * one-active-session index. The loser clears the winner and tries again, so
   * whichever start lands last ends up as the active one.
   */
  for (let tries = 0; tries < 4; tries += 1) {
    const now = new Date();
    await MissionSession.updateMany(
      {
        studentId,
        missionId,
        isActive: true,
        $or: [
          { status: SESSION_STATUS.IN_PROGRESS },
          { status: SESSION_STATUS.SUBMITTING, submittingAt: { $lt: new Date(now.getTime() - STUCK_SUBMIT_MS) } },
        ],
      },
      { $set: { status: SESSION_STATUS.REPLACED, isActive: false, endedAt: now, replacedBy: sessionId } },
    );
    try {
      const seed = crypto.randomInt(1, 2 ** 31);
      // Labelling games: deal the word cards now, with random ids; the card → label key stays here.
      const dealt = LABELLING_GAMES.includes(gameType)
        ? dealCards(mission.scenarioData, seed, () => crypto.randomBytes(6).toString('hex'))
        : null;
      const session = await MissionSession.create({
        _id: sessionId, studentId, missionId, startedAt: now, seed, settingsUsed,
        ...(mission.contentVersionId ? { contentVersionId: mission.contentVersionId } : {}),
        ...(sectionId ? { sectionId } : {}),
        ...(termId ? { termId } : {}),
        ...(dealt ? { labelling: { key: dealt.key, rounds: {} } } : {}),
        ...(CLINIC_GAMES.includes(gameType) ? { clinic: { v: 0, uses: {}, seen: {}, hints: 0, hinted: [] } } : {}),
        ...(PEST_GAMES.includes(gameType) ? { pest: { v: 0, ...recOf(null) } } : {}),
      });
      return res.status(201).json({
        attemptId: session._id,
        missionId,
        startedAt: session.startedAt,
        minSeconds: MIN_PLAY_SECONDS,
        seed: session.seed,
        settings: settingsUsed,
        contentVersionId: mission.contentVersionId,
        // The level was updated after the page was opened: the play uses the new content, so the page gets it too.
        ...('contentVersionId' in (req.body ?? {}) && (req.body.contentVersionId ?? null) !== mission.contentVersionId ? { mission: missionForStudent(mission) } : {}),
        ...(dealt ? { labelling: { cards: dealt.cards } } : {}),
      });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      const submitting = await MissionSession.exists({
        studentId,
        missionId,
        isActive: true,
        status: SESSION_STATUS.SUBMITTING,
      });
      if (submitting) {
        throw sessionError(409, 'attempt_submitting', 'Your last try of this mission is still being scored. Please wait a moment and start again.');
      }
    }
  }
  throw sessionError(409, 'attempt_conflict', 'This mission is being started somewhere else. Please try again.');
}

/**
 * Claims a started session for submission, atomically.
 *
 * The single findOneAndUpdate on status is what makes a double click, a
 * resubmission or two tabs racing safe: only one request can move the session
 * from in_progress to submitting, and every other one is answered with an
 * error having recorded nothing. When the claim fails, the session is read
 * again only to say why.
 */
async function claimSession({ attemptId, studentId, missionId }) {
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const now = Date.now();
  const claimed = await MissionSession.findOneAndUpdate(
    {
      _id: attemptId,
      studentId,
      missionId,
      status: SESSION_STATUS.IN_PROGRESS,
      startedAt: { $lte: new Date(now - MIN_PLAY_SECONDS * 1000), $gte: new Date(now - SESSION_MAX_AGE_MS) },
      $or: [
        { lastActiveAt: { $gte: new Date(now - SESSION_IDLE_MS) } },
        { lastActiveAt: null, startedAt: { $gte: new Date(now - SESSION_IDLE_MS) } },
      ],
    },
    { $set: { status: SESSION_STATUS.SUBMITTING, submittingAt: new Date(now) } },
    { returnDocument: 'after' },
  );
  if (claimed) return claimed;

  const session = await MissionSession.findById(attemptId);
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found. Please start the mission again.');
  if (String(session.studentId) !== String(studentId)) {
    throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  }
  if (String(session.missionId) !== String(missionId)) {
    throw sessionError(400, 'attempt_invalid', 'This attempt was started for a different mission.');
  }
  if (session.status === SESSION_STATUS.REPLACED) {
    throw sessionError(409, 'attempt_replaced', 'This mission was opened in another tab. Please continue there or restart.');
  }
  if (session.status === SESSION_STATUS.SUBMITTED || session.status === SESSION_STATUS.SUBMITTING) {
    throw sessionError(409, 'attempt_already_submitted', 'This attempt has already been submitted.');
  }
  if (session.status === SESSION_STATUS.FAILED) {
    throw sessionError(409, 'attempt_failed', 'This attempt could not be recorded. Please restart the mission.');
  }
  if (sessionExpired(session, now)) throw sessionError(409, 'attempt_expired', EXPIRED_MESSAGE);
  throw sessionError(422, 'attempt_too_fast', 'That was too quick to be a real attempt. Take your time and submit again.');
}

/**
 * POST /api/missionAttempts
 * Body: { attemptId, studentId, missionId, answers, timeSpentSeconds }
 *
 * attemptId comes from POST /missionAttempts/start. With it, the session is
 * claimed atomically (see claimSession), the time spent is the server's own
 * measurement from the start, and the recorded attempt links back to the
 * session. Without it, the request is the pre-session app's and is accepted
 * only until LEGACY_ATTEMPTS_UNTIL.
 *
 * The client sends only what the student did — never the score. The server
 * re-scores those answers against the mission's own scenarioData using the
 * same rules the UI previews with, so a tampered request cannot award XP that
 * wasn't earned. score, xpEarned and isPassed in the request body are ignored.
 */
export async function createMissionAttempt(req, res) {
  const { attemptId, studentId, missionId, timeSpentSeconds = 0 } = req.body ?? {};
  let { answers } = req.body ?? {};
  if (!answers || typeof answers !== 'object') throw httpError(400, 'answers is required.');

  const student = await User.findById(toObjectId(studentId, 'studentId'));
  if (!student) throw httpError(404, 'Student not found.');
  if (student.role !== 'student') throw httpError(403, 'Only students can submit mission attempts.');

  const stored = await Mission.findById(toObjectId(missionId, 'missionId')).lean();
  if (!stored || !isPublished(stored)) throw httpError(404, 'Mission not found.');
  // The content and the XP reward this play started with (utils/missionVersions.js).
  const mission = await contentOfPlay(stored, attemptId);
  const lesson = await Lesson.findById(mission.lessonId);
  if (!lesson || lesson.isPublished === false) throw httpError(404, 'Mission not found.');
  const module = lesson ? await Module.findById(lesson.moduleId) : null;
  if (!module) throw httpError(404, 'This mission is not part of a module.');
  const gameType = missionGameType(module, mission);

  /*
   * A simulation is scored by replaying its actions with the session's seed,
   * so it needs a session that has one, and an action list that could have
   * been played (checked again, move by move, in the replay).
   */
  if (SESSION_GAMES.includes(gameType) && (attemptId === undefined || attemptId === null)) {
    throw sessionError(428, 'attempt_required', 'AgriCore has been updated. Please reload the page and start the mission again.');
  }
  if (LABELLING_GAMES.includes(gameType) && (!answers.rounds || typeof answers.rounds !== 'object' || Array.isArray(answers.rounds))) {
    // Drag-and-drop used to send { placements }, scored in the browser's favour; that shape is no longer accepted.
    throw httpError(400, gameType === GAME_TYPES.DRAG_AND_DROP
      ? 'AgriCore has been updated. Please reload the page and start the level again.'
      : 'These labels could not be checked: the rounds are missing.');
  }
  if (CLINIC_GAMES.includes(gameType) && attemptId) {
    /*
     * Completing is idempotent: when this attempt was already completed (the
     * first reply was lost, or Retry was pressed), the same result comes back
     * and nothing new is recorded.
     */
    const done = await finishedClinicSession(attemptId, req.user._id, student._id, mission._id);
    const repeat = done ? await completedClinicResult(done, mission) : null;
    if (repeat) return res.status(200).json({ ...repeat, lessonId: lesson._id, moduleId: module._id, newBadges: [] });
  }
  if (CLINIC_GAMES.includes(gameType)) {
    /*
     * Pages submitted one by one are locked in the session record: they are
     * the journal that is scored, whatever the browser sends now. (A play
     * with no page submitted that way is the single-submit journal of an
     * older page, checked as before.)
     */
    const pages = await lockedClinicPages(attemptId, req.user._id);
    // Pages locked before the level was updated (a replaced plant or disease): restart safely.
    if (pages && clinicPagesStale(mission.scenarioData, pages)) throw sessionError(409, 'attempt_invalid', 'This try was started before an update. Please restart the mission.');
    if (pages) answers = { pages };
    // Unfinished, malformed or tampered journals are refused before anything is recorded.
    const checked = checkClinicAnswers(mission.scenarioData, answers);
    if (!checked.ok) throw sessionError(400, checked.code ?? 'answers_invalid', checked.error);
  }
  if (PEST_GAMES.includes(gameType)) {
    const checked = checkPestAnswers(mission.scenarioData, answers);
    if (!checked.ok) throw sessionError(400, checked.code ?? 'answers_invalid', checked.error);
  }
  if (SEEDED_GAMES.includes(gameType)) {
    const checked = gameType === GAME_TYPES.IPM_FARM
      ? validateFarmLog(mission.scenarioData, answers.log)
      : validateActions(mission.scenarioData, answers.actions);
    if (!checked.ok) throw httpError(400, `These moves could not be checked: ${checked.error}`);
  }

  let session = null;
  if (attemptId !== undefined && attemptId !== null) {
    // A session belongs to the signed-in student; nobody submits for someone else.
    if (String(req.user._id) !== String(student._id)) {
      throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
    }
    session = await claimSession({ attemptId, studentId: student._id, missionId: mission._id });
  } else {
    await assertStudentMissionAccessible(student, mission._id);
    if (Date.now() >= LEGACY_ATTEMPTS_UNTIL) {
      throw sessionError(428, 'attempt_required', 'AgriCore has been updated. Please reload the page and start the mission again.');
    }
  }

  try {
    if (LABELLING_GAMES.includes(gameType) && !session?.labelling?.key) {
      throw sessionError(409, 'attempt_invalid', 'This try was started before an update. Please restart the mission.');
    }
    if (LABELLING_GAMES.includes(gameType) && !keyFitsScenario(mission.scenarioData, session.labelling.key)) {
      throw sessionError(409, 'attempt_invalid', STALE_LABELLING);
    }
    if (PEST_GAMES.includes(gameType) && !session?.pest) {
      throw sessionError(409, 'attempt_invalid', 'This try was started before an update. Please restart the mission.');
    }
    // A Bug Lab play started before the clock existed (an older lab version) restarts safely.
    if (PEST_GAMES.includes(gameType) && session.pest.lab !== LAB_VERSION) {
      throw sessionError(409, 'lab_stale', LAB_STALE);
    }
    // Only a finished Bug Lab level is scored (every specimen identified, every pest defended), from the server's record.
    if (PEST_GAMES.includes(gameType) && !pestFinished(mission.scenarioData, session.pest)) {
      throw sessionError(400, 'unfinished', 'Finish every step of every specimen first.');
    }
    if (CLINIC_GAMES.includes(gameType) && !session?.clinic) {
      throw sessionError(409, 'attempt_invalid', 'This try was started before an update. Please restart the mission.');
    }
    // The claimed record is the final word on the locked pages (pages can only have been added since the check).
    if (CLINIC_GAMES.includes(gameType) && Object.keys(submittedPages(session.clinic)).length) {
      if (!clinicReady(mission.scenarioData, session.clinic)) throw sessionError(400, 'unfinished', 'Submit a diagnosis for every client request first.');
      answers = { pages: submittedPages(session.clinic) };
    }
    if (SEEDED_GAMES.includes(gameType) && !Number.isInteger(session?.seed)) {
      // Started before seeds existed: this play cannot be replayed.
      throw sessionError(409, 'attempt_invalid', 'This try was started before an update. Please restart the mission.');
    }
    return await recordAttempt(res, { student, mission, lesson, module, gameType, session, answers, timeSpentSeconds });
  } catch (error) {
    // Plant Clinic and the Bug Lab: the attempt stays open with its record, so the completion can simply be retried.
    if (session && (CLINIC_GAMES.includes(gameType) || PEST_GAMES.includes(gameType))) {
      await MissionSession.updateOne(
        { _id: session._id, status: SESSION_STATUS.SUBMITTING },
        { $set: { status: SESSION_STATUS.IN_PROGRESS }, $unset: { submittingAt: 1 } },
      ).catch(() => {});
    } else if (session) {
      // Free the claim, so the student can simply start again.
      await MissionSession.updateOne(
        { _id: session._id, status: SESSION_STATUS.SUBMITTING },
        { $set: { status: SESSION_STATUS.FAILED, isActive: false, endedAt: new Date() } },
      ).catch(() => {});
    }
    throw error;
  }
}

async function recordAttempt(res, { student, mission, lesson, module, gameType, session, answers: submittedAnswers, timeSpentSeconds }) {
  let answers = submittedAnswers;

  /*
   * With a session, play time is the server's own measurement. The matching
   * game also reports the seconds left on its countdown, which earns a bonus;
   * that is capped at what the server's clock allows, so it cannot be inflated.
   */
  const submittedAt = Date.now();
  // The Bug Lab measures from Start (timerStartedAt); every other game from the session's start.
  const clockFrom = PEST_GAMES.includes(gameType) && session?.timerStartedAt ? new Date(session.timerStartedAt) : session?.startedAt;
  const elapsedSeconds = session
    ? (submittedAt - clockFrom.getTime()) / 1000
    : Number(timeSpentSeconds) || 0;
  // The scenario as this play sees it: tries and the clock from the session's settings snapshot.
  const playData = applySettings(gameType, mission.scenarioData, session?.settingsUsed);
  const limit = Number(playData?.timeLimitSeconds);
  if (session && Number.isFinite(limit) && limit > 0 && 'timeRemainingSeconds' in answers) {
    const allowed = Math.max(0, limit - elapsedSeconds + 2);
    answers = { ...answers, timeRemainingSeconds: Math.min(Number(answers.timeRemainingSeconds) || 0, allowed) };
  }

  // The cards confirmed during the play are the answers: a card cannot be changed after its feedback was shown.
  if (session?.decision?.picks) answers = { ...answers, choices: { ...answers.choices, ...session.decision.picks } };

  // Authoritative scoring, from the stored scenario rather than the request.
  const scored = scoreMission({
    gameType,
    scenarioData: playData,
    answers,
    context: { seed: session?.seed ?? null, labelling: session?.labelling ?? null, clinic: session?.clinic ?? null, pest: session?.pest ?? null },
  });
  const { score, breakdown } = scored;
  // The pass mark from the snapshot (70, exactly as before, when there is none).
  const isPassed = isPassedWith(score, session?.settingsUsed);
  // A replay that fails (an action the season did not allow) records nothing.
  if (breakdown?.invalid) throw httpError(400, `These moves could not be checked: ${breakdown.error}`);

  /*
   * Bug Lab speed bonus (utils/speedBonus.js): the run is worth its accuracy
   * XP times (0.8 + 0.2 x speedFactor), from the server's own clock. Score and
   * pass stay accuracy only. No Start pressed means no bonus.
   */
  const timer = PEST_GAMES.includes(gameType) && session
    ? (() => {
      const limitSeconds = timeLimitOf(playData);
      const factor = session.timerStartedAt ? speedFactor(elapsedSeconds, limitSeconds) : 0;
      return { limitSeconds, speedFactor: Math.round(factor * 1000) / 1000, ...speedXp({ maxXP: mission.maxXP, score, factor }) };
    })()
    : null;

  // Replays only add the difference, so repeating a mission can't farm XP.
  const previousAttempts = await MissionAttempt.find({ studentId: student._id, missionId: mission._id });
  const xpEarned = calculateXpAward({
    maxXP: mission.maxXP,
    score,
    isPassed,
    runXP: timer ? timer.totalXP : null,
    /*
     * isPassed has to travel with each row: the award rule ignores failed
     * attempts, so dropping the flag made every previous attempt look failed,
     * the previous best fall to zero, and a replay pay out in full — which is
     * exactly the XP farming the rule exists to prevent.
     */
    // What the level was worth in each run: a reward raised later is not paid again for the same result.
    previousAttempts: previousAttempts.map((a) => ({ score: a.score, isPassed: a.isPassed, runXP: a.timer?.totalXP, levelXP: a.levelXP ?? mission.defaultXP })),
  });

  const attempt = await MissionAttempt.create({
    studentId: student._id,
    missionId: mission._id,
    score,
    xpEarned,
    timeSpentSeconds: Math.max(0, Math.min(MAX_TIME_SECONDS, Math.round(elapsedSeconds))),
    isPassed,
    attemptedAt: new Date(),
    ...(session ? { sessionId: session._id } : {}),
    // Decided by the replay (never by the browser); they do not touch score, pass or XP.
    ...(Array.isArray(breakdown?.challenges)
      ? { challenges: breakdown.challenges.filter((c) => c.done).map((c) => c.id), stars: breakdown.stars ?? 0 }
      : {}),
    // Pest Identification: the Pest Dex cards identified correctly (the server's scoring, never the browser).
    ...(PEST_GAMES.includes(gameType) && Array.isArray(breakdown?.discovered) ? { discovered: breakdown.discovered } : {}),
    ...(gameType === GAME_TYPES.PLANT_CLINIC && breakdown ? { clinicBreakdown: breakdown } : {}),
    ...(timer ? { timer } : {}),
    ...(session?.settingsUsed ? { settingsUsed: session.settingsUsed } : {}),
    ...(session?.termId ? { termId: session.termId } : {}),
    ...(mission.contentVersionId ? { contentVersionId: mission.contentVersionId } : {}),
    levelXP: mission.maxXP,
  });

  if (session) {
    await MissionSession.updateOne(
      { _id: session._id },
      { $set: { status: SESSION_STATUS.SUBMITTED, isActive: false, endedAt: new Date(), attemptId: attempt._id } },
    );
  }

  /*
   * Lesson progress: completed once every level in the lesson has a passing
   * attempt, otherwise in-progress. Lock state is not written here — it stays
   * derived from prior-lesson completion on the client.
   */
  // Levels hidden for the student's section do not count.
  const hidden = await hiddenMissionIds(student.sectionId);
  const levels = (await playableLessonMissions(lesson._id, { _id: 1 })).filter((l) => !hidden.has(String(l._id)));
  const passed = await MissionAttempt.distinct('missionId', {
    studentId: student._id,
    missionId: { $in: levels.map((l) => l._id) },
    isPassed: true,
  });
  const status = passed.length >= levels.length ? PROGRESS_STATUS.COMPLETED : PROGRESS_STATUS.IN_PROGRESS;
  // Never demote: a topic the student finished reading stays completed while its levels are still being played.
  await Progress.findOneAndUpdate(
    { studentId: student._id, lessonId: lesson._id },
    status === PROGRESS_STATUS.COMPLETED ? { $set: { status } } : { $setOnInsert: { status } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  /*
   * Awards and notifications.
   *
   * Badges are decided here, from stored attempts, rather than by the client.
   * They used to be evaluated in the browser and written back through
   * PATCH /api/users/:id, which meant a crafted request could grant itself any
   * badge; `earnedBadges` is no longer editable through that route.
   *
   * All of this runs after the attempt and progress are saved, and every step
   * is best-effort: the attempt has already been scored and recorded, so a
   * failure to award or notify must not turn a successful submission into an
   * error. Anything that goes wrong is logged and the response still carries
   * the score.
   */
  let newBadges = [];
  try {
    const attempts = await MissionAttempt.find({ studentId: student._id });
    const modules = await Module.find().select('_id moduleNumber title');
    const clearedModuleNumbers = await findClearedModuleNumbers(student._id, modules, { sectionId: student.sectionId });

    // First pass of this mission: replays should not notify again.
    if (isPassed && !previousAttempts.some((a) => a.isPassed)) {
      await notifyMissionPassed(student, { mission, lesson, module, score, xpEarned });
    }

    // Module cleared, only on the attempt that completed it.
    const clearedBefore = new Set(
      await findClearedModuleNumbers(student._id, modules, { excludeAttemptId: attempt._id, sectionId: student.sectionId }),
    );
    for (const moduleNumber of clearedModuleNumbers) {
      if (clearedBefore.has(moduleNumber)) continue;
      const cleared = modules.find((m) => m.moduleNumber === moduleNumber);
      if (cleared) await notifyModuleCleared(student, cleared);
    }

    newBadges = await findNewBadges({ student, attempts, clearedModuleNumbers });
    if (newBadges.length > 0) {
      const earnedAt = new Date();
      await User.updateOne(
        { _id: student._id },
        { $push: { earnedBadges: { $each: newBadges.map((b) => ({ code: b.code, earnedAt })) } } },
      );
      await notifyBadgesEarned(student, newBadges);
    }

    // Instructors hear about a student crossing into at-risk, once.
    const atRisk = detectAtRiskTransition({ attempts, previousAttempts });
    if (atRisk) await notifyStudentAtRisk(student, atRisk);
  } catch (error) {
    console.error('[missionAttempt] awards/notifications failed', error.message);
  }

  return res.status(201).json({
    attempt,
    bestScore: Math.max(score, ...previousAttempts.map((a) => a.score ?? 0)),
    // For the result panel's XP line: the best score before this attempt, and all XP earned on this level so far.
    previousBest: previousAttempts.length ? Math.max(...previousAttempts.map((a) => a.score ?? 0)) : null,
    levelXP: previousAttempts.reduce((s, a) => s + (a.xpEarned ?? 0), 0) + xpEarned,
    score,
    isPassed,
    xpEarned,
    ...(timer ? { timer: { ...timer, timeSpentSeconds: attempt.timeSpentSeconds } } : {}),
    breakdown,
    // The decision game's result screen names the best cards: only now, with the play recorded.
    ...(isDecisionScenario(mission.scenarioData) ? { review: decisionReview(mission.scenarioData) } : {}),
    lessonStatus: status,
    lessonId: lesson._id,
    moduleId: module._id,
    // The client shows an unlock animation for these; it no longer decides them.
    newBadges: newBadges.map((badge) => badge.code),
  });
}

/** The mission as the student's own play started it (a play of someone else, or none: the content published now). */
async function contentOfPlay(mission, attemptId) {
  const session = mongoose.isValidObjectId(attemptId) ? await MissionSession.findById(attemptId).select('missionId contentVersionId').lean() : null;
  return session && String(session.missionId) === String(mission._id) ? pinnedContent(mission, session) : withContentOne(mission);
}

/**
 * GET /api/missionAttempts/:attemptId/mission: the level as this play started
 * it (for "Resume"), without the answers. Only the student's own play.
 */
export async function attemptMission(req, res) {
  const { attemptId } = req.params;
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const session = await MissionSession.findById(attemptId).lean();
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found. Please start the mission again.');
  if (String(session.studentId) !== String(req.user._id)) throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  const mission = await Mission.findById(session.missionId).lean();
  if (!mission) throw httpError(404, 'Mission not found.');
  res.json(missionForStudent(await pinnedContent(mission, session)));
}

/** The game a mission is played as (its own game type, or its module's). */
async function gameTypeOf(mission) {
  if (mission.gameType) return mission.gameType;
  const lesson = await Lesson.findById(mission.lessonId).select('moduleId').lean();
  const module = lesson ? await Module.findById(lesson.moduleId).select('gameType').lean() : null;
  return module ? missionGameType(module, mission) : null;
}

const STALE_LABELLING = 'This level was updated while you were playing. Please start it again.';

/**
 * Whether a session's answer key was dealt for the mission as it is now. When
 * a level is updated (new photos, new labels) an attempt started before keeps
 * the old key: it must start again instead of being checked or scored against
 * rounds it never showed.
 */
function keyFitsScenario(data, key) {
  if (!key || typeof key !== 'object') return false;
  return roundsOf(data).every((r) => {
    const map = key[r.id];
    if (!map || typeof map !== 'object') return false;
    const dealt = new Set(Object.values(map));
    return r.labels.every((l) => dealt.has(l.id));
  });
}

/** The student's own play that is still open. */
async function openSession(req) {
  const attemptId = req.params.attemptId;
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const session = await MissionSession.findById(attemptId).lean();
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found. Please start the mission again.');
  if (String(session.studentId) !== String(req.user._id)) throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  if (session.status === SESSION_STATUS.REPLACED) throw sessionError(409, 'attempt_replaced', 'This mission was opened in another tab. Please continue there or restart.');
  if (session.status !== SESSION_STATUS.IN_PROGRESS) throw sessionError(409, 'attempt_already_submitted', 'This attempt has already been submitted.');
  if (sessionExpired(session)) throw sessionError(409, 'attempt_expired', EXPIRED_MESSAGE);
  await touchSession(session);
  return session;
}

/**
 * POST /api/missionAttempts/:attemptId/decide  { scenarioId, choiceId }
 *
 * Decision game: a card is confirmed. The first card of a situation is kept
 * (it is what the play is scored from), and its feedback comes back. Asking
 * again gives the feedback of that first card.
 */
export async function decideRoute(req, res) {
  const session = await openSession(req);
  const mission = await pinnedContent(await Mission.findById(session.missionId).lean(), session);
  if (!mission) throw httpError(404, 'Mission not found.');
  const scene = situationOf(mission.scenarioData, String(req.body?.scenarioId ?? ''));
  if (!scene || !Array.isArray(scene.choices)) throw httpError(400, 'Unknown situation.');
  const choiceId = String(req.body?.choiceId ?? '');
  if (!verdictOf(scene, choiceId)) throw httpError(400, 'Unknown card.');
  const path = `decision.picks.${scene.id}`;
  await MissionSession.updateOne({ _id: session._id, status: SESSION_STATUS.IN_PROGRESS, [path]: { $exists: false } }, { $set: { [path]: choiceId } });
  const kept = (await MissionSession.findById(session._id).select('decision').lean())?.decision?.picks?.[scene.id];
  if (!kept) throw sessionError(409, 'attempt_already_submitted', 'This attempt has already been submitted.');
  res.json(verdictOf(scene, kept));
}

/** The student's own in-progress labelling session (photo labelling or drag-and-drop), with its mission. */
async function labellingSession(req) {
  const session = await openSession(req);
  if (!session.labelling?.key) throw httpError(400, 'This attempt is not a labelling activity.');
  const mission = await pinnedContent(await Mission.findById(session.missionId).lean(), session);
  if (!mission) throw httpError(404, 'Mission not found.');
  if (!keyFitsScenario(mission.scenarioData, session.labelling.key)) throw sessionError(409, 'attempt_invalid', STALE_LABELLING);
  const roundId = String(req.body?.roundId ?? '');
  if (!roundsOf(mission.scenarioData).some((r) => r.id === roundId)) throw httpError(400, 'Unknown round.');
  const rec = session.labelling.rounds?.[roundId] ?? {};
  if (rec.solved || rec.revealed) throw httpError(409, 'This round is already finished.');
  return { session, mission, roundId, rec, rules: labellingRules(applySettings(GAME_TYPES.PHOTO_LABELLING, mission.scenarioData, session.settingsUsed)) };
}

/*
 * Saves a round's record only if it is still the one that was read (no other
 * check or hint got in between), so a double click cannot spend two tries.
 */
async function saveRound(session, roundId, before, next) {
  const path = `labelling.rounds.${roundId}`;
  const guard = before.tries === undefined && before.hints === undefined
    ? { [path]: { $exists: false } }
    : { [`${path}.tries`]: before.tries ?? 0, [`${path}.hints`]: before.hints ?? 0 };
  const updated = await MissionSession.findOneAndUpdate(
    { _id: session._id, status: SESSION_STATUS.IN_PROGRESS, ...guard },
    { $set: { [path]: next } },
    { returnDocument: 'after' },
  );
  if (!updated) throw httpError(409, 'Another check of this round was in progress. Please try again.');
}

/**
 * POST /api/missionAttempts/:attemptId/check  { roundId, placements: { boxId: cardId } }
 *
 * Marks each box right or wrong against the key kept in the session, spends a
 * try, and returns the facts of the right boxes. When the round is solved or
 * its tries are used up, the answers of the whole round are revealed. The
 * record it keeps is what the attempt is scored from.
 */
export async function checkLabellingRound(req, res) {
  const { session, mission, roundId, rec, rules } = await labellingSession(req);
  const result = checkRound(mission.scenarioData, roundId, req.body?.placements, session.labelling.key);
  if (!result.ok) throw httpError(400, result.error);
  if (!result.complete) throw httpError(400, 'Put a card in every box before checking.');
  const tries = (rec.tries ?? 0) + 1;
  const solved = result.correct === result.total;
  const revealed = !solved && tries >= rules.triesPerRound;
  const next = {
    tries,
    hints: rec.hints ?? 0,
    solved,
    revealed,
    correct: result.correct,
    total: result.total,
    last: { ...req.body.placements },
    results: result.results,
  };
  await saveRound(session, roundId, rec, next);
  const rightBoxes = Object.keys(result.results).filter((b) => result.results[b]);
  res.json({
    roundId,
    results: result.results,
    correct: result.correct,
    total: result.total,
    facts: factsFor(mission.scenarioData, roundId, rightBoxes),
    triesLeft: Math.max(0, rules.triesPerRound - tries),
    hintsLeft: Math.max(0, rules.hintsPerRound - next.hints),
    solved,
    revealed,
    ...(solved || revealed ? { answers: revealRound(mission.scenarioData, roundId, session.labelling.key) } : {}),
  });
}

/**
 * POST /api/missionAttempts/:attemptId/hint  { roundId }
 * Shows one correct box and its card (the first one not right on the last
 * check), and records the hint against the round's score.
 */
export async function hintLabellingRound(req, res) {
  const { session, mission, roundId, rec, rules } = await labellingSession(req);
  const hints = rec.hints ?? 0;
  if (hints >= rules.hintsPerRound) throw httpError(409, 'No hints left for this round.');
  const hint = hintFor(mission.scenarioData, roundId, session.labelling.key, rec.results);
  if (!hint) throw httpError(409, 'Every box is already right.');
  await saveRound(session, roundId, rec, { ...rec, tries: rec.tries ?? 0, hints: hints + 1 });
  res.json({ roundId, ...hint, hintsLeft: rules.hintsPerRound - hints - 1 });
}

/** The student's own in-progress Plant Clinic session, with its mission. */
async function clinicSession(req) {
  const attemptId = req.params.attemptId;
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const session = await MissionSession.findById(attemptId).lean();
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found. Please start the mission again.');
  if (String(session.studentId) !== String(req.user._id)) throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  if (session.status === SESSION_STATUS.REPLACED) throw sessionError(409, 'attempt_replaced', 'This mission was opened in another tab. Please continue there or restart.');
  if (session.status !== SESSION_STATUS.IN_PROGRESS) throw sessionError(409, 'attempt_already_submitted', 'This attempt has already been submitted.');
  if (sessionExpired(session)) throw sessionError(409, 'attempt_expired', EXPIRED_MESSAGE);
  await touchSession(session);
  if (!session.clinic) throw httpError(400, 'This attempt is not a Plant Clinic level.');
  const mission = await pinnedContent(await Mission.findById(session.missionId).lean(), session);
  if (!mission) throw httpError(404, 'Mission not found.');
  return { session, mission };
}

/*
 * Saves the clinic record only if it is still the one that was read, so two
 * requests at once cannot both spend the last use of a tool.
 */
async function saveClinic(session, next) {
  const updated = await MissionSession.findOneAndUpdate(
    { _id: session._id, status: SESSION_STATUS.IN_PROGRESS, 'clinic.v': session.clinic.v ?? 0 },
    { $set: { clinic: { ...next, v: (session.clinic.v ?? 0) + 1 } } },
    { returnDocument: 'after' },
  );
  if (!updated) throw httpError(409, 'Another action was in progress. Please try again.');
}

/**
 * POST /api/missionAttempts/:attemptId/clinic/tool  { plantId, tool }
 *
 * The clue that tool gives for that plant (or "Nothing unusual."), from the
 * key kept on the server. A new tool use spends one of the level's uses of
 * that tool; using it again on the same plant is free.
 */
export async function clinicToolRoute(req, res) {
  const { session, mission } = await clinicSession(req);
  const plantId = String(req.body?.plantId ?? '');
  const tool = String(req.body?.tool ?? '');
  const result = applyToolUse(mission.scenarioData, session.clinic, plantId, tool);
  if (!result.ok) throw sessionError(result.code === 'tool_limit' ? 409 : 400, result.code ?? 'tool_invalid', result.error);
  // Only a new tool use (not seen on this plant before) changes the record (its submitted pages are kept).
  if (JSON.stringify(result.record.seen) !== JSON.stringify(session.clinic.seen ?? {})) await saveClinic(session, { ...session.clinic, ...result.record });
  res.json({ plantId, tool, ...result.clue, left: result.left });
}

/**
 * POST /api/missionAttempts/:attemptId/clinic/hint
 * Names a plant worth examining. It records one hint (it lowers the score a little).
 */
export async function clinicHintRoute(req, res) {
  const { session, mission } = await clinicSession(req);
  const rules = clinicRules(mission.scenarioData);
  const hints = session.clinic.hints ?? 0;
  if (hints >= rules.hintsPerLevel) throw httpError(409, 'No hints left in this level.');
  const hint = clinicHintFor(mission.scenarioData, session.clinic);
  if (!hint) throw httpError(409, 'There is nothing left to hint at.');
  await saveClinic(session, { ...session.clinic, hints: hints + 1, hinted: [...(session.clinic.hinted ?? []), hint.plantId] });
  res.json({ ...hint, hintsLeft: rules.hintsPerLevel - hints - 1, penalty: rules.hintPenalty });
}

/** This student's Plant Clinic attempt, if it was already completed (submitted, with its recorded attempt). */
async function finishedClinicSession(attemptId, userId, studentId, missionId) {
  if (!mongoose.isValidObjectId(attemptId)) return null;
  const session = await MissionSession.findById(attemptId).lean();
  if (!session || String(session.studentId) !== String(userId) || String(session.studentId) !== String(studentId)) return null;
  if (String(session.missionId) !== String(missionId) || session.status !== SESSION_STATUS.SUBMITTED || !session.attemptId || !session.clinic) return null;
  return session;
}

/**
 * The result of a completed Plant Clinic attempt, again: the recorded score,
 * pass, XP and page-by-page verdicts. Older attempts can use their locked
 * pages when the scenario has stayed unchanged since play began.
 */
async function completedClinicResult(session, mission) {
  const attempt = await MissionAttempt.findById(session.attemptId).lean();
  const pages = submittedPages(session.clinic);
  if (!attempt || !Object.keys(pages).length) return null;
  // A pinned version never changes; the built-in level may have.
  const unchanged = Boolean(session.contentVersionId) || new Date(mission.updatedAt) <= new Date(session.startedAt);
  const breakdown = attempt.clinicBreakdown ?? (unchanged ? scoreMission({
    gameType: GAME_TYPES.PLANT_CLINIC, scenarioData: mission.scenarioData, answers: { pages }, context: { clinic: session.clinic },
  }).breakdown : undefined);
  const all = await MissionAttempt.find({ studentId: attempt.studentId, missionId: attempt.missionId }).select('score xpEarned attemptedAt').lean();
  const before = all.filter((a) => String(a._id) !== String(attempt._id) && new Date(a.attemptedAt) <= new Date(attempt.attemptedAt));
  return {
    attempt,
    score: attempt.score,
    isPassed: attempt.isPassed,
    xpEarned: attempt.xpEarned,
    breakdown,
    bestScore: Math.max(0, ...all.map((a) => a.score ?? 0)),
    previousBest: before.length ? Math.max(...before.map((a) => a.score ?? 0)) : null,
    levelXP: all.reduce((s, a) => s + (a.xpEarned ?? 0), 0),
    repeat: true,
  };
}

/**
 * GET /api/missionAttempts/:attemptId/clinic/result
 * The result of the student's own completed Plant Clinic attempt (to reopen
 * the result panel after a refresh). Only after completion: the answer key
 * is part of it.
 */
export async function clinicResultRoute(req, res) {
  const attemptId = req.params.attemptId;
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const session = await MissionSession.findById(attemptId).lean();
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found.');
  if (String(session.studentId) !== String(req.user._id)) throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  if (session.status !== SESSION_STATUS.SUBMITTED || !session.attemptId || !session.clinic) throw sessionError(409, 'not_completed', 'This level is not completed yet.');
  const mission = await pinnedContent(await Mission.findById(session.missionId).lean(), session);
  const result = mission ? await completedClinicResult(session, mission) : null;
  if (!result) throw httpError(404, 'No result for this attempt.');
  res.json(result);
}

/** The pages a student locked one by one in this (own) Plant Clinic attempt, or null when there are none. */
async function lockedClinicPages(attemptId, userId) {
  if (!attemptId || !mongoose.isValidObjectId(attemptId)) return null;
  const session = await MissionSession.findById(attemptId).select('studentId clinic').lean();
  if (!session || String(session.studentId) !== String(userId)) return null;
  const pages = submittedPages(session.clinic);
  return Object.keys(pages).length ? pages : null;
}

/**
 * POST /api/missionAttempts/:attemptId/clinic/page  { plantId, page }
 *
 * Submits one journal page and locks it. The answer is checked for form
 * (finished, known ids, one page per client, pinned clues only from tools
 * the server answered for that plant) but never for correctness: the reply
 * says only that it was recorded. Sending the same page again is harmless;
 * changing a locked page is refused.
 */
export async function clinicPageRoute(req, res) {
  const { session, mission } = await clinicSession(req);
  const plantId = String(req.body?.plantId ?? '');
  const result = submitClinicPage(mission.scenarioData, session.clinic, plantId, req.body?.page);
  if (!result.ok) throw sessionError(result.code === 'page_locked' || result.code === 'request_taken' ? 409 : 400, result.code, result.error);
  if (!result.repeat) await saveClinic(session, result.record); // (also a client match added to an older Healthy page)
  const record = result.repeat ? session.clinic : result.record;
  const progress = clinicProgress(mission.scenarioData, submittedPages(record));
  res.json({ plantId, submitted: true, repeat: result.repeat, amended: Boolean(result.amended), page: result.page, pages: Object.keys(submittedPages(record)), answered: progress.count, total: progress.total, ready: progress.done });
}

/**
 * GET /api/missionAttempts/:attemptId/clinic
 * The student's own locked pages and tool counts, to restore them on Resume
 * (on any browser). No answer key.
 */
export async function clinicStateRoute(req, res) {
  const { session, mission } = await clinicSession(req);
  const rules = clinicRules(mission.scenarioData);
  const uses = session.clinic.uses ?? {};
  res.json({
    pages: submittedPages(session.clinic),
    left: Object.fromEntries(Object.entries(rules.limits).map(([t, n]) => [t, Math.max(0, n - (uses[t] ?? 0))])),
    hintsLeft: Math.max(0, rules.hintsPerLevel - (session.clinic.hints ?? 0)),
    ready: clinicReady(mission.scenarioData, session.clinic),
  });
}

/** The student's own in-progress Pest Identification session, with its mission. */
async function pestSession(req) {
  const attemptId = req.params.attemptId;
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const session = await MissionSession.findById(attemptId).lean();
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found. Please start the mission again.');
  if (String(session.studentId) !== String(req.user._id)) throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  if (session.status === SESSION_STATUS.REPLACED) throw sessionError(409, 'attempt_replaced', 'This mission was opened in another tab. Please continue there or restart.');
  if (session.status !== SESSION_STATUS.IN_PROGRESS) throw sessionError(409, 'attempt_already_submitted', 'This attempt has already been submitted.');
  if (sessionExpired(session)) throw sessionError(409, 'attempt_expired', EXPIRED_MESSAGE);
  await touchSession(session);
  if (!session.pest) throw httpError(400, 'This attempt is not a Pest Identification level.');
  const mission = await pinnedContent(await Mission.findById(session.missionId).lean(), session);
  if (!mission) throw httpError(404, 'Mission not found.');
  return { session, mission };
}

/* Saves the record only if it is still the one that was read (two requests at once cannot both count). */
async function savePest(session, next) {
  const updated = await MissionSession.findOneAndUpdate(
    { _id: session._id, status: SESSION_STATUS.IN_PROGRESS, 'pest.v': session.pest.v ?? 0 },
    { $set: { pest: { ...next, v: (session.pest.v ?? 0) + 1 } } },
    { returnDocument: 'after' },
  );
  if (!updated) throw httpError(409, 'Another action was in progress. Please try again.');
}

/**
 * POST /api/missionAttempts/:attemptId/pest/timer  { start?: boolean }
 *
 * The Bug Lab clock. With start: true it records timerStartedAt once; pressing
 * Start again (or a reload) never restarts it. Without start it only reports.
 * The answer is the server's view: when the clock started, the limit, and the
 * seconds used and left, so a reload or a resume shows the same clock. Exiting
 * does not pause it. The browser only displays this; the server decides the
 * bonus at submit.
 */
export async function pestTimerRoute(req, res) {
  const { session, mission } = await pestSession(req);
  if (session.pest?.lab != null && session.pest.lab !== LAB_VERSION) throw sessionError(409, 'lab_stale', LAB_STALE);
  let startedAt = session.timerStartedAt ?? null;
  if (!startedAt && req.body?.start === true) {
    const now = new Date();
    // Only the first Start counts: the filter matches only while no start is stored.
    await MissionSession.updateOne({ _id: session._id, status: SESSION_STATUS.IN_PROGRESS, timerStartedAt: { $exists: false } }, { $set: { timerStartedAt: now } });
    startedAt = (await MissionSession.findById(session._id).select('timerStartedAt').lean())?.timerStartedAt ?? null;
  }
  const limitSeconds = timeLimitOf(applySettings(GAME_TYPES.PEST_ID, mission.scenarioData, session.settingsUsed));
  const now = Date.now();
  const elapsedSeconds = startedAt ? Math.max(0, (now - new Date(startedAt).getTime()) / 1000) : 0;
  res.json({
    startedAt,
    serverNow: new Date(now),
    limitSeconds,
    elapsedSeconds: Math.round(elapsedSeconds * 10) / 10,
    remainingSeconds: startedAt ? Math.max(0, Math.round((limitSeconds - elapsedSeconds) * 10) / 10) : limitSeconds,
    speedFactor: startedAt ? Math.round(speedFactor(elapsedSeconds, limitSeconds) * 1000) / 1000 : 1,
  });
}

/**
 * POST /api/missionAttempts/:attemptId/pest/act  { type, specimenId?, ... }
 *
 * One Bug Lab action, checked and counted on the server (utils/pestId.js):
 *   reveal   { specimenId, feature }        a hotspot (h1…) or caption chip (c1…): its title and text
 *   key      { specimenId, node, option }   one answer to the identification key
 *   species  { specimenId, pick }           the species card, after the key
 *   defend   { pest, card }                 a tray card dropped on a pest
 * The Bug Lab has no hints any more (lab 4): "guide", "look" and "hint" are
 * refused with 410 "hints_removed" and a plain message, and change nothing.
 * An answer is only ever sent back for what the student has just done (or
 * once a specimen or a pest runs out of tries).
 *
 * Every action carries the game version (`lab`). A page loaded before the
 * game was updated sends an older one (or none): it is refused with 409
 * "lab_stale", and the page offers to start the level again.
 */
/** Bug Lab hint actions of older pages: refused, never counted. */
const HINT_ACTIONS = ['guide', 'look', 'hint'];

export async function pestActRoute(req, res) {
  const { session, mission } = await pestSession(req);
  const data = mission.scenarioData;
  const rec = recOf(session.pest);
  const b = req.body ?? {};
  if (Number(b.lab) !== LAB_VERSION || (session.pest?.lab != null && session.pest.lab !== LAB_VERSION)) throw sessionError(409, 'lab_stale', LAB_STALE);
  if (!session.timerStartedAt) throw sessionError(409, 'timer_not_started', 'Press Start to begin the level first.');
  const sid = String(b.specimenId ?? '');
  const type = String(b.type ?? '');
  if (HINT_ACTIONS.includes(type)) throw sessionError(410, 'hints_removed', 'The Bug Lab has no hints. Zoom in with the hand lens to find the part the question asks for.');
  let result;
  if (type === 'reveal') result = applyReveal(data, rec, sid, String(b.feature ?? ''));
  else if (type === 'key') result = applyKey(data, rec, sid, String(b.node ?? ''), String(b.option ?? ''));
  else if (type === 'species') result = applySpecies(data, rec, sid, String(b.pick ?? ''));
  else if (type === 'defend') result = applyDefend(data, rec, String(b.pest ?? ''), String(b.card ?? ''));
  else throw sessionError(400, 'action_invalid', 'Unknown action.');
  if (!result.ok) {
    const conflict = ['key_done', 'species_done', 'defense_done', 'key_stale', 'nothing_left'].includes(result.code);
    throw sessionError(conflict ? 409 : 400, result.code ?? 'action_invalid', result.error);
  }
  const { ok, record, ...shown } = result;
  if (JSON.stringify(record) !== JSON.stringify(rec) || session.pest?.lab !== rec.lab) await savePest(session, record);
  const payload = shown.feature ?? shown;
  res.json({ type, ...(sid ? { specimenId: sid } : {}), ...payload });
}

/**
 * POST /api/missionAttempts/:attemptId/ping
 *
 * A quiet keep alive from an open, visible mission tab: it only marks the
 * session as active. It changes no score and records nothing else.
 */
export async function pingMissionAttempt(req, res) {
  const attemptId = req.params.attemptId;
  if (!mongoose.isValidObjectId(attemptId)) throw sessionError(400, 'attempt_invalid', 'Invalid attempt id.');
  const session = await MissionSession.findById(attemptId).lean();
  if (!session) throw sessionError(404, 'attempt_invalid', 'This mission attempt was not found. Please start the mission again.');
  if (String(session.studentId) !== String(req.user._id)) throw sessionError(403, 'attempt_forbidden', 'This mission attempt belongs to another account.');
  if (session.status === SESSION_STATUS.REPLACED) throw sessionError(409, 'attempt_replaced', 'This mission was opened in another tab. Please continue there or restart.');
  if (session.status !== SESSION_STATUS.IN_PROGRESS) throw sessionError(409, 'attempt_already_submitted', 'This attempt has already been submitted.');
  if (sessionExpired(session)) throw sessionError(409, 'attempt_expired', EXPIRED_MESSAGE);
  await touchSession(session);
  res.json({ ok: true });
}
