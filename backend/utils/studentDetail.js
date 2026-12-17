/**
 * The student detail panel (docs/student-detail.md): one student's numbers, module by module,
 * plus the reminder and the profile picture. Read only on student data.
 *
 * Who may open a student: an instructor, only students of their own sections; the administrator,
 * any student; a student, never (403). The email is returned only to those two, the same people
 * who see it on the roster. Never a password, hash, reset code, token or answer key.
 */
import { Notification, Progress, Section, User } from '../models/index.js';
import { NOTIFICATION_TYPES } from '../models/Notification.js';
import { actorOf, logActivity } from './contentHistory.js';
import { hiddenMissionIds } from './gameSettings.js';
import { httpError } from './http.js';
import { sectionIdsOf } from './instructorSections.js';
import { isLessonRead } from './missionGate.js';
import { formatSectionLabel, withBatchName } from './sectionLabel.js';
import { PASS_MARK, STATUS, STATUS_LABELS } from './studentStatus.js';
import { performanceRows } from './studentPerformance.js';
import {
  analyzeClass,
  avatarColorOf,
  avatarPathOf,
  bestByMission,
  initialsOf,
  loadPublishedCourse,
  orderedClassRows,
} from './classDashboard.js';

export const REMINDER_GAP_HOURS = 24;
const RECENT_ITEMS = 10;
const average = (values) => {
  const valid = values.filter((v) => typeof v === 'number' && !Number.isNaN(v));
  return valid.length ? Math.round(valid.reduce((sum, v) => sum + v, 0) / valid.length) : null;
};

/** The student, if the viewer may open them; otherwise 403 (or 404 when there is no such student). */
export async function studentForViewer(viewer, studentId) {
  if (!['instructor', 'admin'].includes(viewer?.role)) throw httpError(403, 'Only instructors and the administrator can open a student.');
  const student = await User.findOne({ _id: studentId, role: 'student' })
    .select('firstName lastName email sectionId createdAt enrolledAt status earnedBadges updatedAt')
    .lean();
  if (!student) throw httpError(404, 'Student not found.');
  if (viewer.role === 'instructor') {
    const own = await sectionIdsOf(viewer);
    if (!own.includes(String(student.sectionId))) throw httpError(403, 'You can only open students in your own sections.');
  }
  return student;
}

const lessonLabel = (course, lesson) => {
  const module = course.modulesById.get(String(lesson?.moduleId));
  return lesson ? `Module ${module?.moduleNumber ?? '?'}, Lesson ${lesson.lessonNumber}: ${lesson.title}` : 'A lesson';
};

/** Module status: Completed, Locked (an earlier module is not done yet), Not started or In progress. */
export function moduleStatusOf({ isCleared, isUnlocked, lessonsRead, attempts }) {
  if (isCleared) return 'completed';
  if (lessonsRead === 0 && attempts === 0) return isUnlocked === false ? 'locked' : 'not-started';
  return 'in-progress';
}

export const MODULE_STATUS_LABELS = Object.freeze({
  completed: 'Completed',
  'in-progress': 'In progress',
  'not-started': 'Not started',
  locked: 'Locked',
});

/** The 3 lowest scoring lessons; `belowPassMark` tells whether any of them is under 70. */
export function needsPracticeOf(lessons) {
  const scored = lessons.filter((l) => l.score !== null).sort((a, b) => a.score - b.score || a.moduleNumber - b.moduleNumber || a.lessonNumber - b.lessonNumber);
  const list = scored.slice(0, 3);
  return { lessons: list, belowPassMark: list.some((l) => l.score < PASS_MARK) };
}

/** Previous and next student in the list the panel was opened from (same filters and order). */
export async function neighboursOf(viewer, studentId, context = {}) {
  let ids;
  if (context.list === 'roster') {
    const scope = viewer.role === 'admin' ? null : await sectionIdsOf(viewer);
    const filter = { role: 'student', status: { $in: ['active', 'inactive'] } };
    if (context.section) filter.sectionId = context.section;
    else if (scope) filter.sectionId = { $in: scope };
    if (scope && context.section && !scope.includes(String(context.section))) return { previousId: null, nextId: null, position: null, total: 0 };
    ids = (await User.find(filter).select('_id').sort({ lastName: 1, firstName: 1 }).lean()).map((u) => String(u._id));
  } else if (context.list === 'performance') {
    ids = (await performanceRows(viewer, context)).tableAll.map((r) => String(r.student._id));
  } else {
    ids = (await orderedClassRows(viewer, context)).ordered.map((r) => String(r.student._id));
  }
  const at = ids.indexOf(String(studentId));
  if (at < 0) return { previousId: null, nextId: null, position: null, total: ids.length };
  return { previousId: ids[at - 1] ?? null, nextId: ids[at + 1] ?? null, position: at + 1, total: ids.length };
}

async function lastReminderAt(studentId) {
  const last = await Notification.findOne({ userId: studentId, type: NOTIFICATION_TYPES.REMINDER }).sort({ createdAt: -1 }).select('createdAt').lean();
  return last?.createdAt ?? null;
}

const nextReminderAt = (last) => (last ? new Date(new Date(last).getTime() + REMINDER_GAP_HOURS * 3600000) : null);

/** Everything the panel shows. `context` is the list the panel was opened from, for the arrows. */
export async function studentDetail(viewer, studentId, context = {}, now = new Date()) {
  const student = await studentForViewer(viewer, studentId);
  const [sections, course, progress, hidden, nav, reminderLast] = await Promise.all([
    student.sectionId ? Section.find({ _id: student.sectionId }).select('sectionName termId').lean().then(withBatchName) : [],
    loadPublishedCourse(),
    Progress.find({ studentId: student._id }).select('lessonId status fourAStages updatedAt').lean(),
    hiddenMissionIds(student.sectionId),
    neighboursOf(viewer, studentId, context),
    lastReminderAt(student._id),
  ]);
  const { rows } = await analyzeClass({ students: [student], sections, course, now });
  const row = rows[0];
  const section = sections[0] ?? null;
  const missions = course.missions.filter((m) => !hidden.has(String(m._id)));
  const progressBy = new Map(progress.map((p) => [String(p.lessonId), p]));
  const passed = new Set(row.attempts.filter((a) => a.isPassed).map((a) => String(a.missionId)));
  const lessonsSorted = [...course.lessons].sort((a, b) => a.lessonNumber - b.lessonNumber);

  const allLessons = [];
  const modules = course.modules.map((module) => {
    const lessons = lessonsSorted.filter((l) => String(l.moduleId) === String(module._id));
    const levelIds = new Set(missions.filter((m) => lessons.some((l) => String(l._id) === String(m.lessonId))).map((m) => String(m._id)));
    const moduleAttempts = row.attempts.filter((a) => levelIds.has(String(a.missionId)));
    const lessonRows = lessons.map((lesson) => {
      const ids = new Set(missions.filter((m) => String(m.lessonId) === String(lesson._id)).map((m) => String(m._id)));
      const own = row.attempts.filter((a) => ids.has(String(a.missionId)));
      const entry = {
        lessonId: String(lesson._id),
        lessonNumber: lesson.lessonNumber,
        moduleNumber: module.moduleNumber,
        title: lesson.title,
        read: isLessonRead(lesson, progressBy.get(String(lesson._id))),
        score: average([...bestByMission(own).values()].map((a) => a.score)),
        attempts: own.length,
        levels: ids.size,
      };
      allLessons.push(entry);
      return entry;
    });
    const chain = row.chain.modules.find((m) => m.moduleId === String(module._id)) ?? {};
    const lessonsRead = lessonRows.filter((l) => l.read).length;
    const status = moduleStatusOf({ isCleared: chain.isCleared, isUnlocked: chain.isUnlocked, lessonsRead, attempts: moduleAttempts.length });
    return {
      moduleId: String(module._id),
      moduleNumber: module.moduleNumber,
      title: module.title,
      status,
      statusLabel: MODULE_STATUS_LABELS[status],
      lessonsRead,
      lessonsTotal: lessons.length,
      levelsPassed: [...levelIds].filter((id) => passed.has(id)).length,
      levelsTotal: levelIds.size,
      // The mission gate: levels open only after every lesson of the module is read.
      levelsLocked: lessonsRead < lessons.length,
      averageScore: average([...bestByMission(moduleAttempts).values()].map((a) => a.score)),
      lessons: lessonRows,
    };
  });

  const recent = [
    ...row.attempts.map((a) => {
      const mission = course.missionsById.get(String(a.missionId));
      const lesson = course.lessonsById.get(String(mission?.lessonId));
      return { id: `a${a._id}`, type: 'attempt', at: a.attemptedAt, text: `${lessonLabel(course, lesson)}, level ${mission?.levelNumber ?? '?'}`, score: a.score, isPassed: a.isPassed };
    }),
    ...progress.filter((p) => course.lessonsById.has(String(p.lessonId)) && isLessonRead(course.lessonsById.get(String(p.lessonId)), p)).map((p) => ({
      id: `p${p._id}`, type: 'lesson', at: p.updatedAt, text: `Read ${lessonLabel(course, course.lessonsById.get(String(p.lessonId)))}`,
    })),
  ].filter((item) => item.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, RECENT_ITEMS);

  const levelsPassed = modules.reduce((sum, m) => sum + m.levelsPassed, 0);
  const levelsTotal = modules.reduce((sum, m) => sum + m.levelsTotal, 0);
  const canSeeEmail = viewer.role === 'admin' || viewer.role === 'instructor';
  const hasAvatar = Boolean(await User.exists({ _id: student._id, avatarUrl: { $nin: [null, ''] } }));
  const next = nextReminderAt(reminderLast);

  return {
    student: {
      id: String(student._id),
      name: `${student.firstName} ${student.lastName}`,
      firstName: student.firstName,
      initials: initialsOf(student),
      avatarColor: avatarColorOf(student._id),
      avatar: hasAvatar ? avatarPathOf(student._id, student.updatedAt) : null,
      ...(canSeeEmail ? { email: student.email } : {}),
      section: formatSectionLabel(section, { fallback: 'No section' }),
      accountStatus: student.status,
      status: row.status,
      statusLabel: STATUS_LABELS[row.status],
      why: row.reason,
      progressPercent: row.course.progressPercent,
      averageScore: row.course.averageBestScore,
      levelsPassed,
      levelsTotal,
      xp: row.xp,
      badges: (student.earnedBadges ?? []).map((b) => ({ code: b.code, earnedAt: b.earnedAt })),
      lastActiveAt: row.lastActiveAt,
      daysInactive: row.course.daysInactive,
      joinedAt: student.enrolledAt ?? student.createdAt ?? null,
    },
    modules,
    needsPractice: needsPracticeOf(allLessons),
    recent,
    nav,
    reminder: { canSend: !next || next <= now, nextAllowedAt: next && next > now ? next.toISOString() : null },
    passMark: PASS_MARK,
  };
}

/** The reminder text, in easy words, by status. */
export function reminderMessage({ firstName, status, reasonCode, moduleNumber }) {
  const hi = `Hi ${firstName},`;
  if (status === STATUS.FINISHED) return `${hi} great work finishing every module in AgriCore! Your instructor says keep it up.`;
  if (reasonCode === 'not-started' || reasonCode === 'never-started') return `${hi} your instructor invites you to start Module ${moduleNumber} in AgriCore.`;
  if (reasonCode === 'low-score') return `${hi} your instructor invites you to practice Module ${moduleNumber} again in AgriCore. You can do it!`;
  return `${hi} your instructor invites you to continue Module ${moduleNumber} in AgriCore.`;
}

/** Sends one reminder (a notification), at most one per student per 24 hours, and logs it. */
export async function sendReminder(viewer, studentId, now = new Date()) {
  const student = await studentForViewer(viewer, studentId);
  const last = await lastReminderAt(student._id);
  const next = nextReminderAt(last);
  if (next && next > now) {
    const hours = Math.max(1, Math.ceil((next - now) / 3600000));
    const error = httpError(429, `${student.firstName} already got a reminder in the last 24 hours. You can send another in about ${hours} ${hours === 1 ? 'hour' : 'hours'}.`);
    error.retryAfter = Math.ceil((next - now) / 1000);
    throw error;
  }
  const sections = student.sectionId ? await Section.find({ _id: student.sectionId }).select('sectionName termId').lean() : [];
  const course = await loadPublishedCourse();
  const { rows } = await analyzeClass({ students: [student], sections, course, now });
  const row = rows[0];
  const open = row.chain.modules.find((m) => !m.isCleared);
  const moduleNumber = course.modulesById.get(open?.moduleId)?.moduleNumber ?? course.modules[0]?.moduleNumber ?? 1;
  const body = reminderMessage({ firstName: student.firstName, status: row.status, reasonCode: row.reasonCode, moduleNumber });
  await Notification.create({
    userId: student._id,
    type: NOTIFICATION_TYPES.REMINDER,
    title: 'A reminder from your instructor',
    body,
    link: '/student/modules',
    meta: { fromId: viewer._id, fromRole: viewer.role },
  });
  const name = `${student.firstName} ${student.lastName}`;
  await logActivity({ entityType: 'user', entityId: student._id, entityTitle: name, action: 'send-reminder', actor: actorOf(viewer), summary: `Sent a reminder to ${name}.` });
  return { sent: true, message: `Reminder sent to ${student.firstName}.`, body, nextAllowedAt: new Date(now.getTime() + REMINDER_GAP_HOURS * 3600000).toISOString() };
}

/** The profile picture as an image (decoded from the stored data URL), for those who may open the student. */
export async function avatarImage(viewer, studentId) {
  const isSelf = String(viewer?._id) === String(studentId);
  if (!isSelf) await studentForViewer(viewer, studentId);
  const user = await User.findById(studentId).select('avatarUrl').lean();
  const match = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,(.+)$/i.exec(user?.avatarUrl ?? '');
  if (!match) throw httpError(404, 'No profile picture.');
  return { type: match[1].toLowerCase(), bytes: Buffer.from(match[3], 'base64') };
}

