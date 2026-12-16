// Biotic and abiotic causes of plant problems.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const living = (i, name, label, x, y) => [[`i${i}`, name, x, y, { s: 1.2 }], [`l${i}`, 'text', x, y + 32, { t: label, size: 11 }]];
const sick = { c: 'yellow', spots: true };
const row = (n) => [0, 1, 2, 3, 4].map((i) => [`c${i}`, 'plant', 50 + i * 55, 152, i < n ? sick : {}]);
export default {
  steps: [
    ['Biotic causes are living things, such as viruses, bacteria, fungi and nematodes.', [title('Biotic: living causes'), ...living(0, 'virus', 'Virus', 45, 85), ...living(1, 'bacteria', 'Bacteria', 122, 85), ...living(2, 'fungus', 'Fungi', 198, 85), ...living(3, 'nematode', 'Nematodes', 275, 85)]],
    ['Insects, parasitic plants and herbivores such as rats and birds also harm plants.', [title('More living causes'), ...living(4, 'beetle', 'Insects', 60, 100), ...living(5, 'weed', 'Parasitic|plants', 160, 100), ...living(6, 'rat', 'Herbivores', 260, 100)]],
    ['A biotic disease starts on a plant.', [ground, title('A biotic disease'), ...row(1), ['f', 'fungus', 50, 105]]],
    ['Then it can spread from plant to plant.', [ground, title('It spreads'), ...row(4), ['f', 'fungus', 215, 105], ['a', 'arrow', 135, 105, { len: 90 }]]],
    ['Abiotic causes are non-living, such as drought, flooding, frost or herbicide damage.', [title('Abiotic: non-living causes'), ['s', 'sun', 50, 85, { s: 1.3 }], ['sl', 'text', 50, 130, { t: 'Drought,|heat', size: 11 }], ['w', 'water', 122, 90, { w: 60, h: 24 }], ['wl', 'text', 122, 130, { t: 'Flooding', size: 11 }], ['sp', 'sprayer', 198, 90, { s: 1.3 }], ['spl', 'text', 198, 130, { t: 'Herbicide|damage', size: 11 }], ['th', 'thermometer', 275, 85], ['thl', 'text', 275, 130, { t: 'Frost', size: 11 }]]],
    ['These do not spread. Damage often comes suddenly, over an area or along a line.', [ground, title('No spread, no pathogen'), ...row(5), ['s', 'sun', 160, 70, { s: 1.5 }], ['x', 'cross', 270, 80, { s: 1.3 }]]],
  ],
};
