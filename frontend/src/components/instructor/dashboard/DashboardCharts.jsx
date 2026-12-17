/**
 * The chart grid of the Class Dashboard. Loaded lazily (Recharts lives only in this chunk).
 * Colors come from the theme tokens: greens for normal data, amber only for the pass mark and
 * watch items, red only for Needs help. Every chart has an aria label, a text summary and
 * buttons that do what a click on a bar does, so a keyboard or a screen reader can use it.
 */
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { STATUS_LABELS } from '../../../utils/studentStatus.js';
import { ChartCard } from './DashboardChrome.jsx';
import {
  STATUS_ICONS,
  STATUS_KEYS,
  activitySummary,
  basedOn,
  bucketSummary,
  moduleSummary,
  radarSummary,
  shortDate,
  statusSummary,
  students,
} from './dashboardText.js';

const TOKEN_NAMES = ['--green-300', '--green-600', '--green-700', '--green-800', '--green-900', '--gray-200', '--gray-600', '--gray-700', '--amber-600', '--amber-700', '--red-600', '--text', '--text-muted', '--surface', '--green-100', '--green-200', '--avatar-green', '--avatar-blue', '--avatar-olive', '--avatar-rose'];
const FALLBACK = { '--green-300': '#86d9a5', '--green-600': '#15924a', '--green-700': '#0f7a3a', '--green-800': '#0e4d2c', '--green-900': '#0b3a22', '--gray-200': '#e2e8df', '--gray-600': '#5a6b60', '--gray-700': '#3b4b41', '--amber-600': '#c46f05', '--amber-700': '#945209', '--red-600': '#b42a26', '--text': '#16261c', '--text-muted': '#5a6b60', '--surface': '#ffffff', '--green-100': '#dcf5e4', '--green-200': '#b9ebcb', '--avatar-green': '#0f7a3a', '--avatar-blue': '#3566c4', '--avatar-olive': '#5f711d', '--avatar-rose': '#c2476b' };

export function useTokens() {
  return useMemo(() => {
    const style = typeof window === 'undefined' ? null : window.getComputedStyle(document.documentElement);
    return Object.fromEntries(TOKEN_NAMES.map((name) => [name, style?.getPropertyValue(name).trim() || FALLBACK[name]]));
  }, []);
}

export const TICK = { fontSize: 14 };

/** Touch screens: a tap shows the tooltip (the buttons under the chart do the filtering). */
const isTouch = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(hover: none), (pointer: coarse)').matches);

/** On touch screens a tap on a bar shows this small tooltip above the bar. */
export function useTapTip() {
  const [tip, setTip] = useState(null);
  const onBar = (entry, text, filter) => {
    if (!isTouch()) { filter(); return; }
    const x = (entry?.x ?? 0) + (entry?.width ?? 0) / 2;
    setTip((current) => (current?.text === text ? null : { x, y: entry?.y ?? 0, text }));
  };
  const node = tip && (
    <div className="cd-tip cd-tip--tap" role="status" style={{ left: tip.x, top: Math.max(0, tip.y - 8) }}>{tip.text}</div>
  );
  return { onBar, node };
}

/** An x axis label on two lines ("Needs" / "help", "0 to" / "59"), so labels never run into each other on phones. */
export function WrapTick({ x, y, payload, fill }) {
  const words = String(payload?.value ?? '').split(' ');
  const cut = Math.max(1, words.length - 1);
  const lines = words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : words;
  return (
    <text x={x} y={y + 14} textAnchor="middle" fontSize={14} fill={fill}>
      {lines.map((line, i) => <tspan key={i} x={x} dy={i ? 16 : 0}>{line}</tspan>)}
    </text>
  );
}

export function ChartTip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="cd-tip" role="status">
      {label !== undefined && <strong>{label}</strong>}
      {payload.map((item) => <span key={item.dataKey ?? item.name}>{format ? format(item) : `${item.name}: ${item.value}`}</span>)}
    </div>
  );
}

export function Empty({ icon = 'leaf', children }) {
  return <p className="cd-empty"><Icon name={icon} size={20} /> {children}</p>;
}

/** 1. Students by status */
function StatusChart({ counts, selected, onStatus, t }) {
  const color = { 'needs-help': t['--red-600'], 'not-started': t['--gray-600'], 'on-track': t['--green-600'], finished: t['--green-800'] };
  const data = STATUS_KEYS.map((key) => ({ key, name: STATUS_LABELS[key], count: counts[key] ?? 0 }));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const tap = useTapTip();
  return (
    <ChartCard
      id="cd-status"
      title="Students by status"
      subtitle="How many students are in each group. Click a bar to list them."
      info="Finished: every lesson done. On track: doing fine. Needs help: average score below 70, or no activity for 7 days. Not started: no tries yet."
      summary={statusSummary(counts)}
    >
      {total === 0 ? <Empty>No students to show yet.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Column chart of students by status. ${statusSummary(counts)}`}>
          {tap.node}
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 16, right: 8, bottom: 4, left: -16 }}>
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="name" tick={<WrapTick fill={t['--text']} />} height={44} interval={0} tickLine={false} stroke={t['--gray-700']} />
              <YAxis allowDecimals={false} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip cursor={{ fill: 'rgba(15,122,58,0.08)' }} content={<ChartTip format={(i) => students(i.value)} />} />
              <Bar dataKey="count" name="Students" radius={[6, 6, 0, 0]} cursor="pointer" onClick={(entry) => { const d = entry?.payload ?? entry; tap.onBar(entry, `${d.name}: ${students(d.count)}`, () => onStatus(d.key)); }} label={{ position: 'top', fontSize: 14, fill: t['--text'] }}>
                {data.map((d) => <Cell key={d.key} fill={color[d.key]} fillOpacity={selected && selected !== d.key ? 0.35 : 1} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="cd-chart__keys" role="group" aria-label="Show students by status">
        {data.map((d) => (
          <button key={d.key} type="button" className={`cd-key cd-key--${d.key}`} aria-pressed={selected === d.key} onClick={() => onStatus(d.key)}>
            <Icon name={STATUS_ICONS[d.key]} size={14} /> {d.name} <strong>{d.count}</strong>
          </button>
        ))}
      </div>
    </ChartCard>
  );
}

/** 2. Score distribution */
export function ScoreChart({ buckets, passMark, selected, onBucket, t }) {
  const data = buckets.map((b) => ({ ...b, name: b.label }));
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const tap = useTapTip();
  return (
    <ChartCard
      id="cd-scores"
      title="Score distribution"
      subtitle="Students grouped by their average score. The line is the pass mark."
      info={`Each student's average of their best score on each level. The amber line marks the pass mark (${passMark}). Click a bar to list those students.`}
      summary={bucketSummary(buckets, passMark)}
    >
      {total === 0 ? <Empty icon="target">No scores yet for these filters.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Histogram of average scores. ${bucketSummary(buckets, passMark)}`}>
          {tap.node}
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 22, right: 8, bottom: 4, left: -16 }} barCategoryGap={4}>
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="name" tick={<WrapTick fill={t['--text']} />} height={44} interval={0} tickLine={false} stroke={t['--gray-700']} />
              <YAxis allowDecimals={false} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip cursor={{ fill: 'rgba(15,122,58,0.08)' }} content={<ChartTip format={(i) => students(i.value)} />} />
              <Bar dataKey="count" name="Students" cursor="pointer" onClick={(entry) => { const d = entry?.payload ?? entry; tap.onBar(entry, `Average ${d.label}: ${students(d.count)}`, () => onBucket(d.key)); }} label={{ position: 'top', fontSize: 14, fill: t['--text'] }}>
                {data.map((d) => <Cell key={d.key} fill={d.max < passMark ? t['--green-600'] : t['--green-800']} fillOpacity={selected && selected !== d.key ? 0.35 : 1} />)}
              </Bar>
              <ReferenceLine x="70 to 79" position="start" stroke={t['--amber-600']} strokeWidth={3} strokeDasharray="6 4" label={{ value: `Pass mark ${passMark}`, position: 'top', fontSize: 14, fill: t['--amber-700'] }} ifOverflow="extendDomain" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="cd-chart__keys" role="group" aria-label="Show students by score">
        {data.map((d) => (
          <button key={d.key} type="button" className="cd-key" aria-pressed={selected === d.key} onClick={() => onBucket(d.key)}>
            {d.label} <strong>{d.count}</strong>
          </button>
        ))}
      </div>
    </ChartCard>
  );
}

/** 3. Module completion (plain bars, labels always visible) */
function ModuleBars({ modules }) {
  return (
    <ChartCard
      id="cd-modules"
      title="Module completion"
      subtitle="How many students cleared each published module."
      info="A module is cleared when every lesson is done and every mission level is passed. Only published modules are shown."
      summary={moduleSummary(modules)}
    >
      {modules.length === 0 ? <Empty icon="book">No published modules yet.</Empty> : (
        <ul className="cd-hbars" aria-label="Module completion">
          {modules.map((m) => (
            <li key={m.moduleId}>
              <div className="cd-hbars__label"><strong>Module {m.moduleNumber}</strong> {m.title}</div>
              <div className="cd-hbars__track" role="img" aria-label={`Module ${m.moduleNumber}: ${m.cleared} of ${students(m.students)} cleared`}>
                <span className="cd-hbars__fill" style={{ width: `${m.completionRate}%` }} />
              </div>
              <div className="cd-hbars__value">{m.cleared} of {students(m.students)}</div>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}

/** 4. Lessons to reteach */
function LessonsToReteach({ lessons, passMark, onLesson }) {
  const { reteach, watchList, classAverage } = lessons;
  const list = reteach.length ? reteach : watchList;
  const summary = reteach.length
    ? `${reteach.length} ${reteach.length === 1 ? 'lesson is' : 'lessons are'} below the pass mark or 10 points under the class average${classAverage !== null ? ` (${classAverage}%)` : ''}.`
    : list.length ? 'No blind spots: every lesson is above the pass mark.' : 'No lesson scores yet.';
  return (
    <ChartCard
      id="cd-reteach"
      title="Lessons to reteach"
      subtitle="Lessons with the lowest class scores. Tap one to see what students missed."
      info={`A lesson is listed when the class average is below ${passMark}, or 10 points under the average of all lessons. Fewer than 5 students gets a "Few students" tag.`}
      summary={summary}
    >
      {!list.length ? <Empty icon="book">No lesson scores yet. They appear after students try the mission levels.</Empty> : (
        <>
          {!reteach.length && <p className="cd-good"><Icon name="check-circle" size={18} /> No blind spots: every lesson is above the pass mark. Watch list:</p>}
          <ul className={`cd-hbars cd-hbars--lessons ${reteach.length ? '' : 'is-watch'}`}>
            {list.map((l) => (
              <li key={l.lessonId}>
                <button type="button" className="cd-lessonbtn" onClick={() => onLesson(l.lessonId)} aria-label={`Module ${l.moduleNumber}, Lesson ${l.lessonNumber}: ${l.title}. Average ${l.averageScore}%, ${basedOn(l.students)}. Open details.`}>
                  <span className="cd-hbars__label"><strong>M{l.moduleNumber} L{l.lessonNumber}</strong> {l.title}</span>
                  <span className="cd-hbars__track">
                    <span className={`cd-hbars__fill ${l.averageScore < passMark ? 'is-low' : ''}`} style={{ width: `${l.averageScore}%` }} />
                    <span className="cd-hbars__mark" style={{ left: `${passMark}%` }} aria-hidden="true" />
                  </span>
                  <span className="cd-hbars__meta">
                    <strong>{l.averageScore}%</strong> {basedOn(l.students)}
                    {l.firstTryPassRate !== null && <>, {l.firstTryPassRate}% passed on the first try</>}
                    {l.fewStudents && <span className="cd-tag">Few students</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </ChartCard>
  );
}

/** 5. Score and completion by module (radar, with a table view) */
function RadarCard({ modules, t }) {
  const [asTable, setAsTable] = useState(false);
  const data = modules.map((m) => ({ axis: `M${m.moduleNumber}`, title: m.title, score: m.averageScore ?? 0, completion: m.completionRate, hasScore: m.averageScore !== null }));
  const summary = radarSummary(modules);
  return (
    <ChartCard
      id="cd-radar"
      className="cd-card--wide"
      title="Score and completion by module"
      subtitle="Average score and share of students who cleared each module."
      info="Each corner is a published module. The solid shape is the average score; the dashed shape is completion. A small shape on one corner shows a module that needs attention."
      summary={summary}
      actions={(
        <Button variant="ghost" size="sm" className="btn-touch" icon={asTable ? 'chart' : 'list'} aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Chart view' : 'Table view'}
        </Button>
      )}
    >
      {modules.length === 0 ? <Empty icon="book">No published modules yet.</Empty> : asTable || modules.length < 3 ? (
        <div className="cd-tablewrap">
          <table className="cd-mini">
            <caption className="sr-only">Average score and completion by module</caption>
            <thead><tr><th scope="col">Module</th><th scope="col">Average score</th><th scope="col">Completion</th></tr></thead>
            <tbody>
              {modules.map((m) => (
                <tr key={m.moduleId}><th scope="row">Module {m.moduleNumber}: {m.title}</th><td>{m.averageScore === null ? 'No scores' : `${m.averageScore}%`}</td><td>{m.completionRate}%</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cd-chart" role="img" aria-label={`Radar chart. ${summary}`}>
          <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={data} outerRadius="72%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
              <PolarGrid stroke={t['--gray-200']} />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 14, fill: t['--text'] }} />
              <PolarRadiusAxis angle={54} domain={[0, 100]} tick={{ fontSize: 14, fill: t['--text-muted'] }} tickCount={3} />
              <Radar name="Average score" dataKey="score" stroke={t['--green-800']} strokeWidth={2} fill={t['--green-600']} fillOpacity={0.3} />
              <Radar name="Completion" dataKey="completion" stroke={t['--green-600']} strokeWidth={2} strokeDasharray="6 4" fill={t['--green-300']} fillOpacity={0.15} />
              <Legend wrapperStyle={{ fontSize: 14 }} formatter={(value) => <span style={{ color: t['--text'] }}>{value}</span>} />
              <Tooltip content={<ChartTip format={(i) => `${i.name}: ${i.value}%`} />} labelFormatter={(label) => label} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** 6. Activity in the last 30 days */
function ActivityChart({ activity, t }) {
  const total = activity.reduce((sum, d) => sum + d.active, 0);
  const data = activity.map((d) => ({ ...d, label: shortDate(d.date) }));
  return (
    <ChartCard
      id="cd-activity"
      title="Activity in the last 30 days"
      subtitle="Students who tried at least one mission level each day."
      info="A student counts as active on a day when they tried at least one mission level that day."
      summary={activitySummary(activity)}
    >
      {total === 0 ? <Empty icon="clock">No activity yet in the last 30 days.</Empty> : (
        <div className="cd-chart" role="img" aria-label={`Line chart of daily active students. ${activitySummary(activity)}`}>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={data} margin={{ top: 12, right: 12, bottom: 4, left: -16 }}>
              <CartesianGrid vertical={false} stroke={t['--gray-200']} />
              <XAxis dataKey="label" tick={TICK} interval="preserveStartEnd" minTickGap={28} tickLine={false} stroke={t['--gray-700']} />
              <YAxis allowDecimals={false} tick={TICK} width={44} stroke={t['--gray-700']} />
              <Tooltip content={<ChartTip format={(i) => `${students(i.value)} active`} />} />
              <Line type="monotone" dataKey="active" name="Active students" stroke={t['--green-700']} strokeWidth={3} dot={false} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export default function DashboardCharts({ data, filters, onStatus, onBucket, onLesson }) {
  const t = useTokens();
  return (
    <div className="cd-grid">
      <StatusChart counts={data.statusCounts} selected={filters.status} onStatus={onStatus} t={t} />
      <ScoreChart buckets={data.scoreBuckets} passMark={data.kpis.passMark} selected={filters.bucket} onBucket={onBucket} t={t} />
      <ModuleBars modules={data.modules} />
      <LessonsToReteach lessons={data.lessons} passMark={data.kpis.passMark} onLesson={onLesson} />
      <RadarCard modules={data.modules} t={t} />
      <ActivityChart activity={data.activity} t={t} />
    </div>
  );
}
