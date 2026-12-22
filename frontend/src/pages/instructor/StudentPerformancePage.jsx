import { Suspense, lazy, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/common/Button.jsx';
import Icon from '../../components/common/Icon.jsx';
import { ErrorState } from '../../components/common/Display.jsx';
import { ChartsSkeleton, DashboardHeader, DashboardSkeleton, FilterBar, KpiTiles } from '../../components/instructor/dashboard/DashboardChrome.jsx';
import StudentTable from '../../components/instructor/dashboard/StudentTable.jsx';
import StudentDetailDrawer, { useStudentDrawer } from '../../components/instructor/studentDetail/StudentDetailDrawer.jsx';
import { PERFORMANCE_KEYS, performanceTiles, readFilters } from '../../components/instructor/performance/performanceText.js';
import { downloadPerformanceCsv, getStudentPerformancePage } from '../../services/studentPerformanceService.js';
import { detailContext } from '../../services/studentDetailService.js';
import { downloadInstructorReport } from '../../services/reportsService.js';
import { can } from '../../utils/contentPermission.js';
import ExportMenu, { ExportLocked } from '../../components/reports/ExportMenu.jsx';
import '../../components/instructor/dashboard/classDashboard.css';
import '../../components/instructor/performance/performance.css';

// Recharts is only in the chart chunk, loaded after the numbers.
const PerformanceCharts = lazy(() => import('../../components/instructor/performance/PerformanceCharts.jsx'));

const DEFAULTS = { range: 'all', sort: 'status', dir: 'asc', page: 1 };

/**
 * Student Performance: how each student and section does in assessments and missions.
 * One server request returns every number for the filters in the address bar, so a reload or
 * a shared link shows the same view. Instructors see their own sections; the administrator, all.
 */
export default function StudentPerformancePage() {
  useDocumentTitle('Student Performance');
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const filterKey = PERFORMANCE_KEYS.map((key) => filters[key]).join('|');
  const { data, error, isLoading, reload } = useAsync(() => getStudentPerformancePage(filters), [filterKey]);
  const drawer = useStudentDrawer();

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
  const applyTile = (changes) => { setFilters(changes); showTable(); };
  const applyLevel = (level) => { setFilters({ level }); if (level) showTable(); };
  const applyBucket = (bucket) => { setFilters({ bucket: filters.bucket === bucket ? '' : bucket }); showTable(); };
  const exportCsv = async () => {
    try {
      await downloadPerformanceCsv(filters);
    } catch (problem) {
      toast?.error?.(problem.message ?? 'The CSV could not be made. Please try again.');
    }
  };

  const isValid = !data || Boolean(data.kpis && data.options && data.table && data.heatmap);
  if ((error && !data) || !isValid) return <ErrorState error={error ?? new Error('Student Performance could not be loaded. Please try again.')} onRetry={reload} />;

  const hasStudents = data && data.kpis.students > 0;
  const filtered = Boolean(filters.section || filters.module || filters.range !== 'all');
  const sectionsLink = user?.role === 'admin' ? '/admin/sections' : '/instructor/sections';

  return (
    <div className="page cd-page sp-page">
      <DashboardHeader
        title="Student Performance"
        subtitle="How each student and section is performing in assessments and missions"
        refreshedAt={data?.refreshedAt}
        isRefreshing={isLoading && Boolean(data)}
        onRefresh={reload}
        onExport={exportCsv}
        canExport={Boolean(data?.table.total)}
      >
        {can(user, 'students.exportGrades')
          ? <ExportMenu count={data?.table.total ?? 0} disabled={!data?.table.total} onDownload={(format) => downloadInstructorReport({ type: 'gradebook', format, filters })} />
          : <ExportLocked />}
      </DashboardHeader>

      {!data ? <DashboardSkeleton /> : data.options.sections.length === 0 ? (
        <section className="card card--padded cd-empty-page">
          <Icon name="layers" size={28} />
          <h2>No sections yet</h2>
          <p>When you look after a section, your students and their scores show here.</p>
          <Button to={sectionsLink} className="btn-touch" icon="layers">Open sections</Button>
        </section>
      ) : (
        <>
          <FilterBar
            options={data.options}
            filters={filters}
            onChange={(changes) => setFilters(changes)}
            onReset={() => setFilters({ section: '', module: '', range: '', status: '', bucket: '', q: '', level: '' })}
            sheetDescription="Choose what Student Performance shows."
          />
          <div className={`cd-body ${isLoading ? 'is-loading' : ''}`} aria-busy={isLoading || undefined}>
            {!hasStudents ? (
              <section className="card card--padded cd-empty-page">
                <Icon name="users" size={28} />
                <h2>{filtered ? 'No students for these filters' : 'No students yet'}</h2>
                <p>{filtered ? 'Try another section, module or date range.' : 'Approved students in your sections will show here.'}</p>
                {filtered && <Button variant="secondary" className="btn-touch" onClick={() => setFilters({ section: '', module: '', range: '', level: '' })}>Clear filters</Button>}
              </section>
            ) : (
              <>
                <KpiTiles kpis={data.kpis} tiles={performanceTiles(data.kpis)} filters={filters} onApply={applyTile} label="Performance summary" />
                <Suspense fallback={<ChartsSkeleton />}>
                  <PerformanceCharts data={data} filters={filters} onLevel={applyLevel} onBucket={applyBucket} onOpen={drawer.open} />
                </Suspense>
                <StudentTable
                  variant="performance"
                  table={data.table}
                  filters={filters}
                  statusCounts={data.statusCounts}
                  onChange={setFilters}
                  onOpen={drawer.open}
                  onExport={exportCsv}
                  isBusy={isLoading}
                  note={data.level ? { text: `Showing students who have not passed ${data.level.label}.`, clearLabel: 'Show all students', onClear: () => setFilters({ level: '' }) } : null}
                />
              </>
            )}
          </div>
        </>
      )}

      <StudentDetailDrawer studentId={drawer.studentId} context={detailContext('performance', filters)} onClose={drawer.close} onNavigate={drawer.open} />
    </div>
  );
}
