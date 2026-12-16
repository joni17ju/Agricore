// Harmful and helpful effects of weeds.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
const crops = (props = {}) => [['c1', 'plant', 80, 150, props], ['c2', 'plant', 160, 150, props], ['c3', 'plant', 240, 150, props]];
export default {
  steps: [
    ['Harm: weeds compete with crops for light, water, nutrients and space.', [ground, title('Competition'), ...crops({ s: 0.9 }), ['w1', 'weed', 120, 148, { s: 1.4 }], ['w2', 'weed', 202, 148, { s: 1.4 }], ['s', 'sun', 50, 55], ['d', 'drop', 275, 75, { s: 1.4 }]]],
    ['They raise production cost, and weedy rice can lower grain quality.', [ground, title('Cost and quality'), ...crops(), ['w1', 'weed', 120, 152], ['co', 'coin', 75, 75, { s: 1.8 }], ['co2', 'coin', 105, 88, { s: 1.4 }], ['sk', 'sack', 240, 80, { s: 1.3, c: 'gray' }], word('a', 85, 118, 'Control costs'), word('b', 240, 120, 'Lower quality')]],
    ['Some weeds shelter pests and pathogens. Aquatic weeds can block canals.', [title('Hosts and blocked water'), ['w1', 'weed', 75, 100, { kind: 'grass', s: 2 }], ['b', 'bacteria', 108, 82], ['wt', 'water', 235, 120, { w: 130, h: 44 }], ['l1', 'leaf', 210, 108, { s: 1.6 }], ['l2', 'leaf', 250, 122, { s: 1.6 }], word('a', 80, 160, 'Disease host'), word('b2', 235, 170, 'Blocked canal')]],
    ['Help: ground cover reduces erosion, and weed biomass adds organic matter.', [ground, title('Weeds can help the soil'), ...[0, 1, 2, 3, 4, 5].map((i) => [`g${i}`, 'weed', 45 + i * 46, 160, { s: 0.9 }]), ['cl', 'cloud', 160, 65, { s: 1.4 }], ['dr', 'drop', 140, 105], ['dr2', 'drop', 180, 100], ['sh', 'shield', 275, 80], word('a', 160, 130, 'Soil is covered')]],
    ['Some weeds are food, feed or medicine, and flowering weeds can support helpful insects.', [ground, title('Other uses'), ['bo', 'bowl', 55, 140], ['w1', 'weed', 160, 148, { s: 1.6 }], ['fl', 'sun', 160, 112, { s: 0.6 }], ['wa', 'wasp', 215, 90], ['lb', 'ladybug', 110, 92], ['h', 'house', 275, 140, { s: 1.2 }]]],
    ['So weigh the harm and the benefit of the weeds in each place.', [title('Harm and benefit'), ['b', 'box', 160, 110, { w: 4, h: 110, c: 'gray' }], ['x', 'cross', 80, 80, { s: 2 }], ['ok', 'check', 240, 80, { s: 2 }], word('a', 80, 135, 'Yield loss, cost,|quality, hosts'), word('c', 240, 135, 'Soil cover, food,|feed, biodiversity')]],
  ],
};
