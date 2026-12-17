import { Section, User } from '../models/index.js';
import { approvalEmail } from '../mail/approvalEmail.js';
import { isEmailConfigured, sendEmail } from '../mail/send.js';
import { siteUrlFrom } from '../mail/layout.js';
import { sectionLabelById } from './sectionLabel.js';

/**
 * The "your account is approved" email to a student.
 *
 * - Only when a student goes from pending to active because an instructor
 *   approved them (single approve, Approve all, or the user edit route). The
 *   callers call queueApprovalEmail only on that change, after it is saved.
 * - Once: approvalEmailSentAt and approvalEmailStatus are set on the user, and
 *   a user that has either is never emailed again. The status is claimed with
 *   one atomic update first, so two approvals at once cannot both send.
 * - Never in the way: it runs after the approval is saved, in the background,
 *   one email at a time with a short pause between them (the provider's rate
 *   limit), and it never throws. A failure is retried once after a short wait,
 *   then marked "failed". Log lines carry the user id only, never an email
 *   address, a key or any password.
 * - Not for seed or demo accounts, or for addresses that cannot be real
 *   (example.com, .test and other reserved names).
 */

export const approvalEmailSettings = {
  /** The provider call; tests replace it, so they never send anything. */
  transport: sendEmail,
  isConfigured: isEmailConfigured,
  retryDelayMs: 3000,
  /** The pause between two approval emails. */
  gapMs: 700,
  log: (line) => console.error(line),
};

/** Domains that are reserved for examples and tests, so never a real inbox. */
const RESERVED = ['example.com', 'example.org', 'example.net', 'example.edu'];
const RESERVED_TLDS = ['test', 'example', 'invalid', 'localhost', 'local'];

export function isDeliverableAddress(email) {
  const match = /^[^\s@]+@([^\s@]+\.[^\s@.]+)$/.exec(String(email ?? '').trim().toLowerCase());
  if (!match) return false;
  const domain = match[1];
  if (RESERVED.some((d) => domain === d || domain.endsWith(`.${d}`))) return false;
  return !RESERVED_TLDS.includes(domain.split('.').pop());
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let notConfiguredLogged = false;

async function instructorNameFor(approverId, sectionId) {
  const approver = approverId ? await User.findById(approverId).select('role firstName lastName').lean() : null;
  if (approver?.role === 'instructor') return `Prof. ${approver.firstName} ${approver.lastName}`;
  // Not approved by a known instructor: the section's instructor, if any.
  const section = sectionId ? await Section.findById(sectionId).select('instructorId').lean() : null;
  const owner = section?.instructorId ? await User.findById(section.instructorId).select('firstName lastName').lean() : null;
  return owner ? `Prof. ${owner.firstName} ${owner.lastName}` : null;
}

/**
 * Sends the email if it is due. Resolves with "sent", "failed" or
 * "skipped"; never rejects.
 */
export async function sendApprovalEmail(userId, { approverId = null, auto = false } = {}) {
  const settings = approvalEmailSettings;
  try {
    const user = await User.findById(userId)
      .select('role status email firstName lastName sectionId isSeedData approvalEmailSentAt approvalEmailStatus')
      .lean();
    if (!user || user.role !== 'student' || user.status !== 'active') return 'skipped';
    if (user.approvalEmailSentAt || user.approvalEmailStatus) return 'skipped';
    if (user.isSeedData || !isDeliverableAddress(user.email)) return 'skipped';
    if (!settings.isConfigured()) {
      if (!notConfiguredLogged) settings.log('[mail] approval emails are off: BREVO_API_KEY or MAIL_FROM_EMAIL is not set.');
      notConfiguredLogged = true;
      return 'skipped';
    }

    // Claim it: only one caller can move the status from nothing to "sending".
    const claim = await User.updateOne(
      { _id: user._id, status: 'active', approvalEmailSentAt: null, approvalEmailStatus: null },
      { $set: { approvalEmailStatus: 'sending' } },
    );
    if (claim.modifiedCount !== 1) return 'skipped';

    // The section with its batch, for example "BSA 1-A (A.Y. 2026-2027)".
    const sectionLabel = user.sectionId ? await sectionLabelById(user.sectionId, { inline: true, fallback: '' }) : '';
    const content = approvalEmail({
      firstName: user.firstName,
      instructorName: await instructorNameFor(approverId, user.sectionId),
      sectionName: sectionLabel || undefined,
      auto,
      siteUrl: siteUrlFrom(),
    });

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        await settings.transport({
          to: user.email,
          toName: `${user.firstName} ${user.lastName}`,
          fromName: 'AgriCore',
          ...content,
        });
        await User.updateOne({ _id: user._id }, { $set: { approvalEmailStatus: 'sent', approvalEmailSentAt: new Date() } });
        return 'sent';
      } catch (error) {
        settings.log(`[mail] approval email for user ${user._id} failed (try ${attempt} of 2): ${error?.status ?? ''} ${String(error?.message ?? 'unknown error').slice(0, 120)}`);
        if (attempt === 1) await wait(settings.retryDelayMs);
      }
    }
    await User.updateOne({ _id: user._id }, { $set: { approvalEmailStatus: 'failed' } });
    return 'failed';
  } catch (error) {
    settings.log(`[mail] approval email for user ${userId} could not be prepared: ${String(error?.message ?? error).slice(0, 120)}`);
    return 'failed';
  }
}

/* One at a time, in the order the approvals happened. */
let queue = Promise.resolve();

/**
 * Called right after a pending student was made active (and saved). Returns
 * at once; the email goes out in the background. The returned promise is for
 * tests and scripts only: callers in routes must not wait for it.
 */
export function queueApprovalEmail(userId, { approverId = null, auto = false } = {}) {
  const job = queue.then(async () => {
    const result = await sendApprovalEmail(userId, { approverId, auto });
    if (result !== 'skipped') await wait(approvalEmailSettings.gapMs);
    return result;
  });
  queue = job.catch(() => undefined);
  return job;
}

/** Resolves when every queued approval email is done (tests and scripts). */
export const approvalEmailsIdle = () => queue;
