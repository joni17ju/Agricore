import { Router } from 'express';
import { adminLogin, changePassword, login, me, register } from '../controllers/auth.controller.js';
import { requestPasswordReset, resetPassword, verifyResetCode } from '../controllers/passwordReset.controller.js';
import { resendVerification, verifyEmail } from '../controllers/emailVerification.controller.js';
import { acceptInvite } from '../controllers/instructorAccount.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();
// The instructor email check. Per-account limits live in the controller;
// these per-address ceilings stop one machine trying many accounts.
const verifyLimit = rateLimit({ name: 'verify-email', windowMs: 15 * 60 * 1000, max: 40, message: 'Too many tries. Please wait a few minutes and try again.' });
const resendLimit = rateLimit({ name: 'resend-verification', windowMs: 15 * 60 * 1000, max: 20, message: 'Too many tries. Please wait a few minutes and try again.' });
const adminLoginLimit = rateLimit({ name: 'admin-login', windowMs: 15 * 60 * 1000, max: 120, message: 'Too many attempts. Please try again in a few minutes.' });
router.post('/auth/login', login);
// The hidden administrator page. Its own route and its own address limit; the lockout is shared with the main login.
router.post('/auth/admin-login', adminLoginLimit, adminLogin);
// Generous, so a whole class on one campus address can sign up.
const registerLimit = rateLimit({ name: 'register', windowMs: 15 * 60 * 1000, max: 200, message: 'Too many tries. Please wait a few minutes and try again.' });
router.post('/auth/register', registerLimit, register);
router.post('/auth/verify-email', verifyLimit, verifyEmail);
router.post('/auth/resend-verification', resendLimit, resendVerification);
// Public by necessity: someone who has forgotten their password cannot hold
// a session. Abuse is bounded by the per-account limits in the controller.
router.post('/auth/forgot-password', requestPasswordReset);
router.post('/auth/verify-reset-code', verifyResetCode);
router.post('/auth/reset-password', resetPassword);
const inviteLimit = rateLimit({ name: 'accept-invite', windowMs: 15 * 60 * 1000, max: 30, message: 'Too many tries. Please wait a few minutes and try again.' });
router.post('/auth/invite/accept', inviteLimit, acceptInvite);
router.get('/auth/me', requireAuth, me);
router.patch('/auth/change-password', requireAuth, changePassword);
export default router;
