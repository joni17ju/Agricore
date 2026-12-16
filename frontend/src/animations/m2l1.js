// How to tell a healthy plant from a diseased plant.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 24, { t, bold: true }];
const sick = { c: 'yellow', spots: true };
const field = (sickOnes) => Array.from({ length: 6 }, (_, i) => [`c${i}`, 'plant', 40 + i * 48, 152, sickOnes.includes(i) ? sick : {}]);
export default {
  steps: [
    ['Step 1: Identify the host: the crop, variety and growth stage.', [ground, title('1. Know the host'), ['h', 'plant', 160, 140, { s: 2 }], ['b', 'book', 260, 90, { s: 1.4 }]]],
    ['Step 2: Look at the whole field. Disease from pathogens usually starts in patches.', [ground, title('2. Look at the whole field'), ...field([2, 3])]],
    ['Step 3: Examine all plant parts: leaves, stems, roots, flowers, fruits and seeds.', [ground, title('3. Examine every part'), ['h', 'plant', 160, 130, { s: 2.2, c: 'yellow', spots: true }], ['r', 'root', 160, 184, { s: 1.4 }], ['l', 'glass', 215, 110, { s: 1.5 }]]],
    ['Step 4: Describe the symptoms, then look for signs with a 10x hand lens.', [title('4. Symptoms, then signs'), ['lf', 'leaf', 95, 105, { s: 3, spots: true }], ['gl', 'glass', 205, 100, { s: 2.4 }], ['sp', 'spore', 196, 94], ['sp2', 'spore', 208, 103], ['a', 'text', 95, 165, { t: 'Symptom' }], ['b', 'text', 210, 165, { t: 'Sign of the pathogen' }]]],
    ['Step 5: Biotic or abiotic? A biotic disease can spread from plant to plant.', [ground, title('5. Biotic: it spreads'), ...field([1, 2, 3, 4]), ['a', 'arrow', 90, 95, { len: 36, a: 180 }], ['a2', 'arrow', 230, 95, { len: 36 }]]],
    ['An abiotic problem does not spread. Damage is often uniform or along one edge.', [ground, title('Abiotic: it does not spread'), ...field([0, 1]), ['d', 'sprayer', 40, 95, { s: 1.3 }], ['x', 'cross', 130, 115]]],
  ],
};
