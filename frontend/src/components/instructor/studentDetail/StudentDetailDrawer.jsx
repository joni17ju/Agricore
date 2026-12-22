import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Modal, { ConfirmDialog } from '../../common/Modal.jsx';
import Icon from '../../common/Icon.jsx';
import InfoTooltip from '../../common/InfoTooltip.jsx';
import StudentAvatar from '../../common/StudentAvatar.jsx';
import Button, { IconButton } from '../../common/Button.jsx';
import { useAsync } from '../../../hooks/useAsync.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { can } from '../../../utils/contentPermission.js';
import { ExportLocked } from '../../reports/ExportMenu.jsx';
import StudentReportButtons from '../../reports/StudentReportButtons.jsx';
import { useToast } from '../../../context/ToastContext.jsx';
import { getStudentDetail, sendStudentReminder } from '../../../services/studentDetailService.js';
import { StatusChip } from '../dashboard/DashboardChrome.jsx';
import { PASS_MARK } from '../../../utils/studentStatus.js';
import {
  MODULE_STATUS_ICONS,
  activityDate,
  attemptsText,
  countOf,
  joinedLine,
  lastActiveLine,
  moduleAria,
  reminderConfirmText,
  scoreText,
  summaryTiles,
} from './detailText.js';
import '../dashboard/classDashboard.css';
import './studentDetail.css';

/**
 * The student opened in the panel lives in the address (?student=<id>), so a link or a reload
 * opens the same student. The server checks the role on every load.
 */
export function useStudentDrawer() {
  const [params, setParams] = useSearchParams();
  const studentId = params.get('student');
  // Opening from a list adds a history step (Back closes the panel); the arrows replace it.
  const isOpen = Boolean(studentId);
  const open = useCallback((id) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('student', id);
      return next;
    }, { replace: isOpen });
  }, [setParams, isOpen]);
  const close = useCallback(() => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('student');
      return next;
    }, { replace: true });
  }, [setParams]);
  return { studentId: studentId && /^[a-f0-9]{24}$/i.test(studentId) ? studentId : null, open, close };
}

function ProgressRing({ value }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="sd-ring" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
      <circle cx="20" cy="20" r={r} className="sd-ring__track" />
      <circle cx="20" cy="20" r={r} className="sd-ring__fill" strokeDasharray={`${(c * Math.min(100, value)) / 100} ${c}`} transform="rotate(-90 20 20)" />
    </svg>
  );
}

function ScoreBar({ value }) {
  return (
    <span className="sd-scorebar" aria-hidden="true">
      <span className={`sd-scorebar__fill ${value !== null && value < PASS_MARK ? 'is-low' : ''}`} style={{ width: `${value ?? 0}%` }} />
      <span className="sd-scorebar__mark" style={{ left: `${PASS_MARK}%` }} />
    </span>
  );
}

function Bar({ label, done, total, locked }) {
  const width = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="sd-bar">
      <div className="sd-bar__text">
        <span>{label}</span>
        <strong>{locked ? <><Icon name="lock" size={14} /> Locked until the module is read</> : countOf(done, total)}</strong>
      </div>
      <span className="sd-bar__track" aria-hidden="true"><span className="sd-bar__fill" style={{ width: `${locked ? 0 : width}%` }} /></span>
    </div>
  );
}

function ModuleCard({ module: m }) {
  const [open, setOpen] = useState(false);
  const listId = `sd-lessons-${m.moduleId}`;
  return (
    <li className={`sd-module sd-module--${m.status}`} aria-label={moduleAria(m)}>
      <div className="sd-module__head">
        <div className="sd-module__title">
          <span className="sd-module__number">Module {m.moduleNumber}</span>
          <strong>{m.title}</strong>
        </div>
        <span className={`sd-mchip sd-mchip--${m.status}`}><Icon name={MODULE_STATUS_ICONS[m.status]} size={14} /> {m.statusLabel}</span>
      </div>
      {m.status === 'locked' ? (
        <p className="sd-module__locked"><Icon name="lock" size={16} /> Locked until the earlier module is read.</p>
      ) : (
        <>
          <Bar label="Lessons read" done={m.lessonsRead} total={m.lessonsTotal} />
          <Bar label="Mission levels passed" done={m.levelsPassed} total={m.levelsTotal} locked={m.levelsLocked && m.levelsPassed === 0} />
        </>
      )}
      <div className="sd-module__foot">
        <span>Module average: <strong>{scoreText(m.averageScore)}</strong></span>
        <button type="button" className="sd-linkbtn" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide lessons' : 'Show lessons'} <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} />
        </button>
      </div>
      {open && (
        <ul className="sd-lessons" id={listId}>
          {m.lessons.map((l) => (
            <li key={l.lessonId}>
              <Icon name={l.read ? 'check-circle' : 'book'} size={16} className={l.read ? 'is-read' : 'is-unread'} />
              <span className="sd-lessons__title">Lesson {l.lessonNumber}: {l.title}</span>
              <span className="sd-lessons__meta">
                {l.read ? 'Read' : 'Not read'} | {l.levels ? `${scoreText(l.score)} | ${attemptsText(l.attempts)}` : 'No mission level'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Skeleton() {
  return (
    <div className="sd-body" aria-busy="true" aria-label="Loading the student">
      <span className="cd-skel cd-skel--line" />
      <div className="sd-tiles">{[0, 1, 2, 3].map((i) => <span key={i} className="cd-skel sd-skel-tile" />)}</div>
      {[0, 1, 2].map((i) => <span key={i} className="cd-skel sd-skel-card" />)}
    </div>
  );
}

/**
 * The student detail panel: one shared drawer for the dashboard, Student Performance and the
 * roster. `context` names the list it came from (and its filters) so the arrows follow that list.
 */
export default function StudentDetailDrawer({ studentId, context = { list: 'dashboard' }, onClose, onNavigate }) {
  const { user } = useAuth();
  const toast = useToast();
  const contextKey = JSON.stringify(context);
  const state = useAsync(() => (studentId ? getStudentDetail(studentId, context) : Promise.resolve(null)), [studentId, contextKey]);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [reminderNote, setReminderNote] = useState(null);
  const data = state.data?.student?.id === studentId ? state.data : null;
  const s = data?.student;
  const nav = data?.nav ?? {};

  useEffect(() => setReminderNote(null), [studentId]);

  // Left and right keys move to the previous and next student (not while typing or in a dialog on top).
  useEffect(() => {
    if (!studentId) return undefined;
    const onKey = (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.altKey || event.ctrlKey || event.metaKey || confirming) return;
      const t = event.target;
      if (t?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const id = event.key === 'ArrowLeft' ? nav.previousId : nav.nextId;
      if (id) {
        event.preventDefault();
        onNavigate?.(id);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [studentId, nav.previousId, nav.nextId, confirming, onNavigate]);

  const send = async () => {
    setSending(true);
    try {
      const result = await sendStudentReminder(studentId);
      toast.success(result.message);
      setReminderNote({ tone: 'good', text: `${result.message} They will see: "${result.body}"` });
      state.reload();
    } catch (error) {
      setReminderNote({ tone: 'warn', text: error.message });
      toast.error(error.message);
    } finally {
      setSending(false);
      setConfirming(false);
    }
  };

  const rosterLink = user?.role === 'instructor' && context.list !== 'roster' && s ? `/instructor/roster?student=${s.id}` : null;
  const tiles = useMemo(() => (s ? summaryTiles(s) : []), [s]);
  const name = s?.name ?? 'Student';

  return (
    <>
      <Modal isOpen={Boolean(studentId)} onClose={onClose} placement="drawer" bare label={`Details for ${name}`} className="sd-drawer">
        <header className="sd-head">
          <StudentAvatar key={s?.id ?? 'none'} student={s} size={72} className="sd-head__avatar" />
          <div className="sd-head__text">
            <h2 className="sd-head__name">{s ? s.name : 'Loading'}</h2>
            {s && (
              <>
                <div className="sd-head__line">
                  <StatusChip status={s.status} label={s.statusLabel} />
                  <span>{s.section}</span>
                </div>
                <p className="sd-head__meta">{lastActiveLine(s.daysInactive)}{s.joinedAt ? ` | ${joinedLine(s.joinedAt)}` : ''}</p>
              </>
            )}
          </div>
          <IconButton icon="x" label="Close" onClick={onClose} className="sd-head__close" />
        </header>

        {state.error && !data ? (
          <div className="sd-body sd-error" role="alert">
            <Icon name="alert" size={24} />
            <p>{state.error.message || 'This student could not be loaded.'}</p>
            <Button variant="secondary" onClick={() => state.reload()}>Retry</Button>
          </div>
        ) : !data ? <Skeleton /> : (
          <div className="sd-body">
            <p className="sd-why"><Icon name="info" size={16} /> <span><strong>Why this status:</strong> {s.why}.</span></p>

            <ul className="sd-tiles">
              {tiles.map((t) => (
                <li key={t.key} className="sd-tile">
                  <span className="sd-tile__label">{t.label} <InfoTooltip text={t.info} label={`About ${t.label}`} align="end" /></span>
                  <span className="sd-tile__value">
                    {t.key === 'progress' && <ProgressRing value={t.ring} />}
                    <strong>{t.value}</strong>
                  </span>
                  {t.key === 'score' && <ScoreBar value={t.bar} />}
                  {t.sub && <span className="sd-tile__sub">{t.sub}</span>}
                </li>
              ))}
            </ul>

            <section aria-labelledby="sd-modules">
              <h3 id="sd-modules">Module progress</h3>
              {data.modules.length === 0 ? <p className="sd-empty">No published modules yet.</p> : (
                <ul className="sd-modules">{data.modules.map((m) => <ModuleCard key={m.moduleId} module={m} />)}</ul>
              )}
            </section>

            <section aria-labelledby="sd-practice">
              <h3 id="sd-practice">Needs practice</h3>
              {data.needsPractice.lessons.length === 0 ? <p className="sd-empty">No scores yet.</p> : (
                <ol className="sd-practice">
                  {data.needsPractice.lessons.map((l) => (
                    <li key={l.lessonId}>
                      <span>Module {l.moduleNumber}, Lesson {l.lessonNumber}: {l.title}</span>
                      <strong className={l.score < PASS_MARK ? 'is-low' : ''}>{l.score}%</strong>
                    </li>
                  ))}
                </ol>
              )}
              {data.needsPractice.lessons.length > 0 && !data.needsPractice.belowPassMark && <p className="sd-note">All scores are at or above the pass mark of {PASS_MARK}. These are the lowest.</p>}
            </section>

            <section aria-labelledby="sd-recent">
              <h3 id="sd-recent">Recent activity</h3>
              {data.recent.length === 0 ? <p className="sd-empty">No activity yet.</p> : (
                <ol className="sd-timeline">
                  {data.recent.map((r) => (
                    <li key={r.id} className={`sd-timeline__item sd-timeline__item--${r.type === 'lesson' ? 'read' : r.isPassed ? 'pass' : 'miss'}`}>
                      <span className="sd-timeline__icon"><Icon name={r.type === 'lesson' ? 'book' : r.isPassed ? 'check' : 'x'} size={14} /></span>
                      <span className="sd-timeline__text">
                        {r.text}
                        {r.type === 'attempt' && <strong> {r.score}% {r.isPassed ? 'passed' : 'not passed'}</strong>}
                      </span>
                      <time dateTime={r.at}>{activityDate(r.at)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section aria-labelledby="sd-report">
              <h3 id="sd-report">Download student report</h3>
              {can(user, 'students.exportGrades') ? <StudentReportButtons studentId={s.id} name={s.name} /> : <ExportLocked />}
            </section>

            {reminderNote && <p className={`sd-reminder-note sd-reminder-note--${reminderNote.tone}`} role="status">{reminderNote.text}</p>}
          </div>
        )}

        {data && (
          <footer className="sd-actions">
            <div className="sd-actions__main">
              {user?.role === 'admin' && <Button onClick={() => setConfirming(true)} disabled={!data.reminder.canSend} icon="bell">Send a reminder</Button>}
              {rosterLink && <Button variant="secondary" to={rosterLink} icon="users">View in roster</Button>}
            </div>
            {user?.role === 'admin' && !data.reminder.canSend && <p className="sd-actions__hint">A reminder was sent in the last 24 hours.</p>}
            <div className="sd-actions__nav">
              <IconButton icon="arrow-left" label="Previous student" disabled={!nav.previousId} onClick={() => onNavigate?.(nav.previousId)} />
              {nav.position && <span className="sd-actions__pos">{countOf(nav.position, nav.total)}</span>}
              <IconButton icon="arrow-right" label="Next student" disabled={!nav.nextId} onClick={() => onNavigate?.(nav.nextId)} />
            </div>
          </footer>
        )}
      </Modal>
      <ConfirmDialog
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={send}
        title={`Send a reminder to ${s?.firstName ?? 'this student'}?`}
        message={reminderConfirmText(s?.firstName ?? 'The student')}
        confirmLabel="Send reminder"
        variant="primary"
        isLoading={sending}
      />
    </>
  );
}
