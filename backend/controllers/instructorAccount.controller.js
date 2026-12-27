import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { httpError, toObjectId } from '../utils/http.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { PRESETS } from '../utils/permissions.js';
import { SALT_ROUNDS } from '../constants/auth.js';
import { assertGoodPassword, passwordContext } from '../utils/passwordCheck.js';
import { isEmailConfigured, sendEmail } from '../mail/send.js';
import { inviteEmail } from '../mail/inviteEmail.js';
import { hashInviteToken, inviteExpiry, looksLikeToken, newInviteToken, newTemporaryPassword } from '../utils/instructorInvite.js';
import { accountRow } from './admin.controller.js';

/**
 * The administrator makes instructor accounts here. The role is always
 * "instructor": nothing the browser sends can change it. Passwords, invite
 * tokens and links are never written to a log, the activity log or a file.
 */

export const DUPLICATE_MESSAGE = 'An account with this email already exists.';
const BAD_LINK = 'This link is not valid or has expired. Ask the program head to send a new invite.';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

/** "Maria Santos" becomes first "Maria", last "Santos"; "Ana Maria dela Cruz" keeps the first words together. */
export function splitName(fullName) {
  const name = String(fullName ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < 3) throw httpError(400, 'Enter the full name (at least 3 characters).');
  if (name.length > 100) throw httpError(400, 'The name is too long. Use at most 100 characters.');
  const parts = name.split(' ');
  if (parts.length < 2) throw httpError(400, 'Enter the first and last name.');
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
}

function cleanEmail(raw) {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email) throw httpError(400, 'Enter an email address.');
  if (email.length > 120 || !EMAIL_PATTERN.test(email)) throw httpError(400, 'Enter a valid email address, like name@school.edu.ph.');
  return email;
}

const nameOf = (u) => `${u.firstName} ${u.lastName}`.trim();

/** Emails the invite link. Throws when mail is off or fails; the caller decides what to do then. */
async function sendInvite(user, token) {
  if (!isEmailConfigured()) throw httpError(503, 'Email is not set up on this server.');
  const { subject, html, text } = inviteEmail({ firstName: user.firstName, token });
  await sendEmail({ to: user.email, toName: nameOf(user), subject, html, text });
}

/** An unguessable password nobody knows: the account cannot be used until a real one is set. */
const unusableHash = async () => bcrypt.hash(newInviteToken(), SALT_ROUNDS);

/** POST /api/admin/instructors { fullName, email, preset, sendInvite } */
export async function createInstructor(req, res) {
  const body = req.body ?? {};
  const { firstName, lastName } = splitName(body.fullName);
  const email = cleanEmail(body.email);
  // Only known presets. The role is not read from the request at all.
  const presetKey = body.preset === undefined || body.preset === '' ? 'standard' : String(body.preset);
  if (!Object.hasOwn(PRESETS, presetKey)) throw httpError(400, 'Choose a permission preset from the list.');
  const wantsInvite = body.sendInvite !== false;

  if (await User.exists({ email })) throw httpError(409, DUPLICATE_MESSAGE);

  const person = { firstName, lastName, email };
  let token = null;
  let temporaryPassword = null;
  const fields = {
    role: 'instructor',
    firstName,
    lastName,
    email,
    status: 'active',
    emailVerified: true,
    mustChangePassword: true,
    permissions: [...PRESETS[presetKey].keys],
    assignedSectionIds: [],
  };
  if (wantsInvite) {
    token = newInviteToken();
    fields.passwordHash = await unusableHash();
    fields.invite = { tokenHash: hashInviteToken(token), expiresAt: inviteExpiry(), sentAt: new Date() };
  } else {
    temporaryPassword = newTemporaryPassword(person);
    fields.passwordHash = await bcrypt.hash(temporaryPassword, SALT_ROUNDS);
  }

  let user;
  try {
    user = await User.create(fields);
  } catch (error) {
    if (error?.code === 11000) throw httpError(409, DUPLICATE_MESSAGE);
    throw error;
  }

  let inviteSent = false;
  let inviteFailed = false;
  if (wantsInvite) {
    try {
      await sendInvite(user, token);
      inviteSent = true;
    } catch {
      // No mail went out: fall back to a temporary password, shown once to the admin.
      inviteFailed = true;
      temporaryPassword = newTemporaryPassword(person);
      await User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(temporaryPassword, SALT_ROUNDS) }, $unset: { invite: 1 } });
    }
  }

  await logActivity({
    entityType: 'user', entityId: user._id, entityTitle: nameOf(user), action: 'create-instructor', actor: actorOf(req.user),
    summary: `Admin created instructor account for ${user.email}.`, changedFields: ['role'], details: { preset: presetKey, invite: inviteSent },
  });

  res.status(201).json({
    account: accountRow(user, 0),
    inviteSent,
    inviteFailed,
    // Shown once. It is in this answer only; the server keeps just the hash.
    ...(temporaryPassword ? { temporaryPassword } : {}),
  });
}

/** POST /api/admin/instructors/:id/resend-invite: a new link; the old link and any temporary password stop working. */
export async function resendInvite(req, res) {
  const target = await User.findOne({ _id: toObjectId(req.params.id, 'account id'), role: 'instructor' }).select('+invite');
  if (!target) throw httpError(404, 'Instructor not found.');
  const waiting = target.mustChangePassword === true || Boolean(target.invite?.tokenHash);
  if (!waiting) throw httpError(409, 'This instructor has already set a password, so no invite is needed.');

  const token = newInviteToken();
  await User.updateOne({ _id: target._id }, {
    $set: { passwordHash: await unusableHash(), mustChangePassword: true, invite: { tokenHash: hashInviteToken(token), expiresAt: inviteExpiry(), sentAt: new Date() } },
  });
  try {
    await sendInvite(target, token);
  } catch (error) {
    await User.updateOne({ _id: target._id }, { $unset: { invite: 1 } });
    throw error.status ? error : httpError(502, 'The invite email could not be sent.');
  }
  await logActivity({
    entityType: 'user', entityId: target._id, entityTitle: nameOf(target), action: 'resend-invite', actor: actorOf(req.user),
    summary: `Admin resent invite for ${target.email}.`,
  });
  res.json({ sent: true, email: target.email });
}

/** POST /api/auth/invite/accept { token, newPassword }: public; the token is the proof. */
export async function acceptInvite(req, res) {
  const { token, newPassword } = req.body ?? {};
  if (!looksLikeToken(token)) throw httpError(400, BAD_LINK);
  const hash = hashInviteToken(token);
  const user = await User.findOne({ 'invite.tokenHash': hash }).select('+invite');
  if (!user || !user.invite?.expiresAt || user.invite.expiresAt.getTime() <= Date.now()) throw httpError(400, BAD_LINK);
  assertGoodPassword(newPassword, passwordContext(user));
  // Claim the token and set the password in one step, so a second use finds nothing.
  const done = await User.updateOne(
    { _id: user._id, 'invite.tokenHash': hash },
    { $set: { passwordHash: await bcrypt.hash(String(newPassword), SALT_ROUNDS), passwordIsWeak: false, emailVerified: true }, $unset: { invite: 1, mustChangePassword: 1 } },
  );
  if (done.modifiedCount !== 1) throw httpError(400, BAD_LINK);
  res.json({ updated: true });
}
