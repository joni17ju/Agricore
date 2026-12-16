// Disciplines that meet in IPM.
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const hub = [['hub', 'box', 160, 105, { w: 86, h: 40, c: 'light' }], ['hubt', 'text', 160, 110, { t: 'IPM', size: 16, bold: true }]];
const FIELDS = [['e', 'beetle', 'Entomology', 50, 62], ['p', 'fungus', 'Plant|pathology', 270, 62], ['w', 'weed', 'Weed|science', 48, 145], ['n', 'nematode', 'Nematology', 160, 162], ['v', 'rat', 'Vertebrate|pests', 272, 145]];
const fields = (count) => FIELDS.slice(0, count).flatMap(([k, name, label, x, y]) => [[`${k}i`, name, x, y - 8], [`${k}l`, 'text', x, y + 20, { t: label, size: 11 }]]);
const question = (n, text, y, icon) => [[`q${n}b`, 'box', 175, y, { w: 220, h: 36 }], [`q${n}t`, 'text', 175, y + 5, { t: text }], [`q${n}i`, icon, 38, y]];
export default {
  steps: [
    ['No single science can solve pest problems alone.', [title('A pest problem'), ['c', 'plant', 160, 110, { s: 1.8, holes: true, spots: true }], ['q', 'alert', 215, 70, { s: 1.4 }]]],
    ['Entomology studies insects and mites. Plant pathology studies diseases.', [title('Specialists join in'), ...fields(2)]],
    ['Weed science, nematology and vertebrate pest management add their skills.', [title('More specialists'), ...fields(5)]],
    ['IPM is where the disciplines come together.', [title('Meeting point'), ...fields(5), ...hub]],
    ['IPM asks: Is action needed? Identify and monitor the pest.', [title('Question 1'), ...question(1, 'Is action needed?', 70, 'glass')]],
    ['When should we act? Use thresholds, forecasts and life cycles.', [title('Question 2'), ...question(1, 'Is action needed?', 70, 'glass'), ...question(2, 'When should we act?', 116, 'calendar')]],
    ['Which tactics? Combine options with the least risk and cost.', [title('Question 3'), ...question(1, 'Is action needed?', 70, 'glass'), ...question(2, 'When should we act?', 116, 'calendar'), ...question(3, 'Which tactics?', 162, 'shield')]],
  ],
};
