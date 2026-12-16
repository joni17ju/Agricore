// What makes an organism a pest.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 24, { t, bold: true }];
const kind = (i, name, label, x) => [[`i${i}`, name, x, 95, { s: 1.2 }], [`l${i}`, 'text', x, 140, { t: label, size: 11 }]];
export default {
  steps: [
    ['An organism needs air, water and food to survive and multiply.', [ground, title('A living organism'), ['bug', 'beetle', 160, 110, { s: 1.6 }], ['w', 'wind', 60, 80], ['d', 'drop', 260, 80, { s: 1.5 }], ['l', 'leaf', 160, 162], ['wl', 'text', 60, 112, { t: 'Air' }], ['dl', 'text', 260, 112, { t: 'Water' }], ['ll', 'text', 215, 160, { t: 'Food' }]]],
    ['When it injures something people value, such as a crop, it is a pest.', [ground, title('It causes injury'), ['c', 'plant', 160, 150, { s: 1.4, holes: true }], ['bug', 'beetle', 196, 130], ['w', 'alert', 110, 85, { s: 1.3 }]]],
    ['A pest interferes with growth, yield, quality, storage or marketing.', [ground, title('What a pest can harm'), ['c', 'plant', 45, 150, { holes: true }], ['bug', 'beetle', 70, 130, { s: 0.8 }], ['l1', 'text', 200, 62, { t: 'Growth' }], ['l2', 'text', 200, 86, { t: 'Yield' }], ['l3', 'text', 200, 110, { t: 'Quality' }], ['l4', 'text', 200, 134, { t: 'Storage' }], ['l5', 'text', 200, 158, { t: 'Marketing' }]]],
    ['Pests include insects, pathogens, weeds and vertebrates.', [title('Groups of pests'), ...kind(0, 'beetle', 'Insects', 45), ...kind(1, 'fungus', 'Pathogens', 122), ...kind(2, 'weed', 'Weeds', 198), ...kind(3, 'rat', 'Vertebrates', 275)]],
    ['A key pest is at damaging levels regularly, in most seasons.', [title('Key pest'), ...[0, 1, 2, 3].map((i) => [`s${i}`, 'beetle', 55 + i * 70, 90]), ...[0, 1, 2, 3].map((i) => [`n${i}`, 'text', 55 + i * 70, 150, { t: `Season ${i + 1}`, size: 11 }]), ...[0, 1, 2, 3].map((i) => [`a${i}`, 'alert', 74 + i * 70, 66, { s: 0.7 }])]],
    ['An occasional pest reaches damaging levels only sometimes.', [title('Occasional pest'), ['s2', 'beetle', 195, 90], ...[0, 1, 2, 3].map((i) => [`n${i}`, 'text', 55 + i * 70, 150, { t: `Season ${i + 1}`, size: 11 }]), ['a2', 'alert', 214, 66, { s: 0.7 }]]],
    ['So "pest" is not fixed: it depends on time, place, numbers and what people value.', [title('Pest status can change'), ['bug', 'beetle', 160, 105, { s: 1.6 }], ['q1', 'calendar', 55, 75], ['q1l', 'text', 55, 112, { t: 'Time' }], ['q2', 'globe', 265, 75], ['q2l', 'text', 265, 112, { t: 'Place' }], ['q3', 'beetle', 55, 148, { s: 0.7 }], ['q3b', 'beetle', 75, 152, { s: 0.7 }], ['q3l', 'text', 65, 184, { t: 'Numbers' }], ['q4', 'coin', 265, 148, { s: 1.4 }], ['q4l', 'text', 265, 184, { t: 'Value' }]]],
  ],
};
