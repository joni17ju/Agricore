// Natural enemies reduce pest numbers.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
export default {
  steps: [
    ['Natural enemies kill or reduce the numbers of pests.', [ground, title('Natural enemies'), ['c', 'plant', 160, 150, { s: 1.4, holes: true }], ['pest', 'caterpillar', 160, 110], ['en', 'ladybug', 60, 90, { s: 1.3 }], ['a', 'arrow', 105, 100, { len: 40 }]]],
    ['Stem borers in rice: tiny wasps parasitize their eggs.', [ground, title('Stem borers in rice'), ['c', 'plant', 160, 150, { s: 1.6 }], ['e', 'egg', 178, 130], ['w', 'wasp', 225, 100, { s: 1.2 }], word('wl', 225, 72, 'Egg parasitoid wasp'), word('el', 90, 130, 'Pest eggs')]],
    ['Fall armyworm in corn: Trichogramma attacks the eggs.', [ground, title('Fall armyworm: eggs'), ['c', 'plant', 160, 150, { s: 1.8 }], ['e', 'egg', 130, 122], ['tri', 'wasp', 85, 95, { s: 0.9 }], word('tl', 85, 70, 'Trichogramma')]],
    ['Earwigs and the fungus Metarhizium also help against fall armyworm.', [ground, title('Fall armyworm: more enemies'), ['c', 'plant', 160, 150, { s: 1.8, holes: true }], ['pest', 'caterpillar', 160, 108, { s: 1.3 }], ['ear', 'earwig', 75, 112, { s: 1.1 }], word('earl', 75, 162, 'Earwig'), ['f', 'fungus', 250, 100, { s: 1.5 }], word('fl', 250, 130, 'Metarhizium')]],
    ['Rhinoceros beetle in coconut: green muscardine fungus and the Oryctes nudivirus.', [title('Rhinoceros beetle'), ['rb', 'beetle', 160, 105, { s: 2.4 }], ['f', 'fungus', 60, 100, { s: 1.6 }], word('fl', 60, 135, 'Green muscardine|fungus'), ['v', 'virus', 262, 100, { s: 1.4 }], word('vl', 262, 135, 'Oryctes|nudivirus')]],
    ['Natural enemies are key components of IPM.', [ground, title('Part of IPM'), ['c', 'plant', 160, 150, { s: 1.6 }], ['en', 'ladybug', 80, 110], ['w', 'wasp', 245, 95], ['sh', 'shield', 160, 75, { s: 1.4 }]]],
  ],
};
