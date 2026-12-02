#!/usr/bin/env node
/**
 * npm run check:audio
 *
 * Checks the recorded audio and image files of the Module 1 scenario game
 * (see docs/audio-guide.md):
 *   - which voice lines, music moods, ambience loops and sound effects are
 *     present, and which are missing (the game then uses its generated sound);
 *   - files that are too large, files with names the game does not use;
 *   - that frontend/public/audio/module-1/credits.json credits every file;
 *   - the art files that replace drawings (scenes, characters, cards).
 * Then it writes frontend/public/module-1-assets.json, the list the game reads
 * to know which files exist (it never requests a file that is not listed).
 *
 * Options: --dry (report only, do not write the list), --strict (exit 1 on problems).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const dry = process.argv.includes('--dry');
const strict = process.argv.includes('--strict');
const lines = JSON.parse(fs.readFileSync(path.join(root, 'src/components/missions/scenario/module1-lines.json'), 'utf8'));
const { SFX_NAMES, MUSIC_MOODS, AMBIENCE_TYPES } = await import('../src/components/missions/scenario/audio/audioManager.js');

// Size limits (mp3 or ogg). Voice: mono 64–96 kbps; music 96–128 kbps, up to 90 s; sfx under 30 KB.
const LIMITS = { voice: 160 * 1024, music: 1600 * 1024, ambience: 1200 * 1024, sfx: 30 * 1024 };
const kb = (n) => `${Math.round(n / 1024)} KB`;

function filesIn(dir) {
  const abs = path.join(pub, dir);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...filesIn(path.join(dir, entry.name)));
    else out.push(path.join(dir, entry.name).replace(/\\/g, '/'));
  }
  return out;
}

const expected = {
  voice: lines.lines.flatMap((l) => [
    ...l.bubbles.map((text, i) => ({ name: `${l.key}-${i + 1}`, who: l.speaker, text })),
    ...l.outcomes.map((o) => ({ name: `${l.key}-outcome-${o.decisionId}`, who: 'mila', text: o.text })),
  ]),
  music: MUSIC_MOODS.map((name) => ({ name })),
  ambience: AMBIENCE_TYPES.map((name) => ({ name })),
  sfx: SFX_NAMES.map((name) => ({ name })),
};

let problems = 0;
const audioFound = [];
console.log('Module 1 audio check (frontend/public/audio/module-1/)\n');
for (const [layer, list] of Object.entries(expected)) {
  const present = filesIn(`audio/module-1/${layer}`).filter((f) => /\.(mp3|ogg)$/i.test(f));
  const names = new Set(list.map((x) => x.name));
  let have = 0;
  const missing = [];
  for (const item of list) {
    const mp3 = `audio/module-1/${layer}/${item.name}.mp3`;
    const ogg = `audio/module-1/${layer}/${item.name}.ogg`;
    const found = [mp3, ogg].filter((f) => present.includes(f));
    if (!found.length) {
      missing.push(item.name);
      continue;
    }
    have += 1;
    if (!present.includes(mp3)) {
      console.log(`  ! ${layer}/${item.name}: only .ogg found; add the .mp3 (the game plays mp3, Safari has no ogg)`);
      problems += 1;
    }
    for (const f of found) {
      const size = fs.statSync(path.join(pub, f)).size;
      if (size > LIMITS[layer]) {
        console.log(`  ! ${f} is ${kb(size)} (limit ${kb(LIMITS[layer])}): re-export it smaller (see the guide)`);
        problems += 1;
      }
      if (f.endsWith('.mp3')) audioFound.push(`/${f}`);
    }
  }
  for (const f of present) {
    const base = path.basename(f).replace(/\.(mp3|ogg)$/i, '');
    if (!names.has(base)) {
      console.log(`  ? ${f}: not a file name the game uses (check the spelling)`);
      problems += 1;
    }
  }
  console.log(`${layer.padEnd(9)} ${String(have).padStart(2)} of ${list.length} present${missing.length ? `; generated in code for: ${missing.length > 8 ? `${missing.slice(0, 8).join(', ')} … (+${missing.length - 8})` : missing.join(', ')}` : ''}`);
}

// Credits: every audio file needs an entry.
const creditsFile = path.join(pub, 'audio/module-1/credits.json');
let credits = [];
try {
  credits = JSON.parse(fs.readFileSync(creditsFile, 'utf8')).credits ?? [];
} catch {
  console.log('\n  ! audio/module-1/credits.json is missing or not valid JSON');
  problems += 1;
}
const credited = new Set(credits.map((c) => `/${String(c.file ?? '').replace(/^\//, '')}`));
const uncredited = audioFound.filter((f) => !credited.has(f));
console.log(`\ncredits   ${credits.length} entries${uncredited.length ? `; MISSING for: ${uncredited.join(', ')}` : audioFound.length ? '; every file is credited' : ''}`);
problems += uncredited.length;

// Art that replaces drawings.
const images = [
  ...filesIn('images/scenes/module-1'),
  ...filesIn('images/characters'),
  ...filesIn('images/cards/module-1'),
].filter((f) => /\.(webp|png)$/i.test(f)).map((f) => `/${f}`);
for (const f of images) {
  const size = fs.statSync(path.join(pub, f)).size;
  if (size > 600 * 1024) {
    console.log(`  ! ${f} is ${kb(size)}: keep scene layers under 600 KB (webp)`);
    problems += 1;
  }
}
console.log(`images    ${images.length} art file(s) replace drawings`);

const manifest = { images: images.sort(), audio: audioFound.sort() };
if (!dry) {
  fs.writeFileSync(path.join(pub, 'module-1-assets.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log('\nWrote public/module-1-assets.json (the game uses only the files listed there).');
}
console.log(problems ? `\n${problems} thing(s) to fix.` : '\nAll good.');
process.exit(strict && problems ? 1 : 0);
