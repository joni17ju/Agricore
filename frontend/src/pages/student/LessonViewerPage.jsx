import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBreadcrumb } from '../../context/BreadcrumbContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { completeLesson, getLessonForStudent, markLessonViewed } from '../../services/progressService.js';
import { answerFourAInteraction, answerFourAQuestion, finishFourAThink, readFourAAbstraction, saveLessonPosition } from '../../services/lessonService.js';
import { LESSON_STATE } from '../../constants/rules.js';
import { useToast } from '../../context/ToastContext.jsx';
import { prefetchLesson } from '../../services/serviceContext.js';
import Button from '../../components/common/Button.jsx';
import Icon from '../../components/common/Icon.jsx';
import ReadingLock from '../../components/student/ReadingLock.jsx';
import { getModuleReading } from '../../services/moduleService.js';
import { ErrorState, LoadingState } from '../../components/common/Display.jsx';
import LessonDocument, { LessonFooter } from '../../components/common/lesson/LessonDocument.jsx';

/**
 * A lesson as the student reads it: the shared lesson layout (see
 * components/common/lesson/) with the mission panel beside it and topic
 * navigation below. At a module's ends the footer links reach into the
 * neighbouring module, or back to the dashboard after the last topic (see
 * lessonFooterLinks).
 */
/** The server keeps at most one reading position save per 15 seconds; the page waits as long. */
export const POSITION_SAVE_MS = 15000;

/**
 * Remembers the 4 A's step the student is on, for Continue reading on the
 * dashboard. The first second after opening is ignored (the page may still be
 * scrolling to a saved step), then the latest step is saved at most once
 * every 15 seconds, and once more when the student leaves.
 */
function usePositionSaver(lessonId) {
  const state = useRef({ openedAt: 0, lastSaved: 0, pending: null, sent: null, timer: 0 });
  useEffect(() => {
    const s = state.current;
    s.openedAt = Date.now();
    s.lastSaved = 0;
    s.pending = null;
    s.sent = null;
    const flush = () => {
      window.clearTimeout(s.timer);
      s.timer = 0;
      if (!s.pending || s.pending === s.sent) return;
      s.sent = s.pending;
      s.lastSaved = Date.now();
      saveLessonPosition(lessonId, s.pending).catch(() => {});
    };
    s.flush = flush;
    return () => flush();
  }, [lessonId]);
  return useCallback((stage) => {
    const s = state.current;
    if (Date.now() - s.openedAt < 1000) return;
    s.pending = stage;
    const wait = s.lastSaved + POSITION_SAVE_MS - Date.now();
    if (wait <= 0) s.flush?.();
    else if (!s.timer) s.timer = window.setTimeout(() => s.flush?.(), wait);
  }, []);
}

export default function LessonViewerPage() {
  const { lessonId } = useParams();
  const { user } = useAuth();
  const { data, error, isLoading, reload } = useAsync(() => getLessonForStudent(user._id, lessonId), [user._id, lessonId]);
  const toast = useToast();
  const savePosition = usePositionSaver(lessonId);
  const [finishing, setFinishing] = useState(false);
  // How much of the module is read: the mission stays locked until every lesson is.
  const moduleId = data?.module?._id;
  const [reading, setReading] = useState(null);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const loadReading = async (announce = false) => {
    if (!moduleId) return;
    try {
      const next = await getModuleReading(moduleId);
      setReading((before) => {
        if (announce && before && !before.unlocked && next.unlocked) setJustUnlocked(true);
        return next;
      });
    } catch { /* the server still checks when a level starts */ }
  };
  useEffect(() => { setJustUnlocked(false); loadReading(); }, [moduleId, lessonId]); // eslint-disable-line react-hooks/exhaustive-deps
  useDocumentTitle(data?.lesson.title ?? 'Lesson');
  useBreadcrumb(
    data ? [{ label: 'Modules', to: '/student/modules' }, { label: data.lesson.title }] : null,
  );

  useEffect(() => {
    markLessonViewed(user._id, lessonId).catch(() => {});
  }, [user._id, lessonId]);

  // While this lesson is being read, fetch the next one so "Next topic" opens at once.
  const nextLessonId = data?.nextLesson?._id;
  useEffect(() => {
    if (!nextLessonId) return undefined;
    const timer = window.setTimeout(() => prefetchLesson(nextLessonId), 1500);
    return () => window.clearTimeout(timer);
  }, [nextLessonId]);

  if (isLoading) return <LoadingState label="Loading lesson…" />;
  if (error) return <ErrorState error={error} onRetry={reload} backTo="/student/modules" />;

  const { lesson, module, footer, moduleMission, lessonsLeft, state } = data;
  const isFinished = state === 'completed';
  // Finishing a topic unlocks the next one; finishing the last one unlocks the module's mission.
  const finish = async () => {
    setFinishing(true);
    try {
      await completeLesson(user._id, lessonId);
      await reload();
      await loadReading(true);
      toast.success?.(lessonsLeft <= 1 && moduleMission?.totalLevels ? `Topic finished. The ${moduleMission.title} is unlocked!` : 'Topic finished. The next topic is unlocked.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setFinishing(false);
    }
  };
  const checkFourA = (stage, response) => answerFourAInteraction(lessonId, stage, response);
  const checkQuestion = (stage, questionId, response) => answerFourAQuestion(lessonId, stage, questionId, response);
  const thinkDone = () => finishFourAThink(lessonId);
  const readEnd = async () => {
    const result = await readFourAAbstraction(lessonId);
    loadReading(true);
    return result;
  };
  const gated = Boolean(reading && !reading.unlocked);
  // Application step: this topic's own level, and on the module's last topic the whole mission.
  const lessonLevel = (data.levels ?? [])[0] ?? null;
  const moduleLevel = lessonLevel ? moduleMission?.levels?.find((level) => String(level.mission._id) === String(lessonLevel.mission._id)) : null;
  const levelLocked = !moduleLevel || moduleLevel.state === LESSON_STATE.LOCKED;
  const lockedHint = 'Unlocks after you finish every topic in this module.';
  const playMission = lessonLevel ? {
    to: `/student/missions/${lessonLevel.mission._id}/play`,
    label: `Level ${moduleLevel?.position ?? lessonLevel.mission.levelNumber}: ${lessonLevel.mission.scenarioData?.title ?? module.title}`,
    locked: levelLocked || gated,
    reading: gated ? reading : null,
    status: lessonLevel.isPassed ? 'cleared' : lessonLevel.isAttempted ? 'in-progress' : 'not-played',
    hint: levelLocked ? lockedHint : 'Practice this topic in the mission level that matches it.',
  } : null;
  const finalMission = data.isLastInModule && moduleMission?.totalLevels > 0 ? {
    to: `/student/modules/${module._id}/mission`,
    locked: !moduleMission.isUnlocked || gated,
    reading: gated ? reading : null,
    hint: moduleMission.isUnlocked ? `Play all ${moduleMission.totalLevels} levels of ${moduleMission.title ?? 'this module'}.` : lockedHint,
  } : null;
  let action = null;
  if (!isFinished) {
    action = <Button icon="check-circle" onClick={finish} isLoading={finishing} disabled={finishing}>I finished this topic</Button>;
  } else if (moduleMission?.totalLevels > 0 && gated) {
    // The lock box shows once per page: the Application card already has it, so here only a small locked button.
    const lockInCard = lesson.contentFormat === 'four-a' && Boolean(playMission?.reading || finalMission?.reading);
    action = lockInCard
      ? <Button icon="lock" variant="secondary" disabled>Read the module to unlock</Button>
      : <ReadingLock reading={reading} compact />;
  } else if (moduleMission?.isUnlocked && moduleMission.totalLevels > 0) {
    action = (
      <>
        {justUnlocked && <p className="reading-unlocked" role="status"><Icon name="check-circle" size={18} /> You read the whole module. The mission is unlocked!</p>}
        <Button icon="target" to={`/student/modules/${module._id}/mission`}>Open the module mission</Button>
      </>
    );
  }

  return (
    <div className="page lesson-page">
      <LessonDocument
        kicker={`Module ${module.moduleNumber} · Topic ${lesson.lessonNumber}`}
        context={module.title}
        title={lesson.title}
        html={lesson.contentBody}
        fourAs={lesson.contentFormat === 'four-a' ? lesson.fourAs : null}
        onInteractionAnswer={checkFourA}
        fourAProgress={lesson.fourAProgress}
        onQuestionAnswer={checkQuestion}
        onReadEnd={readEnd}
        onThinkDone={thinkDone}
        playMission={playMission}
        finalMission={finalMission}
        mediaAssets={lesson.mediaAssets}
        theme={lesson.theme}
        onStageChange={user.role === 'student' ? savePosition : null}
        footer={(
          <LessonFooter
            previous={footer.previous}
            next={footer.next}
            action={action}
          />
        )}
      />
    </div>
  );
}
