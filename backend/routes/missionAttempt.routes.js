import { Router } from 'express';
import { attemptMission, checkLabellingRound, clinicHintRoute, clinicPageRoute, clinicResultRoute, clinicStateRoute, createMissionAttempt, decideRoute, hintLabellingRound, listMissionAttempts, startMissionAttempt, clinicToolRoute, pestActRoute, pestTimerRoute, pingMissionAttempt } from '../controllers/missionAttempt.controller.js';
import { requireAuth, requireSelfOrStaff, requirePermission } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

/*
 * Generous for real play (a level takes a minute or more), tight enough that
 * a script hammering start or submit is cut off.
 */
const startLimit = rateLimit({ name: 'mission-start', windowMs: 5 * 60 * 1000, max: 40 });
const submitLimit = rateLimit({ name: 'mission-submit', windowMs: 5 * 60 * 1000, max: 30 });

const router = Router();
router.get('/missionAttempts', requireAuth, requireSelfOrStaff((req) => req.query.studentId), requirePermission('students.view'), listMissionAttempts);
// Declared before any '/missionAttempts/:id' route could shadow "start".
router.post('/missionAttempts/start', requireAuth, startLimit, startMissionAttempt);
// Photo labelling: the server checks each round (the answer key never reaches the browser).
const checkLimit = rateLimit({ name: 'labelling-check', windowMs: 5 * 60 * 1000, max: 200 });
// Resume: the level as this play started it, without the answers.
router.get('/missionAttempts/:attemptId/mission', requireAuth, checkLimit, attemptMission);
router.post('/missionAttempts/:attemptId/ping', requireAuth, checkLimit, pingMissionAttempt);
router.post('/missionAttempts/:attemptId/decide', requireAuth, checkLimit, decideRoute);
router.post('/missionAttempts/:attemptId/check', requireAuth, checkLimit, checkLabellingRound);
router.post('/missionAttempts/:attemptId/hint', requireAuth, checkLimit, hintLabellingRound);
// Plant Clinic: each tool use and hint is answered and counted by the server.
router.post('/missionAttempts/:attemptId/clinic/tool', requireAuth, checkLimit, clinicToolRoute);
router.post('/missionAttempts/:attemptId/clinic/hint', requireAuth, checkLimit, clinicHintRoute);
router.post('/missionAttempts/:attemptId/clinic/page', requireAuth, checkLimit, clinicPageRoute);
router.get('/missionAttempts/:attemptId/clinic', requireAuth, checkLimit, clinicStateRoute);
router.get('/missionAttempts/:attemptId/clinic/result', requireAuth, checkLimit, clinicResultRoute);
// Pest Identification: each clue, check and hint is answered and counted by the server.
// The Bug Lab takes about 50 small actions a level (reveals, key answers, matches): its own, roomier limit.
const pestLimit = rateLimit({ name: 'pest-act', windowMs: 5 * 60 * 1000, max: 400 });
router.post('/missionAttempts/:attemptId/pest/act', requireAuth, pestLimit, pestActRoute);
router.post('/missionAttempts/:attemptId/pest/timer', requireAuth, pestLimit, pestTimerRoute);
router.post('/missionAttempts', requireAuth, submitLimit, requireSelfOrStaff((req) => req.body?.studentId), createMissionAttempt);
export default router;
