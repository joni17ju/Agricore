import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '../../../components/instructor/dashboard/DashboardChrome.jsx';
import { ChartTip, Empty, ScoreChart, TICK, useTapTip, useTokens } from '../../../components/instructor/dashboard/DashboardCharts.jsx';
import { PASS_MARK, plural } from '../../../utils/studentStatus.js';
import { moduleSummary, sectionBarsSummary, students, weekLabel, weeklySummary } from './reportsText.js';

/** Horizontal bars with the value always written beside them (nothing to hover for). */
function Bars({ rows, label }) {
  return (
    <ul className="cd-hbars rp-bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key}>
          <div className="rp-bars__line">
            <span className="cd-hbars__label">{r.name}</span>
            <strong className="rp-bars__pct">{r.percent}%</strong>
          </div>
          <div className="cd-hbars__track" aria-hidden="true">
            <span className={`cd-hbars__fill ${r.percent < PASS_MARK ? 'is-low' : ''}`} style={{ width: `${Math.min(100, r.percent)}%` }} />
          </div>
          {r.meta && <div className="cd-hbars__meta">{r.meta}</div>}
        </li>
      ))}
    </ul>
  );
}

function SectionProgress({ sections }) {
  const rows = sections.filter((s) => s.students > 0);
  return (
    <ChartCard id="rp-sections" title="Progress per section" subtitle="Lessons finished, on average, in each section." info="For each student, the share of published lessons finished, then the average in the section. Sections without students are left out." summary={sectionBarsSummary(rows)}>
      {rows.length === 0 ? <Empty icon="layers">No sections with students yet.</Empty> : (
        <Bars label="Progress per section" rows={rows.map((s) => ({ key: s.id, name: s.section, percent: s.completion ?? 0, meta: students(s.students) }))} />
      )}
    </ChartCard>
  );
}

function ModuleCompletion({ modules }) {
  return (
    <ChartCard id="rp-modules" title="Module completion" subtitle="Lessons finished in each published module." info="Lessons finished by all students in the module, out of every lesson they could finish. Only published modules are shown." summary={moduleSummary(modules)}>
      {modules.length === 0 ? <Empty icon="book">No published modules yet.</Empty> : (
        <Bars label="Module completion" rows={modules.map((m) => ({ key: m.id, name: <><strong>Module {m.moduleNumber}</strong> {m.title}</>, percent: m.percent }))} />
      )}
    </ChartCard>
  );
}

function WeeklyActivity({ weeks, t }) {
  const data = weeks.map((w) => ({ ...w, name: weekLabel(w.week) }));
  const total = data.reduce((sum, w) => sum + w.tries, 0);
  const tap = useTapTip();
  const text = (d) => `Week of ${d.name}: ${d.tries} ${plural(d.tries, 'try', 'tries')}${d.average === null ? '' : `, average ${d.average}`}`;
  return (
    <ChartCard id="rp-weekly" title="Weekly activity" subtitle="Mission tries each week, for the last 8 weeks." info="Every mission level try by the students in the filters, counted by the week it was played (weeks start on Monday)." summary={weeklySummary(weeks)}>
      {total === 0 ? <Empty icon="clock">No mission tries in the last 8 weeks.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Column chart of weekly activity. ${weeklySummary(weeks)}`}>
          {tap.node}
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 22, right: 8, bottom: 4, left: -16 }}>
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="name" tick={TICK} interval="preserveStartEnd" minTickGap={8} tickLine={false} stroke={t['--gray-700']} />
              <YAxis allowDecimals={false} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip cursor={{ fill: 'rgba(15,122,58,0.08)' }} content={<ChartTip format={(i) => `${i.value} ${plural(i.value, 'try', 'tries')}`} />} />
              <Bar dataKey="tries" name="Tries" radius={[6, 6, 0, 0]} fill={t['--green-700']} onClick={(entry) => { const d = entry?.payload ?? entry; tap.onBar(entry, text(d), () => {}); }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** The Overview tab: four chart cards. */
export default function ReportsCharts({ data, onBucket }) {
  const t = useTokens();
  return (
    <div className="rp-charts">
      <SectionProgress sections={data.sections} />
      <ScoreChart buckets={data.scoreBuckets} passMark={data.kpis.passMark} selected={null} onBucket={onBucket} t={t} />
      <ModuleCompletion modules={data.moduleCompletion} />
      <WeeklyActivity weeks={data.weekly} t={t} />
    </div>
  );
}

