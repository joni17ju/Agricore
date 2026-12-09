import { Router } from 'express';
import { createModule, deleteModule, exportModuleVersions, getModule, getModuleGameLock, getModuleVersion, listArchivedModules, listModuleVersions, listModules, restoreModuleVersion, unarchiveModule, updateModule } from '../controllers/module.controller.js';
import { requireAdmin, requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/modules', requireAuth, listModules);
const editor = [requireAuth, requireRole('instructor'), requireContentEditor];
router.get('/modules/archived', ...editor, listArchivedModules);
router.get('/modules/:id/versions', ...editor, listModuleVersions);
router.get('/modules/:id/versions/export', requireAuth, requireAdmin, exportModuleVersions);
router.get('/modules/:id/versions/:number', ...editor, getModuleVersion);
router.post('/modules/:id/versions/:number/restore', ...editor, restoreModuleVersion);
router.post('/modules/:id/unarchive', ...editor, unarchiveModule);
router.get('/modules/:id', requireAuth, getModule);
router.get('/modules/:id/game-lock', requireAuth, requireRole('instructor'), getModuleGameLock);
router.post('/modules', requireAuth, requireRole('instructor'), requireContentEditor, createModule);
router.patch('/modules/:id', requireAuth, requireRole('instructor'), requireContentEditor, updateModule);
router.delete('/modules/:id', requireAuth, requireRole('instructor'), requireContentEditor, deleteModule);
export default router;
