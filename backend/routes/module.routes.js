import { Router } from 'express';
import { createModule, deleteModule, getModule, getModuleGameLock, listModules, updateModule } from '../controllers/module.controller.js';
import { requireAuth, requireContentEditor, requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/modules', requireAuth, listModules);
router.get('/modules/:id', requireAuth, getModule);
router.get('/modules/:id/game-lock', requireAuth, requireRole('instructor'), getModuleGameLock);
router.post('/modules', requireAuth, requireRole('instructor'), requireContentEditor, createModule);
router.patch('/modules/:id', requireAuth, requireRole('instructor'), requireContentEditor, updateModule);
router.delete('/modules/:id', requireAuth, requireRole('instructor'), requireContentEditor, deleteModule);
export default router;
