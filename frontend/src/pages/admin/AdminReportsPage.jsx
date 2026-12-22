import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../components/common/Button.jsx';
import Tabs from '../../components/common/Tabs.jsx';
import { ErrorState } from '../../components/common/Display.jsx';
import { ChartsSkeleton, DashboardHeader, DashboardSkeleton, FilterBar, KpiTiles } from '../../components/instructor/dashboard/DashboardChrome.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getAdminReports } from '../../services/reportsService.js';
import { timeAgo } from '../../utils/timeAgo.js';
import GradesTable from './reports/GradesTable.jsx';
import SectionTable from './reports/SectionTable.jsx';
import ExportCenter from './reports/ExportCenter.jsx';
import { RANGES, TABS, reportTiles } from './reports/reportsText.js';
import '../../components/instructor/dashboard/classDashboard.css';
import './reports/reports.css';

// Recharts is only in the chart chunk, loaded after the numbers.
const ReportsCharts = lazy(() => import('./reports/ReportsCharts.jsx'));

const FILTER_KEYS = ['batch', 'section', 'module', 'range'];
const DEFAULTS = { batch: '', section: '', module: '', range: 'all', tab: 'overview' };

function readParams(params) {
  const out = Object.fromEntries(Object.entries(DEFAULTS).map(([key, value]) => [key, params.get(key) ?? value]));
  if (!TABS.some((t) => t.value === out.tab)) out.tab = 'overview';
  if (!RANGES.some((r) => r.value === out.range)) out.range = 'all';
  return out;
}

/** "Updated just now", kept fresh every half minute. */
function useUpdatedText(at) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { setNow(Date.now()); }, [at]);
  return at ? `Updated ${timeAgo(at, now)}` : '';
}

/**
 * Reports: progress and grades across all sections, for the administrator. One request returns
 * every number for the filters in the address bar; every card and export follows the filters.
 */
export default function AdminReportsPage() {
  useDocumentTitle('Reports');
  const [params, setParams] = useSearchParams();
  const state = readParams(params);
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, state[key]]));
  const filterKey = FILTER_KEYS.map((key) => state[key]).join('|');
  const { data, error, isLoading, reload } = useAsync(() => getAdminReports(filters), [filterKey]);
  const [view, setView] = useState({ q: '', remarks: '', bucket: '', sort: 'section', dir: 'asc' });
  const updated = useUpdatedText(data?.refreshedAt);

  const setState = useCallback((changes) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value === '' || value === null || value === undefined || String(value) === String(DEFAULTS[key] ?? '')) next.delete(key);
        else next.set(key, String(value));
      }
      // A section from another batch no longer fits.
      if ('batch' in changes && !('section' in changes)) next.delete('section');
      return next;
    }, { replace: true });
  }, [setParams]);

  const applyTile = (apply) => {
    const { tab, ...rest } = apply;
    setView((v) => ({ ...v, remarks: '', bucket: '', ...rest, dir: rest.sort ? 'asc' : v.dir }));
    setState({ tab });
  };
  const applyBucket = (bucket) => { setView((v) => ({ ...v, bucket, remarks: '' })); setState({ tab: 'grades' }); };

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const fields = data && [
    { key: 'batch', label: 'Batch', icon: 'clock', items: [{ value: '', label: 'All batches' }, ...data.options.batches.map((b) => ({ value: b.id, label: b.isCurrent ? `${b.name} (current)` : b.name }))] },
    { key: 'section', label: 'Section', icon: 'layers', items: [{ value: '', label: 'All sections' }, ...data.options.sections.map((s) => ({ value: s.id, label: s.batch && !state.batch ? `${s.name} | ${s.batch}` : s.name }))] },
    { key: 'module', label: 'Module', icon: 'book', items: [{ value: '', label: 'All modules' }, ...data.options.modules.map((m) => ({ value: m.id, label: `${m.name}: ${m.title}` }))] },
    { key: 'range', label: 'Time', icon: 'clock', items: RANGES },
  ];
  const activeCount = [state.batch, state.section, state.module, state.range !== 'all' ? state.range : ''].filter(Boolean).length;
  const sectionName = data?.options.sections.find((s) => s.id === state.section)?.name;
  const batchName = data?.options.batches.find((b) => b.id === state.batch)?.name;
  const scopeText = [sectionName ?? 'all sections', batchName].filter(Boolean).join(', ');

  return (
    <div className="page cd-page rp-page">
      <DashboardHeader
        title="Reports"
        subtitle="Progress and grades across all sections."
        refreshedAt={data?.refreshedAt}
        updatedText={updated}
        isRefreshing={isLoading && Boolean(data)}
        onRefresh={reload}
      >
        <Button to="/admin/performance" variant="secondary" size="sm" className="btn-touch" icon="trend-up">Open Student Performance</Button>
      </DashboardHeader>

      {!data ? <DashboardSkeleton /> : (
        <>
          <FilterBar
            options={data.options}
            filters={state}
            fields={fields}
            activeCount={activeCount}
            onChange={(changes) => setState(changes)}
            onReset={() => setState({ batch: '', section: '', module: '', range: '' })}
            sheetDescription="Choose what Reports shows. Every card and export follows these filters."
          />
          <div className={`cd-body ${isLoading ? 'is-loading' : ''}`} aria-busy={isLoading || undefined}>
            <KpiTiles kpis={data.kpis} tiles={reportTiles(data.kpis)} filters={{}} onApply={applyTile} label="Reports summary" />
            <div className="rp-tabs">
              <Tabs tabs={TABS} value={state.tab} onChange={(tab) => setState({ tab })} label="Report views" />
            </div>
            <div role="tabpanel" aria-label={TABS.find((t) => t.value === state.tab)?.label} className="rp-panelwrap">
              {state.tab === 'overview' && (
                <Suspense fallback={<ChartsSkeleton />}>
                  <ReportsCharts data={data} onBucket={applyBucket} />
                </Suspense>
              )}
              {state.tab === 'grades' && (
                <GradesTable
                  gradebook={data.gradebook}
                  view={view}
                  onView={(changes) => setView((v) => ({ ...v, ...changes }))}
                  onExport={<Button variant="secondary" size="sm" className="btn-touch" icon="save" onClick={() => setState({ tab: 'exports' })}>Export</Button>}
                />
              )}
              {state.tab === 'sections' && <SectionTable sections={data.sections} gradeRows={data.gradebook.rows} />}
              {state.tab === 'exports' && <ExportCenter filters={filters} count={data.kpis.students} scopeText={scopeText} />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
