// World population and food supply.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 24, { t, bold: true }];
const people = (n, y = 150) => Array.from({ length: n }, (_, i) => [`p${i}`, 'person', 40 + i * 30, y, { s: 0.8 }]);
const option = (key, x, y, name, label) => [[`${key}i`, name, x, y], [`${key}l`, 'text', x, y + 36, { t: label, size: 11 }]];
export default {
  steps: [
    ['World population is about 8.3 billion people.', [ground, title('People on Earth'), ...people(5), ['n', 'text', 160, 80, { t: '8.3 billion', size: 22, bold: true }]]],
    ['It is projected to reach 9 billion in 2037.', [ground, title('People on Earth'), ...people(7), ['n', 'text', 160, 80, { t: '9 billion (2037)', size: 22, bold: true }]]],
    ['And 10 billion in 2060. More people need more food.', [ground, title('People on Earth'), ...people(9), ['n', 'text', 160, 80, { t: '10 billion (2060)', size: 22, bold: true }]]],
    ['Hunger is still here: about 673 million people faced it in 2024.', [ground, title('Food is not reaching everyone'), ...people(9), ['b', 'bowl', 160, 90, { s: 1.8 }], ['w', 'alert', 205, 70], ['n', 'text', 160, 48, { t: '673 million hungry (2024)' }]]],
    ['Options to close the food gap: higher yields, more cropping, more area, less waste, diets and trade.', [title('Ways to close the food gap'), ...option('a', 50, 68, 'plant', 'Higher|yields'), ...option('b', 160, 68, 'calendar', 'More crops|a year'), ['ci', 'soil', 270, 68, { w: 60, h: 30 }], ['cl', 'text', 270, 104, { t: 'More area', size: 11 }], ...option('d', 100, 142, 'sack', 'Less waste'), ...option('e', 220, 142, 'globe', 'Diets and|trade')]],
    ['Crop protection cuts losses from pests, so more of the harvest reaches people.', [ground, title('Crop protection saves food'), ['c1', 'plant', 40, 152], ['c2', 'plant', 80, 152], ['s', 'shield', 60, 100, { s: 1.4 }], ['bug', 'beetle', 24, 90, { s: 0.8 }], ['x', 'cross', 24, 66], ['a', 'arrow', 140, 140, { len: 46 }], ['k', 'sack', 200, 148], ['b', 'bowl', 240, 155], ...[0, 1].map((i) => [`p${i}`, 'person', 275 + i * 28, 150, { s: 0.8 }])]],
  ],
};
