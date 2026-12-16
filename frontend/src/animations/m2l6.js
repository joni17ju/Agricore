// Races of a pathogen can overcome a resistant variety.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const plants = (props = {}) => [0, 1, 2].map((i) => [`c${i}`, 'plant', 110 + i * 50, 150, { s: 1.1, ...props }]);
const raceA = [['a', 'fungus', 40, 105, { s: 1.4 }], ['al', 'text', 40, 138, { t: 'Race A' }]];
const raceB = [['b', 'bacteria', 280, 100, { s: 1.6 }], ['bl', 'text', 280, 132, { t: 'Race B' }]];
export default {
  steps: [
    ['Races are groups of a pathogen that differ in which resistant varieties they overcome.', [title('Pathogen races'), ...raceA, ...raceB]],
    ['This variety resists race A, so the plants stay healthy.', [ground, title('Resistant to race A'), ...plants(), ...raceA, ['sh', 'shield', 160, 75, { s: 1.5 }]]],
    ['A new race appears or becomes common.', [ground, title('A new race appears'), ...plants(), ...raceA, ...raceB, ['w', 'alert', 250, 65]]],
    ['The same variety may be susceptible to race B. Resistance stops working.', [ground, title('Resistance is overcome'), ...plants({ c: 'yellow', spots: true }), ['b', 'bacteria', 215, 95, { s: 1.4 }], ['bl', 'text', 270, 98, { t: 'Race B' }], ['x', 'cross', 160, 70, { s: 1.6 }]]],
    ['So rotate varieties instead of planting the same one every season.', [ground, title('Rotate varieties'), ['c0', 'plant', 70, 150, { s: 1.1 }], ['c1', 'plant', 160, 150, { s: 1.1, c: 'dark' }], ['c2', 'plant', 250, 150, { s: 1.1, c: 'light' }], ['l0', 'text', 70, 70, { t: 'Season 1|Variety 1', size: 11 }], ['l1', 'text', 160, 70, { t: 'Season 2|Variety 2', size: 11 }], ['l2', 'text', 250, 70, { t: 'Season 3|Variety 3', size: 11 }]]],
    ['Combine resistance with clean seed, sanitation and balanced fertilizer.', [ground, title('Do not rely on one tactic'), ...plants(), ['i0', 'shield', 45, 80], ['l0', 'text', 45, 118, { t: 'Resistant|variety', size: 11 }], ['i1', 'seed', 120, 80, { s: 2.4 }], ['l1', 'text', 120, 108, { t: 'Clean seed', size: 11 }], ['i2', 'check', 200, 80, { s: 1.3 }], ['l2', 'text', 200, 108, { t: 'Sanitation', size: 11 }], ['i3', 'sack', 278, 80], ['l3', 'text', 278, 118, { t: 'Balanced|fertilizer', size: 11 }]]],
  ],
};
