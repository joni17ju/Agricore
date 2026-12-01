/**
 * Plays every IPM Farm Manager level headlessly with four strategies and
 * prints the scores. No database, no network.
 *
 *   node scripts/ipm-strategies.js            30 seeds per level
 *   node scripts/ipm-strategies.js --seeds 100
 *
 * Expected (the rules are tuned for this): pure IPM above 85, spraying
 * everything every week below 70, doing nothing below 50. Each strategy's
 * log is also replayed the way the server scores a submission, and the two
 * scores must match exactly.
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
const EXPECT = { ipm: (s) => s > 85, sprayAll: (s) => s < 70, nothing: (s) => s < 50, mixed: () => true };

let failures = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  console.log(`\n${file}  (${data.farm.weeks} weeks, ${data.farm.plots.length} plots)`);
  for (const name of Object.keys(STRATEGIES)) {
    const scores = [];
    const sample = [];
    for (const seed of seeds) {
      const farm = playStrategy(data, seed, name);
      const { score, breakdown } = evaluateFarm(farm);
      const replay = scoreIpmFarm(data, { log: farm.log, claimed: { score } }, seed);
      if (replay.score !== score || replay.breakdown.invalid) {
        failures += 1;
        console.log(`  REPLAY MISMATCH ${name} seed ${seed}: live ${score}, replay ${replay.score} ${replay.breakdown.error ?? ''}`);
      }
      scores.push(score);
      if (sample.length === 0) sample.push(breakdown);
    }
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    const mean = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const ok = scores.every(EXPECT[name]);
    if (!ok) failures += 1;
    const b = sample[0];
    const parts = Object.entries(b.parts).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(8)} mean ${String(mean).padStart(3)}  min ${String(min).padStart(3)}  max ${String(max).padStart(3)}   first seed: ${parts}; health ${Math.round(b.stats.health * 100)}%, spent ${b.stats.spent}, sprays ${b.stats.sprays}`);
  }
}
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll strategy checks passed.');
process.exit(failures ? 1 : 0);
