import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button.jsx';
import Icon from '../../components/common/Icon.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getDashboard } from '../../services/adminService.js';
import { timeAgo } from '../../utils/timeAgo.js';
import {
  InstructorList, KpiRow, NeedsAttention, OverviewCard, OverviewSkeleton, QuickActions, SectionDonut, Timeline, WelcomeBanner,
} from './overview/OverviewCards.jsx';
import './overview/adminOverview.css';

/**
 * The administrator's Overview (docs/admin-overview.md): welcome banner, key numbers, progress,
 * quick actions, sections, who needs attention, instructors and recent activity. All numbers
 * come from GET /admin/dashboard (real data only).
 */
export default function AdminOverviewPage() {
  useDocumentTitle('Overview');
  const { user } = useAuth();
  const [batch, setBatch] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (which) => {
    setBusy(true);
    setError(null);
    try {
      setData(await getDashboard(which));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => { load(batch); }, [batch, load]);
  // Keep "Updated 2 minutes ago" true while the page stays open.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const refresh = (
    <>
      <Button className="touch-44 ao-refresh" variant="secondary" size="sm" icon="refresh" onClick={() => load(batch)} isLoading={busy && Boolean(data)}>Refresh</Button>
      {data && <span className="ao-updated" role="status">Updated {timeAgo(data.updatedAt, now)}</span>}
    </>
  );

  return (
    <div className="page admin-page ao">
      {!data && !error && <OverviewSkeleton />}
      {error && !data && (
        <div className="ao-error card card--padded" role="alert">
          <Icon name="alert" size={22} />
          <p>We could not load the overview. Check your connection and try again.</p>
          <Button className="touch-44" icon="refresh" onClick={() => load(batch)} isLoading={busy}>Retry</Button>
        </div>
      )}
      {data && (
        <>
          <WelcomeBanner firstName={user?.firstName} batch={batch} onBatch={setBatch} batches={data.batches} current={data.currentBatch}>{refresh}</WelcomeBanner>
          {error && (
            <div className="ao-error ao-error--inline" role="alert">
              <p>The numbers could not be refreshed. Showing the last ones.</p>
              <Button className="touch-44" size="sm" onClick={() => load(batch)}>Retry</Button>
            </div>
          )}
          {data.batches.length === 0 && (
            <p className="ao-note">No batches yet. Create your first batch in Quick actions.</p>
          )}
          <KpiRow kpis={data.kpis} />
          <div className="ao-cols">
            <OverviewCard overview={data.overview} modules={data.modules} />
            <QuickActions />
          </div>
          <div className="ao-cols ao-cols--even">
            <SectionDonut data={data.bySection} />
            <NeedsAttention data={data.attention} rule={data.rule} />
          </div>
          <div className="ao-cols ao-cols--even">
            <InstructorList list={data.instructors} />
            <Timeline rows={data.recent} now={now} />
          </div>
        </>
      )}
    </div>
  );
}
