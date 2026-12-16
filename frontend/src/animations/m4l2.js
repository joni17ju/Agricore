// Weeds grouped by life cycle and by botanical group.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
const groups = (a, b, c) => [['ga', 'weed', 60, 100, { kind: 'grass', s: 1.6 }], ['se', 'weed', 160, 100, { kind: 'sedge', s: 1.6 }], ['br', 'weed', 260, 100, { s: 1.6 }], word('a', 60, 155, a), word('b', 160, 155, b), word('c', 260, 155, c)];
export default {
  steps: [
    ['Annual weeds grow, flower, set seed and die within one year or less.', [ground, title('Annual: one year or less'), ['y1', 'weed', 80, 154, { s: 0.8 }], ['y2', 'weed', 170, 142, { s: 1.5 }], ['sd', 'seed', 235, 150], ['sd2', 'seed', 255, 162], word('n1', 80, 100, 'Germinates'), word('n2', 170, 92, 'Flowers'), word('n3', 260, 118, 'Seeds,|then dies')]],
    ['Biennial weeds: a low rosette in year 1; flowers, seed and death in year 2.', [ground, title('Biennial: two seasons'), ['y1', 'weed', 90, 160, { s: 0.9 }], ['y2', 'weed', 230, 140, { s: 1.7 }], ['sd', 'seed', 280, 160], word('n1', 90, 100, 'Year 1:|rosette'), word('n2', 230, 82, 'Year 2: flowers,|seed, death')]],
    ['Perennial weeds live more than two years and often regrow from underground parts.', [ground, title('Perennial: more than two years'), ['y2', 'weed', 100, 140, { s: 1.5 }], ['y3', 'weed', 210, 150, { s: 1.1 }], ['rh', 'box', 155, 180, { w: 130, h: 5, c: 'cream' }], ['r1', 'root', 100, 184], ['r2', 'root', 210, 184], word('n1', 160, 72, 'Rhizomes, stolons,|tubers or bulbs')]],
    ['By shape, the three major groups are grasses, sedges and broadleaves.', [title('Three major groups'), ...groups('Grass', 'Sedge', 'Broadleaf')]],
    ['Stems: grasses are round, usually hollow and jointed. Sedges are triangular and solid.', [title('Look at the stem'), ['h', 'hollow', 75, 100, { s: 2 }], ['tri', 'triangle', 175, 100, { s: 2 }], word('a', 75, 160, 'Grass: round,|usually hollow'), word('b', 180, 160, 'Sedge: triangular,|solid'), ['br', 'weed', 275, 100, { s: 1.4 }], word('c', 275, 160, 'Broadleaf:|netted veins')]],
    ['Life cycle and group guide which control works and when.', [ground, title('Identify, then manage'), ['gl', 'glass', 100, 100, { s: 2.2 }], ['w', 'weed', 98, 100, { s: 0.7 }], ['cal', 'calendar', 215, 90, { s: 1.5 }], ['ok', 'check', 260, 130, { s: 1.4 }]]],
  ],
};
