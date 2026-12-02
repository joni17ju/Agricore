import { useId, useState } from 'react';
import { PASSING_SCORE } from '../../../constants/rules.js';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import FarmPreview from './FarmPreview.jsx';

const money = (c, v) => `${c}${Math.round(v).toLocaleString()}`;

/*
 * Plain wording for the intro only. Each line says what the game's own
 * objective or challenge measures (utils/ipmFarm.js decides them; nothing
 * here changes a rule). chip: the short label shown before the list opens.
 */
const GOALS = {
  scoutAll: { chip: 'Scout every plot', text: 'Scout every plot at least once.' },
  diagnoseAll: { chip: 'Name every pest', text: 'Name every pest you find, from its signs.' },
  scoutWeekly: { chip: 'Scout every week', text: 'Scout each plot about once a week.' },
  thresholdOnly: { chip: 'Spray only at the ET', text: 'Spray only when a count reaches the ET (action threshold).' },
  noResurgence: { chip: 'No broad sprays on rice', text: 'No broad-spectrum spray on rice (it kills helpful insects too).' },
  beneficials: { chip: 'Protect helpful insects', text: 'Keep helpful insects at 60% or more on average.' },
  prevention: { chip: 'Plan prevention', text: 'Choose at least 3 prevention practices before the season.' },
  nonChemical: { chip: 'Use non-chemical controls', text: 'Use cultural, mechanical and biological (natural enemy) controls.' },
  chemicalLast: { chip: 'Pesticide last', text: 'Spray only after a non-chemical control, or in an emergency.' },
  rotate: { chip: 'Rotate sprays', text: 'Switch spray types (modes of action) so no pest resists.' },
  records: { chip: 'Keep records', text: 'Keep a field record book.' },
  phi: { chip: 'Wait before harvest', text: 'Wait the safe days after spraying before harvest (PHI).' },
  ppe: { chip: 'Wear PPE', text: 'Wear full protective gear (PPE) for every spray.' },
  health: { chip: 'Healthy crops', text: 'Harvest with average crop health of 85% or more.' },
  profit: { chip: 'Make a profit', text: 'Earn at least 75% of the possible harvest value.' },
};
const CHALLENGES = {
  sharpEyes: () => 'Name every pest right: no wrong names, no hints.',
  scoutFirst: () => 'Scout every plot before your first control.',
  fullHarvest: () => 'Harvest with crop health above 90%.',
  safeOperator: () => 'Spray at least once, always with PPE and the label dose.',
  zeroSpray: () => 'No chemical spray, and crop health of 85% or more.',
  beeFriendly: () => 'Helpful insects and bees at 60%+ all season; health 85%+.',
  thresholdMaster: () => 'Act only when a count reaches the ET, never below.',
  thrifty: (c) => `Keep ${String(c.text).match(/(\d+)%/)?.[1] ?? 'some'}% of your budget; crop health 85% or more.`,
  rotationPro: () => 'Use 2+ spray types; never the same one twice in a row.',
  recordKeeper: () => 'Scout every plot every week.',
  speedRun: () => 'No actions in the last week, and health above 90%.',
  perfectIpm: () => 'Sharp Eyes, Scout First, Threshold Master, Bee Friendly and Full Harvest together. No broad-spectrum spray.',
};

/** How to play: 4 steps, 5 when the level has a Season Plan. */
function stepsFor(p) {
  return [
    ...(p.seasonPlan ? [{ icon: 'clipboard', title: 'Plan the season', text: 'Choose prevention before day one ends.' }] : []),
    { icon: 'search', title: 'Scout', text: 'Check a plot for pests.' },
    { icon: 'bug', title: 'Name', text: 'Identify each pest from its signs.' },
    { icon: 'target', title: 'Act at the ET', text: 'Control only when counts reach the threshold.' },
    { icon: 'basket', title: 'Harvest', text: 'End the season and submit.' },
  ];
}

function Expander({ label, count, children, id }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`ipm-intro__more ${open ? 'is-open' : ''}`}>
      <button type="button" className="ipm-intro__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} /> {open ? `Hide ${label}` : `See ${label}`}
        {count ? <span className="sr-only"> ({count})</span> : null}
      </button>
      <div id={id} hidden={!open}>{children}</div>
    </div>
  );
}

/**
 * The intro of an IPM Farm Manager level: a picture of the level's own farm,
 * the level name and its lesson, one goal sentence, How to play in 4 or 5
 * steps, the goals and the bonus challenges (folded), the pass rule, and the
 * buttons. Every number (weeks, plots, budget, pass mark) comes from the
 * level's data and the app's rules.
 */
export default function FarmIntro({ data, params: p, level, objectives, challenges, isResume, resumeWeek, onStart, onTutorial, backTo }) {
  const uid = useId().replace(/:/g, '');
  const name = String(data.title ?? '').replace(/^IPM Farm Manager:\s*/i, '');
  const goal = p.seasonPlan
    ? `Plan the season, then run the farm for ${p.weeks} weeks without wasting money.`
    : `Run the farm for ${p.weeks} weeks and protect your crops without wasting money or hurting helpful insects.`;
  const steps = stepsFor(p);
  const goals = objectives.map((o) => ({ id: o.id, chip: GOALS[o.id]?.chip ?? o.text, text: GOALS[o.id]?.text ?? o.text }));
  const stars = challenges.reduce((n, c) => n + c.stars, 0);
  const crops = [...new Set(p.plots.map((x) => x.crop))].length;

  return (
    <div className="ipm-game ipm-intro">
      <section className="ipm-intro__card" aria-labelledby={`${uid}-title`}>
        <div className="ipm-intro__banner">
          <div className="ipm-intro__pic">
            <FarmPreview params={p} label={`Picture of this level's farm: ${p.plots.length} plots of ${crops} crops, with a house, a pond, some pests and helpful insects.`} />
          </div>
          <header className="ipm-intro__head">
            <span className="ipm-intro__kicker">Level {level} · {data.lesson}</span>
            <h2 id={`${uid}-title`}>{name}</h2>
            <p className="ipm-intro__goal">{goal}</p>
            <ul className="ipm-intro__facts" aria-label="This level">
              <li><Icon name="clock" size={14} /> {p.weeks} weeks</li>
              <li><Icon name="sprout" size={14} /> {p.plots.length} plots</li>
              <li><Icon name="coins" size={14} /> {money(p.currency, p.budget)}</li>
            </ul>
          </header>
        </div>

        <h3 className="ipm-intro__h">How to play</h3>
        <ol className={`ipm-intro__steps is-${steps.length}`}>
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className="ipm-intro__step-icon" aria-hidden="true"><Icon name={s.icon} size={22} /></span>
              <strong><span className="ipm-intro__step-n">{i + 1}</span> {s.title}</strong>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>

        <div className="ipm-intro__row">
          <div className="ipm-intro__rowhead">
            <Icon name="target" size={18} />
            <strong>{goals.length} goals</strong>
            <ul className="ipm-intro__chips">
              {goals.slice(0, 3).map((g) => <li key={g.id}><Icon name="check" size={12} strokeWidth={3} /> {g.chip}</li>)}
            </ul>
          </div>
          <Expander label="all goals" count={goals.length} id={`${uid}-goals`}>
            <ul className="ipm-intro__list">
              {goals.map((g) => <li key={g.id}><Icon name="check" size={14} strokeWidth={3} /> {g.text}</li>)}
            </ul>
          </Expander>
        </div>

        {challenges.length > 0 && (
          <div className="ipm-intro__row">
            <div className="ipm-intro__rowhead">
              <Icon name="star" size={18} />
              <strong>Bonus: {challenges.length} challenges, up to {stars} stars</strong>
            </div>
            <Expander label="challenges" count={challenges.length} id={`${uid}-challenges`}>
              <ul className="ipm-intro__list">
                {challenges.map((c) => (
                  <li key={c.id}>
                    <Icon name={c.icon} size={14} />
                    <span><strong>{c.name}</strong> <span className="ipm-intro__stars" aria-label={`${c.stars} ${c.stars === 1 ? 'star' : 'stars'}`}>{'★'.repeat(c.stars)}</span> {CHALLENGES[c.id]?.(c) ?? c.text}</span>
                  </li>
                ))}
              </ul>
              <p className="ipm-intro__note">Stars are a bonus: they never change your score.</p>
            </Expander>
          </div>
        )}

        <p className="ipm-intro__pass"><Icon name="award" size={16} /> Score {PASSING_SCORE}% or more to pass and unlock the next level.</p>

        <details className="ipm-intro__keys">
          <summary>Keyboard controls</summary>
          <p>1–6 tools · arrows and Enter on the map · Space pause · N next day · G guide · H hint</p>
        </details>

        {/* Desktop: one sticky row. Phones: only the main button stays pinned; the others sit just above it. */}
        <div className="ipm-intro__foot">
          <div className="ipm-intro__actions">
            <Button size="lg" icon="play" onClick={onStart} className="ipm-intro__start">
              {isResume ? `Resume season (week ${resumeWeek})` : 'Start the season'}
            </Button>
          </div>
          <div className="ipm-intro__more-actions">
            {onTutorial && <Button variant="secondary" icon="help" onClick={onTutorial}>How to play (tutorial)</Button>}
            {backTo && <Button variant="ghost" icon="arrow-left" to={backTo}>Back to module</Button>}
          </div>
        </div>
      </section>
    </div>
  );
}
