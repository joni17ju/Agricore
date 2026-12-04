/**
 * Plays every IPM Farm Manager level headlessly with six strategies and
 * prints the scores and how often each strategy meets the level's
 * objectives. No database, no network.
 *
 *   node scripts/ipm-strategies.js            30 seeds per level
 *   node scripts/ipm-strategies.js --seeds 200
 *
 * Expected (the rules and objectives are tuned for this):
 *   scores      pure IPM above 85, spraying everything every week below 70,
 *               doing nothing below 50;
 *   objectives  pure IPM meets all of them on at least 95% of seeds; the
 *               imperfect IPM student meets at least 75% of them on at least
 *               80% of seeds; the casual first-timer meets at least half of
 *               them on at least 80% of seeds; spraying everything and doing
 *               nothing meet at most half of them on every seed.
 * Each strategy's log is also replayed the way the server scores a
 * submission, and the two scores must match exactly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateFarm, scoreIpmFarm } from '../utils/ipmFarm.js';
import { STRATEGIES, playStrategy } from '../utils/ipmStrategies.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../content/ipm-farm');
const i = process.argv.indexOf('--seeds');
const count = i > -1 ? Number(process.argv[i + 1]) : 30;
const seeds = Array.from({ length: count }, (_, k) => 101 + k * 7919);
const SCORE = { ipm: (s) => s > 85, sprayAll: (s) => s < 70, nothing: (s) => s < 50 };
/** Share of seeds that must reach the share of objectives. */
const OBJECTIVE_RULES = {
  ipm: { share: 1, seeds: 0.95 },
  imperfect: { share: 0.75, seeds: 0.8 },
  casual: { share: 0.5, seeds: 0.8 },
};
const AT_MOST_HALF = ['sprayAll', 'nothing'];

let failures = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  console.log(`\n${file}  (${data.farm.weeks} weeks, ${data.farm.plots.length} plots; objectives: ${data.farm.objectives.join(', ')})`);
  for (const name of Object.keys(STRATEGIES)) {
    const scores = [];
    const met = [];
    for (const seed of seeds) {
      const farm = playStrategy(data, seed, name);
      const { score, breakdown } = evaluateFarm(farm);
      const replay = scoreIpmFarm(data, { log: farm.log, claimed: { score } }, seed);
      if (replay.score !== score || replay.breakdown.invalid) {
        failures += 1;
        console.log(`  REPLAY MISMATCH ${name} seed ${seed}: live ${score}, replay ${replay.score} ${replay.breakdown.error ?? ''}`);
      }
      scores.push(score);
      const obj = breakdown.objectives;
      met.push(obj.length ? obj.filter((o) => o.done).length / obj.length : 1);
    }
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    const mean = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const share = (f) => met.filter(f).length / met.length;
    const all = share((x) => x === 1);
    const rule = OBJECTIVE_RULES[name];
    let ok = !SCORE[name] || scores.every(SCORE[name]);
    if (rule && share((x) => x >= rule.share) < rule.seeds) ok = false;
    if (AT_MOST_HALF.includes(name) && met.some((x) => x > 0.5)) ok = false;
    if (!ok) failures += 1;
    const pct = (v) => `${Math.round(v * 100)}%`;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(9)} score mean ${String(mean).padStart(3)}  min ${String(min).padStart(3)}  max ${String(max).padStart(3)} | objectives: all met ${pct(all)} of seeds, 3/4+ ${pct(share((x) => x >= 0.75))}, half+ ${pct(share((x) => x >= 0.5))}, average ${pct(met.reduce((a, b) => a + b, 0) / met.length)}`);
  }
}
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll strategy checks passed.');
process.exit(failures ? 1 : 0);
