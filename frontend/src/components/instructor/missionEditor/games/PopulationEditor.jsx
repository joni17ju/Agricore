import { useMemo } from 'react';
import { PASSING_SCORE } from '../../../../constants/rules.js';
import { POPULATION_LIMITS } from '../../../../utils/missionValidation.js';
import { referenceStrategies, scorePopulationSim } from '../../../../utils/populationSim.js';
import { TextArea, TextInput } from '../../../common/Form.jsx';
import Icon from '../../../common/Icon.jsx';
import { FieldIssues } from '../fields.jsx';

/**
 * The field simulation's settings as plain form fields: the season, the
 * thresholds, the money, the spray and scouting, natural enemies and random
 * events. Every number is a game value; the check at the top plays the three
 * reference strategies on sample fields with the real scorer, so the
 * instructor sees at once whether the lesson's rule still passes.
 */
const SAMPLE_SEEDS = Array.from({ length: 24 }, (_, i) => 101 + i * 7919);

function useReferenceCheck(data) {
  return useMemo(() => {
    try {
      const totals = { never: [], weekly: [], et: [] };
      for (const seed of SAMPLE_SEEDS) {
        const refs = referenceStrategies(data, seed);
        for (const key of Object.keys(totals)) totals[key].push(scorePopulationSim(data, { actions: refs[key].actions }, seed).score);
      }
      const summary = (list) => ({ min: Math.min(...list), max: Math.max(...list), avg: Math.round(list.reduce((a, b) => a + b, 0) / list.length) });
      return { never: summary(totals.never), weekly: summary(totals.weekly), et: summary(totals.et) };
    } catch {
      return null;
    }
  }, [data]);
}

function NumberField({ label, path, value, update, at, step = 'any', min, max, hint, percent = false }) {
  const shown = typeof value === 'number' ? (percent ? Math.round(value * 1000) / 10 : value) : '';
  const issues = at(path);
  return (
    <TextInput
      type="number"
      inputMode="decimal"
      label={label}
      value={shown}
      step={step}
      min={min}
      max={max}
      hint={hint}
      error={issues.errors[0] ?? issues.warnings[0]}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === '') return update(path, null);
        const n = Number(raw);
        update(path, percent ? Math.round(n * 10) / 1000 : n);
      }}
    />
  );
}

function Toggle({ label, checked, onChange, hint }) {
  return (
    <label className="me-pop-toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export default function PopulationEditor({ data, update, at }) {
  const sim = data.sim ?? {};
  const check = useReferenceCheck(data);
  const n = (path, label, extra = {}) => <NumberField key={path} label={label} path={`sim.${path}`} value={path.split('.').reduce((o, k) => o?.[k], sim)} update={update} at={at} {...extra} />;
  const lessonOk = check && check.et.min >= PASSING_SCORE;
  const badOk = check && check.never.max < PASSING_SCORE && check.weekly.max < PASSING_SCORE;
  const L = POPULATION_LIMITS;

  return (
    <div className="me-game">
      <section className="me-check" aria-live="polite" aria-label="Scoring check">
        {check ? (
          <>
            <div className="me-check__stats">
              <span className={`me-summary__item ${lessonOk ? '' : 'is-error'}`}><Icon name="target" size={16} /> Spray at the ET: <strong>{check.et.avg}%</strong> <span className="text-xs">(lowest {check.et.min})</span></span>
              <span className={`me-summary__item ${check.never.max < PASSING_SCORE ? '' : 'is-error'}`}><Icon name="eye-off" size={16} /> Never spray: <strong>{check.never.avg}%</strong> <span className="text-xs">(highest {check.never.max})</span></span>
              <span className={`me-summary__item ${check.weekly.max < PASSING_SCORE ? '' : 'is-error'}`}><Icon name="spray" size={16} /> Spray every week: <strong>{check.weekly.avg}%</strong> <span className="text-xs">(highest {check.weekly.max})</span></span>
            </div>
            {!lessonOk && <p className="me-alert is-error" role="alert"><Icon name="alert" size={16} /> Spraying at the ET does not always pass ({PASSING_SCORE}%) with these settings. Students who follow the lesson could fail.</p>}
            {lessonOk && !badOk && <p className="me-alert is-warning"><Icon name="info" size={16} /> Never spraying or spraying every week can pass with these settings: make damage above the EIL or the spray cost larger.</p>}
            <p className="me-note">Checked on {SAMPLE_SEEDS.length} sample fields with the same scorer the server uses. Every student gets a different field (seed).</p>
          </>
        ) : (
          <p className="me-note">The scoring check appears once the settings below are complete.</p>
        )}
      </section>

      <section className="me-card" aria-label="The field">
        <header className="me-card__head"><span className="me-card__badge">The field</span></header>
        <div className="me-pop-grid">
          <TextInput label="Crop" value={data.field?.crop ?? ''} onChange={(event) => update('field.crop', event.target.value)} error={at('field.crop').errors[0]} />
          <TextInput label="Pest" value={data.field?.pest ?? ''} onChange={(event) => update('field.pest', event.target.value)} error={at('field.pest').errors[0]} />
          <TextInput label="Pest, plural (in sentences)" value={data.field?.pestPlural ?? ''} onChange={(event) => update('field.pestPlural', event.target.value)} />
        </div>
        <div className="me-pop-grid">
          <TextInput label="Goal (start screen)" value={data.goal ?? ''} onChange={(event) => update('goal', event.target.value)} error={at('goal').errors[0]} />
          <TextInput label="Lesson hint" value={data.hint ?? ''} onChange={(event) => update('hint', event.target.value)} error={at('hint').errors[0]} />
        </div>
        <TextArea label="Explanation on the result screen (the lesson's words)" rows={3} value={data.explanation ?? ''} onChange={(event) => update('explanation', event.target.value)} error={at('explanation').errors[0]} />
      </section>

      <section className="me-card" aria-label="Season and pests">
        <header className="me-card__head"><span className="me-card__badge">Season and pests</span><span className="text-xs text-muted">Game values, not field data.</span></header>
        <FieldIssues {...at('sim')} />
        <div className="me-pop-grid">
          {n('days', 'Season length (days to harvest)', { step: 1, min: L.days.min, max: L.days.max })}
          <TextInput label="Density unit" value={sim.unit ?? ''} onChange={(event) => update('sim.unit', event.target.value)} error={at('sim.unit').errors[0]} hint="For example: larvae per m²" />
          {n('initialDensity', 'Starting density', { min: 0 })}
          {n('growthRate', 'Daily growth rate', { step: 0.01, min: L.growthRate.min, max: L.growthRate.max, hint: '0.12 = about 12% more pests a day while few' })}
          {n('growthVariation', 'Day-to-day variation', { step: 0.05, min: 0, max: 1 })}
          {n('carryingCapacity', 'Most pests the field can hold', { min: L.carryingCapacity.min, max: L.carryingCapacity.max })}
        </div>
      </section>

      <section className="me-card" aria-label="Thresholds">
        <header className="me-card__head"><span className="me-card__badge">ET and EIL</span><span className="text-xs text-muted">The ET must be below the EIL.</span></header>
        <div className="me-pop-grid">
          {n('et', 'Economic threshold (ET)', { min: 0, hint: 'The density at which control starts' })}
          {n('eil', 'Economic injury level (EIL)', { min: 0, hint: 'The lowest density that causes economic damage' })}
          {n('damage.lossBelowEil', 'Daily loss per pest below the EIL', { min: 0, hint: `${sim.crop?.yieldUnit ?? 'yield units'} per pest per day` })}
          {n('damage.lossAboveEil', 'Daily loss per pest above the EIL', { min: 0, hint: 'Larger: economic damage' })}
          {n('damage.maxLoss', 'Largest possible loss (%)', { percent: true, min: 0, max: 100 })}
        </div>
      </section>

      <section className="me-card" aria-label="Money">
        <header className="me-card__head"><span className="me-card__badge">Money</span></header>
        <div className="me-pop-grid">
          {n('budget', `Budget (${sim.crop?.currency ?? '₱'})`, { min: 0 })}
          {n('crop.potentialYield', `Potential yield (${sim.crop?.yieldUnit ?? 'units'})`, { min: 1 })}
          {n('crop.price', `Price per unit (${sim.crop?.currency ?? '₱'})`, { min: 0 })}
          {n('spray.cost', `Spray cost (${sim.crop?.currency ?? '₱'})`, { min: 0 })}
          {n('scout.cost', `Scouting cost (${sim.crop?.currency ?? '₱'})`, { min: 0 })}
        </div>
      </section>

      <section className="me-card" aria-label="Spray and scouting">
        <header className="me-card__head"><span className="me-card__badge">Spray and scouting</span></header>
        <div className="me-pop-grid">
          {n('spray.pestKill', 'Pests killed by a spray (%)', { percent: true, min: 5, max: 100 })}
          {n('spray.enemyKill', 'Natural enemies killed by a spray (%)', { percent: true, min: 0, max: 100 })}
          {n('spray.delayDays', 'Days a spray takes to work', { step: 1, min: 0, max: L.delayDays.max })}
          {n('spray.maxSprays', 'Spray limit (0 = none)', { step: 1, min: 0, max: L.maxSprays.max })}
          {n('scout.noise', 'Scouting error (%)', { percent: true, min: 0, max: 100, hint: 'How far an estimate can be from the true density' })}
        </div>
      </section>

      <section className="me-card" aria-label="Natural enemies and events">
        <header className="me-card__head"><span className="me-card__badge">Natural enemies and events</span></header>
        <Toggle label="Natural enemies" hint="Spiders and other predators eat pests; a spray kills them too, so pests can bounce back faster." checked={sim.enemies?.enabled === true} onChange={(on) => update('sim.enemies', { initial: 2, growthRate: 0.05, capacity: 3, predationRate: 0.01, ...(sim.enemies ?? {}), enabled: on })} />
        {sim.enemies?.enabled && (
          <div className="me-pop-grid">
            {n('enemies.initial', 'Natural enemies at the start', { min: 0 })}
            {n('enemies.capacity', 'Most natural enemies', { min: 0 })}
            {n('enemies.growthRate', 'Their daily growth', { step: 0.01, min: 0, max: 1 })}
            {n('enemies.predationRate', 'Pests each one eats (share per day)', { step: 0.005, min: 0, max: 0.5 })}
          </div>
        )}
        <Toggle label="Random events" hint="A rainy week (pests grow slower, sprays wash off) and a pest migration, decided by each student's seed." checked={sim.events?.enabled === true} onChange={(on) => update('sim.events', { rainChance: 0.5, rainDays: 7, rainGrowthFactor: 0.6, rainSprayFactor: 0.6, immigrationChance: 0.5, immigrationAmount: 3, ...(sim.events ?? {}), enabled: on })} />
        {sim.events?.enabled && (
          <div className="me-pop-grid">
            {n('events.rainChance', 'Chance of a rainy week (%)', { percent: true, min: 0, max: 100 })}
            {n('events.rainDays', 'Rain lasts (days)', { step: 1, min: 1, max: 30 })}
            {n('events.immigrationChance', 'Chance of a migration (%)', { percent: true, min: 0, max: 100 })}
            {n('events.immigrationAmount', 'Pests arriving', { min: 0 })}
          </div>
        )}
      </section>
    </div>
  );
}
