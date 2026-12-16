// Rats and birds as vertebrate pests, and timing.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const rice = (props = {}) => [0, 1, 2, 3, 4].map((i) => [`c${i}`, 'plant', 50 + i * 55, 152, props]);
const rats = (n) => Array.from({ length: n }, (_, i) => [`r${i}`, 'rat', 45 + (i % 5) * 58, i < 5 ? 100 : 62, { s: 0.9 }]);
export default {
  steps: [
    ['Rats and birds eat and cut crops, so farmers harvest less.', [ground, title('Rats and birds'), ...rice(), ['r0', 'rat', 70, 162], ['b', 'bird', 240, 95]]],
    ['Rats breed fast: pregnancy lasts about 21 days.', [title('Fast breeding'), ...rats(2), ['cal', 'calendar', 160, 140, { s: 1.3 }], ['d', 'text', 160, 180, { t: 'About 21 days' }]]],
    ['A female can have as many as 120 young in a cropping season.', [title('Numbers grow'), ...rats(10), ['d', 'text', 160, 160, { t: 'Up to 120 young|per female each season' }]]],
    ['Planting at different times keeps food available longer. Plant within about two weeks of neighbors.', [ground, title('Plant at the same time'), ...rice({ fruit: true }), ['cal', 'calendar', 160, 66, { s: 1.4 }], ['p0', 'person', 90, 85], ['p1', 'person', 230, 85, { c: 'orange' }], ['d', 'text', 160, 106, { t: 'Within 2 weeks' }]]],
    ['Birds do most damage from the milky stage to early maturity of rice.', [ground, title('When birds attack'), ...rice({ fruit: true }), ['b', 'bird', 70, 90], ['b2', 'bird', 180, 75], ['w', 'alert', 270, 75]]],
    ['Vary the scaring method, target only birds that cause damage, and protect helpful birds.', [ground, title('A better approach'), ...rice({ fruit: true }), ['p', 'person', 60, 90, { s: 1.3 }], ['b', 'bird', 180, 80], ['x', 'arrow', 120, 85, { len: 40 }], ['good', 'bird', 265, 85, { c: 'blue' }], ['ok', 'check', 292, 60]]],
  ],
};
