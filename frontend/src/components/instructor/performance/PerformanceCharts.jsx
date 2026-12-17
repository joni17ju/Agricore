/**
 * The chart cards of Student Performance. Loaded lazily, in the same chart chunk as the
 * dashboard (Recharts). Section colors are the theme's avatar hues in a fixed order (checked
 * for color blindness with the dataviz validator); amber is only the pass mark; one green ramp
 * for the heatmap. Every chart has an aria label, a text summary and buttons where it filters.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import StudentAvatar from '../../common/StudentAvatar.jsx';
import { ChartCard, StatusChip } from '../dashboard/DashboardChrome.jsx';
import { ChartTip, Empty, ScoreChart, TICK, WrapTick, useTokens } from '../dashboard/DashboardCharts.jsx';
import { shortDate } from '../dashboard/dashboardText.js';
import { byModuleSummary, heatCellText, heatmapSummary, trendSummary, tries, triesSummary } from './performanceText.js';

const SECTION_TOKENS = ['--avatar-green', '--avatar-blue', '--avatar-olive', '--avatar-rose'];
const BAR_END = [4, 4, 0, 0];

/** 1. Average score by module (one bar per section when every section is chosen). */
function ByModuleChart({ rows, sections, passMark, t }) {
  const compare = sections.length > 1 && sections.length <= SECTION_TOKENS.length;
  const data = rows.map((m) => ({ name: `Module ${m.moduleNumber}`, title: m.title, average: m.average, ...m.bySection }));
  const hasScores = rows.some((m) => m.average !== null);
  return (
    <ChartCard
      id="sp-modules"
      title="Average score by module"
      subtitle={compare ? 'Each section side by side. The line is the pass mark.' : 'The class average in each module. The line is the pass mark.'}
      info={`Each student's best score on each level of the module, averaged. The amber line is the pass mark (${passMark}).${sections.length > SECTION_TOKENS.length ? ' Choose one section to see it alone.' : ''}`}
      summary={byModuleSummary(rows)}
    >
      {!hasScores ? <Empty icon="target">No scores yet for these filters.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Bar chart of the average score by module. ${byModuleSummary(rows)}`}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data} margin={{ top: 22, right: 8, bottom: 4, left: -16 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="name" tick={<WrapTick fill={t['--text']} />} height={44} tickLine={false} interval={0} stroke={t['--gray-700']} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip cursor={{ fill: 'rgba(15,122,58,0.08)' }} content={<ChartTip format={(i) => `${i.name}: ${i.value === null || i.value === undefined ? 'no scores' : `${i.value}%`}`} />} />
              {compare
                ? sections.map((s, i) => <Bar key={s.id} dataKey={s.id} name={s.label} fill={t[SECTION_TOKENS[i]]} radius={BAR_END} stroke={t['--surface']} strokeWidth={1} />)
                : <Bar dataKey="average" name="Class average" fill={t['--green-700']} radius={BAR_END} label={{ position: 'top', fontSize: 14, fill: t['--text'], formatter: (v) => (v === null || v === undefined ? '' : `${v}%`) }} />}
              {compare && <Legend wrapperStyle={{ fontSize: 14 }} formatter={(value) => <span style={{ color: t['--text'] }}>{value}</span>} />}
              <ReferenceLine y={passMark} stroke={t['--amber-600']} strokeWidth={2} strokeDasharray="6 4" label={{ value: `Pass mark ${passMark}`, position: 'insideTopRight', fontSize: 14, fill: t['--amber-700'] }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** 2. Score trend: the weekly class average. */
function TrendChart({ weeks, passMark, t }) {
  const data = weeks.map((w) => ({ ...w, name: shortDate(w.week) }));
  const hasData = weeks.some((w) => w.average !== null);
  return (
    <ChartCard
      id="sp-trend"
      title="Score trend"
      subtitle="The class average of all tries, week by week."
      info="Each point is the average score of every mission try that week (Monday to Sunday), for the chosen filters. Weeks without tries are gaps."
      summary={trendSummary(weeks)}
    >
      {!hasData ? <Empty icon="trend-up">No tries in the last 8 weeks.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Line chart of the weekly class average. ${trendSummary(weeks)}`}>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data} margin={{ top: 22, right: 16, bottom: 4, left: -16 }}>
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="name" tick={TICK} tickLine={false} interval="preserveStartEnd" minTickGap={12} stroke={t['--gray-700']} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip content={<ChartTip format={(i) => (i.value === null ? 'No tries' : `Average ${i.value}%, ${tries(i.payload.tries)}`)} />} />
              <ReferenceLine y={passMark} stroke={t['--amber-600']} strokeWidth={2} strokeDasharray="6 4" label={{ value: `Pass mark ${passMark}`, position: 'insideBottomRight', fontSize: 14, fill: t['--amber-700'] }} />
              <Line type="monotone" dataKey="average" name="Class average" stroke={t['--green-700']} strokeWidth={2} dot={{ r: 4, fill: t['--green-700'], stroke: t['--surface'], strokeWidth: 2 }} activeDot={{ r: 6 }} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** One green ramp, light to dark; the text always passes contrast on its step. */
function heatStep(percent) {
  if (percent === null || percent === undefined) return 'none';
  if (percent >= 80) return '4';
  if (percent >= 60) return '3';
  if (percent >= 40) return '2';
  if (percent >= 20) return '1';
  return '0';
}

/** 3. Mission level pass rate: modules by levels; a cell lists who has not passed it. */
function Heatmap({ heatmap, selected, onLevel }) {
  const maxLevels = Math.max(0, ...heatmap.map((m) => m.levels.length));
  const summary = heatmapSummary(heatmap);
  return (
    <ChartCard
      id="sp-heatmap"
      title="Mission level pass rate"
      subtitle="The share of students who passed each level. Tap a cell to list who has not."
      info="Rows are modules and columns are mission levels, in play order. Each cell shows the percent of students who passed that level with 70 or more. Darker green means more students passed."
      summary={summary}
      className="sp-card--heatmap"
    >
      {maxLevels === 0 ? <Empty icon="layers">No mission levels yet.</Empty> : (
        <div className="sp-heat__scroll" tabIndex={0} aria-label="Mission level pass rate table, scrolls sideways on small screens">
          <table className="sp-heat">
            <caption className="sr-only">Mission level pass rate by module and level. {summary}</caption>
            <thead>
              <tr>
                <th scope="col">Module</th>
                {Array.from({ length: maxLevels }, (_, i) => <th key={i} scope="col">Level {i + 1}</th>)}
              </tr>
            </thead>
            <tbody>
              {heatmap.map((m) => (
                <tr key={m.moduleId}>
                  <th scope="row" title={m.title}>Module {m.moduleNumber}</th>
                  {Array.from({ length: maxLevels }, (_, i) => {
                    const cell = m.levels[i];
                    if (!cell) return <td key={i} className="sp-heat__blank" aria-hidden="true" />;
                    return (
                      <td key={cell.missionId}>
                        <button
                          type="button"
                          className={`sp-heat__cell sp-heat__cell--${heatStep(cell.percent)} ${selected === cell.missionId ? 'is-selected' : ''}`}
                          aria-pressed={selected === cell.missionId}
                          aria-label={`${heatCellText(cell, m.moduleNumber)}. Show students who have not passed it.`}
                          title={heatCellText(cell, m.moduleNumber)}
                          onClick={() => onLevel(selected === cell.missionId ? '' : cell.missionId)}
                        >
                          {cell.percent === null ? '-' : `${cell.percent}%`}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="sp-heat__legend" aria-hidden="true">
        <span>Fewer passed</span>
        {['0', '1', '2', '3', '4'].map((k) => <span key={k} className={`sp-heat__swatch sp-heat__cell--${k}`} />)}
        <span>More passed</span>
      </p>
    </ChartCard>
  );
}

/** 4. First try or retry: stacked bars per module. */
function TriesChart({ rows, t }) {
  const data = rows.map((m) => ({ ...m, name: `Module ${m.moduleNumber}` }));
  const total = rows.reduce((s, m) => s + m.firstTry + m.afterRetries + m.notYet, 0);
  const series = [
    { key: 'firstTry', name: 'Passed on the first try', color: t['--green-800'] },
    { key: 'afterRetries', name: 'Passed after retries', color: t['--green-300'] },
    { key: 'notYet', name: 'Not passed yet', color: t['--gray-600'] },
  ];
  return (
    <ChartCard
      id="sp-tries"
      title="First try or retry"
      subtitle="For each student and level they tried: passed at once, after retries, or not yet."
      info="Each student and level with at least one try counts once. Passed means a score of 70 or more."
      summary={triesSummary(rows)}
    >
      {total === 0 ? <Empty icon="refresh">No tries yet for these filters.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Stacked bar chart. ${triesSummary(rows)}`}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -16 }} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="name" tick={<WrapTick fill={t['--text']} />} height={44} tickLine={false} interval={0} stroke={t['--gray-700']} />
              <YAxis allowDecimals={false} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip cursor={{ fill: 'rgba(15,122,58,0.08)' }} content={<ChartTip />} />
              <Legend wrapperStyle={{ fontSize: 14 }} formatter={(value) => <span style={{ color: t['--text'] }}>{value}</span>} />
              {series.map((s, i) => (
                <Bar key={s.key} dataKey={s.key} name={s.name} stackId="tries" fill={s.color} stroke={t['--surface']} strokeWidth={2} radius={i === series.length - 1 ? BAR_END : 0} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

function PeopleList({ title, people, empty, onOpen, id }) {
  return (
    <div className="sp-people">
      <h3 id={id}>{title}</h3>
      {people.length === 0 ? <p className="sd-empty">{empty}</p> : (
        <ol className="sp-people__list" aria-labelledby={id}>
          {people.map((p) => (
            <li key={p.id}>
              <button type="button" className="sp-person" onClick={() => onOpen(p.id)}>
                <StudentAvatar student={p} size={36} />
                <span className="sp-person__text">
                  <strong>{p.name}</strong>
                  <small>{p.section}</small>
                </span>
                <span className="sp-person__score">{p.averageScore === null ? 'No score' : `${p.averageScore}%`}</span>
                {p.status === 'needs-help' && <StatusChip status={p.status} label={p.statusLabel} />}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** 6. Top performers and students to support. */
function PeopleCard({ top, support, onOpen }) {
  return (
    <ChartCard
      id="sp-people"
      title="Top performers and students to support"
      subtitle="Five each. Tap a student to open their details."
      info="Top performers have the highest average scores. Students to support need help (average below 70, or no activity for 7 days), the most urgent first."
    >
      <div className="sp-people__grid">
        <PeopleList id="sp-top" title="Top performers" people={top} empty="No scores yet." onOpen={onOpen} />
        <PeopleList id="sp-support" title="Students to support" people={support} empty="Nobody needs help right now." onOpen={onOpen} />
      </div>
    </ChartCard>
  );
}

export default function PerformanceCharts({ data, filters, onLevel, onBucket, onOpen }) {
  const t = useTokens();
  return (
    <div className="cd-grid sp-grid">
      <ByModuleChart rows={data.byModule} sections={data.chartSections} passMark={data.rule.passMark} t={t} />
      <TrendChart weeks={data.trend} passMark={data.rule.passMark} t={t} />
      <TriesChart rows={data.triesByModule} t={t} />
      <Heatmap heatmap={data.heatmap} selected={filters.level} onLevel={onLevel} />
      <ScoreChart buckets={data.scoreBuckets} passMark={data.rule.passMark} selected={filters.bucket} onBucket={onBucket} t={t} />
      <PeopleCard top={data.topPerformers} support={data.toSupport} onOpen={onOpen} />
    </div>
  );
}
