// How an epidemic is measured.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const field = (sickOnes) => Array.from({ length: 12 }, (_, i) => [`c${i}`, 'plant', 38 + (i % 6) * 49, i < 6 ? 95 : 152, { s: 0.8, ...(sickOnes.includes(i) ? { c: 'yellow', spots: true } : {}) }]);
const factor = (i, name, label, x, y) => [[`i${i}`, name, x, y], [`l${i}`, 'text', x, y + 32, { t: label, size: 11 }]];
export default {
  steps: [
    ['Epidemiology studies how disease develops and spreads in a plant population.', [ground, title('A plant population'), ...field([2])]],
    ['Over time, disease can spread to more plants.', [ground, title('Spread in space and time'), ...field([1, 2, 3, 8])]],
    ['Host, pathogen, environment, time and human activities all affect an epidemic.', [title('What affects an epidemic'), ...factor(0, 'plant', 'Host', 60, 70), ...factor(1, 'fungus', 'Pathogen', 160, 70), ...factor(2, 'cloud', 'Environment', 260, 70), ...factor(3, 'calendar', 'Time', 110, 145), ...factor(4, 'person', 'Human|activities', 210, 145)]],
    ['Incidence is the share of plants that are diseased.', [title('Incidence'), ['a', 'text', 160, 85, { t: '36 diseased hills', size: 16 }], ['l', 'box', 160, 100, { w: 190, h: 3, c: 'gray' }], ['b', 'text', 160, 122, { t: '200 hills assessed', size: 16 }], ['c', 'text', 160, 165, { t: '36 ÷ 200 × 100 = 18%', size: 18, bold: true }]]],
    ['Severity is the leaf area affected. Here: 18% × 10% = 1.8% over all hills.', [title('Severity'), ['lf', 'leaf', 80, 100, { s: 3.4, spots: true }], ['a', 'text', 80, 150, { t: '10% of leaf area|on diseased hills', size: 11 }], ['c', 'text', 225, 95, { t: '18% × 10%', size: 17 }], ['d', 'text', 225, 125, { t: '= 1.8%', size: 20, bold: true }]]],
    ['Control follows: exclusion, eradication, protection, resistance and therapy.', [title('Five principles of control'), ...factor(0, 'shield', 'Exclusion', 60, 70), ...factor(1, 'cross', 'Eradication', 160, 70), ...factor(2, 'sprayer', 'Protection', 260, 70), ...factor(3, 'plant', 'Resistance', 110, 145), ...factor(4, 'check', 'Therapy', 210, 145)]],
  ],
};
