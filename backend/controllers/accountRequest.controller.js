import { Section, User } from '../models/index.js';
import { httpError, toObjectId } from '../utils/http.js';
import { requestScope } from '../utils/instructorSections.js';
import { notifyAccountApproved } from '../utils/notify.js';
import { queueApprovalEmail } from '../utils/approvalEmail.js';
import { withBatchName } from '../utils/sectionLabel.js';

/**
 * Account requests, per section.
 *
 * A student asks to join one section by typing its section password; the
 * request waits (status "pending") for an instructor of that section. An
 * instructor sees and acts on requests for their own sections only, plus
 * "unassigned" requests (a section nobody looks after), which every instructor
 * sees because instructors only manage their own sections. Anything else answers 404. Approving
 * never changes the section the student chose.
 */

const REQUEST_FIELDS = 'firstName lastName email schoolId avatarUrl sectionId status role createdAt';

/** A pending student this instructor may act on, or a 404. */
async function findRequest(instructor, id) {
  const student = await User.findById(toObjectId(id, 'request id')).select(REQUEST_FIELDS);
  if (!student || student.role !== 'student' || student.status !== 'pending') throw httpError(404, 'Request not found.');
  const scope = await requestScope(instructor);
  if (!scope.allows(student.sectionId)) throw httpError(404, 'Request not found.');
  return student;
}

async function approve(student, approver) {
  // Only the status changes; the section stays the one the student chose.
  const result = await User.updateOne({ _id: student._id, status: 'pending' }, { $set: { status: 'active', enrolledAt: new Date() } });
  if (result.modifiedCount !== 1) return false;
  await notifyAccountApproved(student);
  // In the background, after the approval is saved; it never fails the approval.
  queueApprovalEmail(student._id, { approverId: approver._id });
  return true;
}

/**
 * GET /api/account-requests
 *
 * { sections: [{ _id, sectionName, pendingCount }], unassigned: { pendingCount },
 *   requests: [{ _id, firstName, lastName, email, schoolId, avatarUrl, createdAt, sectionId, sectionName, unassigned }] }
 */
export async function listAccountRequests(req, res) {
  const scope = await requestScope(req.user);
  const [pending, ownSections] = await Promise.all([
    User.find({ role: 'student', status: 'pending' }).select(REQUEST_FIELDS).sort({ createdAt: 1 }).lean(),
    Section.find({ _id: { $in: [...scope.own] } }).select('sectionName termId autoApproveStudents').sort({ sectionName: 1 }).lean().then(withBatchName),
  ]);
  const visible = pending.filter((s) => scope.allows(s.sectionId));
  const found = await withBatchName(await Section.find({ _id: { $in: visible.map((s) => s.sectionId).filter(Boolean) } }).select('sectionName termId').lean());
  const names = new Map(found.map((s) => [String(s._id), s.sectionName]));
  const years = new Map(found.map((s) => [String(s._id), s.schoolYear]));
  const requests = visible.map((s) => {
    const own = scope.own.has(String(s.sectionId));
    return {
      _id: s._id,
      firstName: s.firstName,
      lastName: s.lastName,
      email: s.email,
      schoolId: s.schoolId ?? null,
      avatarUrl: s.avatarUrl ?? null,
      createdAt: s.createdAt,
      sectionId: s.sectionId ?? null,
      sectionName: names.get(String(s.sectionId)) ?? 'No section',
      schoolYear: years.get(String(s.sectionId)) ?? null,
      unassigned: !own,
    };
  });
  res.json({
    sections: ownSections.map((s) => ({ _id: s._id, sectionName: s.sectionName, schoolYear: s.schoolYear, autoApproveStudents: s.autoApproveStudents === true, pendingCount: requests.filter((r) => !r.unassigned && String(r.sectionId) === String(s._id)).length })),
    unassigned: { pendingCount: requests.filter((r) => r.unassigned).length },
    requests,
  });
}

/** POST /api/account-requests/:id/approve */
export async function approveAccountRequest(req, res) {
  const student = await findRequest(req.user, req.params.id);
  await approve(student, req.user);
  res.json({ approved: true, _id: student._id, sectionId: student.sectionId });
}

/** DELETE /api/account-requests/:id — reject: the pending record is removed, so the person can sign up again. */
export async function rejectAccountRequest(req, res) {
  const student = await findRequest(req.user, req.params.id);
  await User.deleteOne({ _id: student._id, status: 'pending' });
  res.json({ rejected: true, _id: student._id });
}

/**
 * POST /api/account-requests/approve-all { sectionId }
 *
 * Approves every pending request for one of the instructor's own sections.
 * Unassigned requests are approved one by one, after a look at each.
 */
export async function approveAllInSection(req, res) {
  const sectionId = toObjectId(req.body?.sectionId, 'section id');
  const scope = await requestScope(req.user);
  if (!scope.own.has(String(sectionId))) throw httpError(404, 'Section not found.');
  const students = await User.find({ role: 'student', status: 'pending', sectionId }).select(REQUEST_FIELDS);
  let approved = 0;
  // One by one; the emails are queued and go out one at a time with a short pause.
  for (const student of students) if (await approve(student, req.user)) approved += 1;
  res.json({ approved });
}
