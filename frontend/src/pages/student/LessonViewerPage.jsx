import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBreadcrumb } from '../../context/BreadcrumbContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { completeLesson, getLessonForStudent, markLessonViewed } from '../../services/progressService.js';
import { answerFourAInteraction } from '../../services/lessonService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { prefetchLesson } from '../../services/serviceContext.js';
import Button from '../../components/common/Button.jsx';
import { ErrorState, LoadingState } from '../../components/common/Display.jsx';
import LessonDocument, { LessonFooter } from '../../components/common/lesson/LessonDocument.jsx';
import LessonMissionPanel, { useMissionPanelState } from '../../components/student/LessonMissionPanel.jsx';

/**
 * A lesson as the student reads it: the shared lesson layout (see
 * components/common/lesson/) with the mission panel beside it and topic
 * navigation below. At a module's ends the footer links reach into the
 * neighbouring module, or back to the dashboard after the last topic (see
 * lessonFooterLinks).
 */
export default function LessonViewerPage() {
  const { lessonId } = useParams();
  const { user } = useAuth();
  const { data, error, isLoading, reload } = useAsync(() => getLessonForStudent(user._id, lessonId), [user._id, lessonId]);
  const [panelClosed, togglePanel] = useMissionPanelState();
  const toast = useToast();
  const [finishing, setFinishing] = useState(false);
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
      toast.success?.(lessonsLeft <= 1 && moduleMission?.totalLevels ? `Topic finished. The ${moduleMission.title} is unlocked!` : 'Topic finished. The next topic is unlocked.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setFinishing(false);
    }
  };
  const checkFourA = (stage, response) => answerFourAInteraction(lessonId, stage, response);
  let action = null;
  if (!isFinished) {
    action = <Button icon="check-circle" onClick={finish} isLoading={finishing} disabled={finishing}>I finished this topic</Button>;
  } else if (moduleMission?.isUnlocked && moduleMission.totalLevels > 0) {
    action = <Button icon="target" to={`/student/modules/${module._id}/mission`}>Open the module mission</Button>;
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
        mediaAssets={lesson.mediaAssets}
        theme={lesson.theme}
        aside={<LessonMissionPanel module={module} mission={moduleMission} lessonsLeft={lessonsLeft} closed={panelClosed} onToggle={togglePanel} />}
        asideClosed={panelClosed}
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
