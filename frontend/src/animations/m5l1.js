// The seven steps of diagnosing a pest problem.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
const sick = { c: 'yellow', spots: true };
export default {
  steps: [
    ['1. Know what is normal: compare affected plants with healthy ones.', [ground, title('1. Know what is normal'), ['h', 'plant', 100, 140, { s: 2 }], ['p', 'plant', 225, 140, { s: 2, ...sick }], word('a', 100, 52, 'Healthy'), word('b', 225, 52, 'Affected')]],
    ['2. Look closely at all plant parts, with a hand lens.', [ground, title('2. Look closely'), ['p', 'plant', 160, 135, { s: 2.2, ...sick }], ['r', 'root', 160, 186, { s: 1.4 }], ['gl', 'glass', 215, 105, { s: 1.6 }]]],
    ['3. Collect history: variety, planting date, fertilizer, pesticides and weather.', [ground, title('3. Collect history'), ['f', 'person', 75, 148, { s: 1.4 }], ['cal', 'calendar', 160, 85, { s: 1.4 }], ['cl', 'cloud', 260, 80], ['sk', 'sack', 165, 155], ['sp', 'sprayer', 255, 148, { s: 1.3 }]]],
    ['4. Biotic or abiotic? Check the pattern: patches that spread, or uniform damage.', [title('4. Biotic or abiotic?'), ...[0, 1, 2, 3].map((i) => [`l${i}`, 'plant', 40 + i * 30, 120, { s: 0.7, ...(i === 1 || i === 2 ? sick : {}) }]), ...[0, 1, 2, 3].map((i) => [`r${i}`, 'plant', 190 + i * 30, 120, { s: 0.7, ...sick }]), word('a', 85, 165, 'Patchy:|think biotic'), word('b', 235, 165, 'Uniform:|think abiotic')]],
    ['5. Study symptoms and signs: cut stems, split roots, check for insects.', [title('5. Symptoms and signs'), ['lf', 'leaf', 80, 105, { s: 3, spots: true, holes: true }], ['bug', 'beetle', 185, 100, { s: 1.4 }], ['f', 'fungus', 265, 105, { s: 1.6 }], word('a', 80, 160, 'Symptom'), word('b', 225, 160, 'Signs of the cause')]],
    ['6. Identify with keys, photo guides or a specialist.', [title('6. Identify'), ['bk', 'book', 90, 105, { s: 2.2 }], ['gl', 'glass', 175, 95, { s: 1.6 }], ['ex', 'person', 260, 120, { s: 1.6, c: 'orange' }], word('a', 260, 175, 'Specialist')]],
    ['7. Confirm on more plants and keep written records.', [ground, title('7. Confirm and record'), ['p1', 'plant', 55, 148, sick], ['p2', 'plant', 105, 148, sick], ['bk', 'book', 210, 100, { s: 2 }], ['cam', 'box', 210, 150, { w: 60, h: 26, c: 'light' }], word('notes', 210, 154, 'Dated notes'), ['ok', 'check', 280, 70, { s: 1.5 }]]],
  ],
};
