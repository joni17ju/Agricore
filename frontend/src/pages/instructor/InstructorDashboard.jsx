import { Suspense, lazy, useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import { downloadDashboardCsv, getClassDashboard } from '../../services/classDashboardService.js';
import { IconButton } from '../../components/common/Button.jsx';
import Button from '../../components/common/Button.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ErrorState } from '../../components/common/Display.jsx';
import {
  AttentionStrip,
  ChartsSkeleton,
  DashboardHeader,
  DashboardSkeleton,
  FilterBar,
  HowToRead,
  KpiTiles,
  QuickActions,
  helpSeen,
  markHelpSeen,
} from '../../components/instructor/dashboard/DashboardChrome.jsx';
import StudentTable from '../../components/instructor/dashboard/StudentTable.jsx';
import { LessonDrawer } from '../../components/instructor/dashboard/DashboardDrawers.jsx';
import StudentDetailDrawer, { useStudentDrawer } from '../../components/instructor/studentDetail/StudentDetailDrawer.jsx';
import { detailContext } from '../../services/studentDetailService.js';
import { FILTER_KEYS, readFilters } from '../../components/instructor/dashboard/dashboardText.js';
import '../../components/instructor/dashboard/classDashboard.css';

// Recharts is only in this chunk, loaded after the numbers.
const DashboardCharts = lazy(() => import('../../components/instructor/dashboard/DashboardCharts.jsx'));

const DEFAULTS = { range: 'all', sort: 'status', dir: 'asc', page: 1 };

/**
 * Class Dashboard (instructor overview). One server request returns every number for the
 * filters in the address bar (?section=&module=&range=&status=...), so a reload or a shared
 * link shows the same view, and a filter change updates everything without a full reload.
 */
export default function InstructorDashboard() {
  useDocumentTitle('Class Dashboard');
  const { user, welcomeNotice, clearWelcomeNotice } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const filterKey = FILTER_KEYS.map((key) => filters[key]).join('|');
  const { data, error, isLoading, reload } = useAsync(() => getClassDashboard(filters), [filterKey]);
  const drawer = useStudentDrawer();
  const [lessonId, setLessonId] = useState(null);
  const [helpOpen, setHelpOpen] = useState(() => !helpSeen(user._id));

  const setFilters = useCallback((changes, { keepPage = false } = {}) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value === '' || value === null || value === undefined || String(value) === String(DEFAULTS[key] ?? '')) next.delete(key);
        else next.set(key, String(value));
      }
      if (!keepPage) next.delete('page');
      return next;
    }, { replace: true });
  }, [setParams]);

  const showTable = () => document.getElementById('cd-students')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  const applyStatus = (status) => { setFilters({ status: filters.status === status ? '' : status, bucket: '' }); showTable(); };
  const applyBucket = (bucket) => { setFilters({ bucket: filters.bucket === bucket ? '' : bucket }); showTable(); };
  const applyTile = (changes) => { setFilters(changes); if (!changes.range) showTable(); };
  const closeHelp = () => { setHelpOpen(false); markHelpSeen(user._id); };
  const exportCsv = async () => {
    try {
      await downloadDashboardCsv(filters);
    } catch (problem) {
      toast?.error?.(problem.message ?? 'The CSV could not be made. Please try again.');
    }
  };

  // An answer without the dashboard's shape (an old server, a proxy page) shows the error state, never a blank page.
  const isValid = !data || Boolean(data.kpis && data.options && data.table && data.attention);
  if ((error && !data) || !isValid) return <ErrorState error={error ?? new Error('The dashboard could not be loaded. Please try again.')} onRetry={reload} />;

  const hasStudents = data && data.kpis.students > 0;
  const filtered = Boolean(filters.section || filters.module || filters.range !== 'all');

  return (
    <div className="page cd-page">
      <DashboardHeader
        refreshedAt={data?.refreshedAt}
        isRefreshing={isLoading && Boolean(data)}
        onRefresh={reload}
        onExport={exportCsv}
        onHelp={() => setHelpOpen(true)}
        canExport={Boolean(data?.table.total)}
      />

      {welcomeNotice && (
        <div className="welcome-notice" role="status">
          <Icon name="check" size={18} />
          <p>{welcomeNotice}</p>
          <IconButton icon="x" label="Close the welcome message" size="sm" onClick={clearWelcomeNotice} />
        </div>
      )}

      {!data ? <DashboardSkeleton /> : (
        <>
          <AttentionStrip attention={data.attention} onStatus={applyStatus} />
          <QuickActions pendingCount={data.attention.pendingRequests} />
          <HowToRead open={helpOpen} onClose={closeHelp} />
          {data.options.sections.length === 0 ? (
            <section className="card card--padded cd-empty-page">
              <Icon name="layers" size={28} />
              <h2>No sections yet</h2>
              <p>When you look after a section, your students and their numbers show here.</p>
              <Button to="/instructor/sections" className="btn-touch" icon="layers">Open My sections</Button>
            </section>
          ) : (
            <>
              <FilterBar
                options={data.options}
                filters={filters}
                onChange={(changes) => setFilters(changes)}
                onReset={() => setFilters({ section: '', module: '', range: '', status: '', bucket: '', q: '' })}
              />
              <div className={`cd-body ${isLoading ? 'is-loading' : ''}`} aria-busy={isLoading || undefined}>
                {!hasStudents ? (
                  <section className="card card--padded cd-empty-page">
                    <Icon name="users" size={28} />
                    <h2>{filtered ? 'No students for these filters' : 'No students yet'}</h2>
                    <p>{filtered ? 'Try another section, module or date range.' : 'Approved students in your sections will show here. New students wait in Account Requests until you approve them.'}</p>
                    {filtered
                      ? <Button variant="secondary" className="btn-touch" onClick={() => setFilters({ section: '', module: '', range: '' })}>Clear filters</Button>
                      : <Button to="/instructor/requests" className="btn-touch" icon="user-check">Open Account Requests</Button>}
                  </section>
                ) : (
                  <>
                    <KpiTiles kpis={data.kpis} filters={filters} onApply={applyTile} />
                    <Suspense fallback={<ChartsSkeleton />}>
                      <DashboardCharts data={data} filters={filters} onStatus={applyStatus} onBucket={applyBucket} onLesson={setLessonId} />
                    </Suspense>
                    <StudentTable
                      table={data.table}
                      filters={filters}
                      statusCounts={data.statusCounts}
                      onChange={setFilters}
                      onOpen={drawer.open}
                      onExport={exportCsv}
                      isBusy={isLoading}
                    />
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}

      <StudentDetailDrawer studentId={drawer.studentId} context={detailContext('dashboard', filters)} onClose={drawer.close} onNavigate={drawer.open} />
      <LessonDrawer lessonId={lessonId} filters={filters} onClose={() => setLessonId(null)} />
    </div>
  );
}
