import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getInstructorDashboard } from '../../services/analyticsService.js';
import { listPendingStudents } from '../../services/userService.js';
import { useClosedSections } from '../../hooks/useClosedSections.js';
import { IconButton } from '../../components/common/Button.jsx';
import Icon from '../../components/common/Icon.jsx';
import Card from '../../components/common/Card.jsx';
import { ErrorState, LoadingState } from '../../components/common/Display.jsx';
import { formatSectionLabel } from '../../utils/sectionLabel.js';
import {
  LessonsToReteach,
  SectionFilter,
  StudentsFirstList,
  SyllabusAnalytics,
} from '../../components/instructor/InstructorWidgets.jsx';
import { AttentionCard, HowToRead, QuickActions, SummaryTiles, attentionRows } from '../../components/instructor/DashboardPanels.jsx';
import { NEEDS_HELP_RULE_TEXT } from '../../constants/rules.js';

const FILTER_NAMES = ['all', 'needs-help', 'inactive', 'not-started', 'finished'];

export default function InstructorDashboard() {
  useDocumentTitle('Instructor Dashboard');
  const { user, welcomeNotice, clearWelcomeNotice } = useAuth();
  // The section and the list filter are kept in the address, so a reload or a shared link shows the same view.
  const [params, setParams] = useSearchParams();
  const sectionId = params.get('section') ?? '';
  const filter = FILTER_NAMES.includes(params.get('show')) ? params.get('show') : 'all';
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const { data, error, isLoading, reload } = useAsync(
    () => getInstructorDashboard(user._id, { sectionId: sectionId || undefined }),
    [user._id, sectionId],
  );
  /*
   * Separate from the dashboard analytics on purpose: the section filter above
   * must not hide requests. The server returns only this instructor's own
   * sections' requests (and unassigned ones).
   */
  const pending = useAsync(listPendingStudents, []);
  const mine = useClosedSections();

  const rows = useMemo(() => {
    if (!data) return [];
    const sections = mine.data ?? [];
    const scoped = sectionId ? sections.filter((s) => s._id === sectionId) : sections;
    return attentionRows({
      pendingCount: (pending.data ?? []).length,
      needsHelp: data.summary.needsHelpCount,
      inactive: data.summary.inactiveCount,
      temporarySections: scoped.filter((s) => s.isTemporary),
      passwordOffSections: scoped.filter((s) => s.requireSectionPassword === false),
    });
  }, [data, mine.data, pending.data, sectionId]);

  if (isLoading && !data) return <LoadingState label="Loading dashboard…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const sectionLabel = sectionId ? formatSectionLabel(data.sections.find((s) => s._id === sectionId)) : 'All assigned sections';
  const showFilter = (name) => {
    setParam('show', name);
    document.getElementById('students-first')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="page">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 className="page-header__title anim-fade-up">Dashboard Overview</h1>
        {data.sections.length > 1 && <SectionFilter sections={data.sections} value={sectionId} onChange={(value) => setParam('section', value)} />}
      </div>

      {welcomeNotice && (
        <div className="welcome-notice" role="status">
          <Icon name="check" size={18} />
          <p>{welcomeNotice}</p>
          <IconButton icon="x" label="Close the welcome message" size="sm" onClick={clearWelcomeNotice} />
        </div>
      )}

      <AttentionCard rows={rows} onFilter={showFilter} />

      <section className="instructor-banner anim-fade-up">
        <div>
          <h2>Welcome back, Prof. {user.lastName} <span aria-hidden="true">🌾</span></h2>
          <p>Principles of Crop Protection I · {sectionLabel}</p>
        </div>
        <SummaryTiles summary={data.summary} filter={filter} onFilter={(name) => setParam('show', name)} />
      </section>
      <details className="rule-info"><summary><Icon name="info" size={16} /> What does "Need help" mean?</summary><p>{NEEDS_HELP_RULE_TEXT}</p></details>

      <QuickActions pendingCount={(pending.data ?? []).length} />
      <HowToRead userId={user._id} />

      {data.sections.length === 0 ? (
        <Card><p className="text-muted">You have no assigned sections yet. Assign yourself to one from the Sections page.</p></Card>
      ) : (
        <div className="dashboard-grid dashboard-grid--overview">
          <Card title="Students who need help first" icon="users" className="span-4 anim-fade-up" style={{ '--i': 1 }} id="students-first">
            <StudentsFirstList rows={data.rows} filter={filter} onClearFilter={() => setParam('show', 'all')} />
          </Card>
          <Card title="Syllabus Descriptive Analytics" icon="chart" className="span-8 anim-fade-up" style={{ '--i': 2 }}>
            <p className="panel-note">Class-wide averages across the published modules, and how far each module has been cleared.</p>
            <div className="analytics-split">
              <SyllabusAnalytics summary={data.summary} moduleCompletionRates={data.moduleCompletionRates} />
              <div>
                <h3 className="analytics-split__title">Lessons to reteach</h3>
                <LessonsToReteach reteach={data.reteach} watchList={data.watchList} />
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
