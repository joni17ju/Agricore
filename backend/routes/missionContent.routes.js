import { Router } from 'express';
import {
  addMissionTerm, discardMissionDraft, getMissionContent, getModuleMissionContent, listMissionContentVersions, publishMissionContent, resetMissionContent,
  restoreMissionContent, saveMissionDraft, serveMissionPicture, uploadMissionPicture,
} from '../controllers/missionContent.controller.js';
import { requireAdmin, requireAuth, requireContentManager, requirePermission } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();
// The level list has no answers in it: everyone who may see Course Content can open it.
router.get('/modules/:id/mission-content', requireAuth, requireContentManager, requirePermission('content.view'), getModuleMissionContent);

// The content itself holds the answers: admin, or an instructor with "Edit mission content".
router.get('/missions/:id/content', requireAuth, requireContentManager, requirePermission('editMissionContent'), getMissionContent);
router.put('/missions/:id/content/draft', requireAuth, requireContentManager, requirePermission('editMissionContent'), saveMissionDraft);
router.delete('/missions/:id/content/draft', requireAuth, requireContentManager, requirePermission('editMissionContent'), discardMissionDraft);
router.post('/missions/:id/content/publish', requireAuth, requireContentManager, requirePermission('editMissionContent'), publishMissionContent);
router.get('/missions/:id/content/versions', requireAuth, requireContentManager, requirePermission('editMissionContent'), listMissionContentVersions);
router.post('/missions/:id/content/versions/:number/restore', requireAuth, requireContentManager, requirePermission('editMissionContent'), restoreMissionContent);
router.post('/missions/:id/content/reset', requireAuth, requireContentManager, requirePermission('editMissionContent'), resetMissionContent);
const pictureLimit = rateLimit({ name: 'mission-picture', windowMs: 10 * 60 * 1000, max: 120 });
router.post('/missions/:id/content/pictures', requireAuth, requireContentManager, requirePermission('editMissionContent'), pictureLimit, uploadMissionPicture);
router.get('/mission-pictures/:key', serveMissionPicture);
router.post('/mission-terms', requireAuth, requireAdmin, addMissionTerm);
export default router;
