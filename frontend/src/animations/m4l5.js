// Crop and weed competition and the critical period.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
const timeline = [['tl', 'box', 160, 150, { w: 270, h: 6, c: 'gray' }], word('s', 55, 176, 'Crop emergence'), word('e', 265, 176, 'Harvest'), word('tm', 160, 196, 'Time')];
const period = ['per', 'box', 145, 130, { w: 110, h: 30, c: 'yellow' }];
export default {
  steps: [
    ['Crops and weeds compete for light, water, nutrients and space.', [ground, title('Competition'), ['c', 'plant', 130, 148, { s: 1.3 }], ['w', 'weed', 190, 150, { s: 1.5 }], ['s', 'sun', 50, 60], ['d', 'drop', 270, 70, { s: 1.5 }], ['r', 'root', 130, 186], ['r2', 'root', 190, 186]]],
    ['Weeds that come up with the crop are the most damaging.', [ground, title('Early weeds hurt most'), ['c', 'plant', 120, 155, { s: 0.8, c: 'yellow' }], ['w', 'weed', 190, 140, { s: 2.1 }], ['al', 'alert', 260, 80, { s: 1.4 }]]],
    ['The critical period: weeds must be controlled then to prevent yield loss.', [title('Critical period'), ...timeline, period, word('p', 145, 135, 'Keep weed-free')]],
    ['CTWR: the longest time early weeds can be tolerated before unacceptable loss.', [title('CTWR'), ...timeline, period, ['a', 'arrow', 90, 90, { len: 40, a: 90 }], word('p', 145, 135, 'Critical period'), word('q', 90, 58, 'Remove weeds|by this time')]],
    ['CWFP: the minimum time after emergence the crop must stay weed-free.', [title('CWFP'), ...timeline, period, ['a', 'arrow', 200, 90, { len: 40, a: 90 }], word('p', 145, 135, 'Critical period'), word('q', 205, 58, 'Stay weed-free|up to this time')]],
    ['Control early, and keep the crop weed-free through the critical period.', [ground, title('Protect the crop'), ['c', 'plant', 90, 148, { s: 1.3, fruit: true }], ['c2', 'plant', 160, 148, { s: 1.3, fruit: true }], ['c3', 'plant', 230, 148, { s: 1.3, fruit: true }], ['ok', 'check', 285, 75, { s: 1.5 }]]],
  ],
};
