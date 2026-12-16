// The disease triangle.
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const side = (key, x, y, w, r) => [key, 'box', x, y, { w, h: 4, r, c: 'gray' }];
const host = [['h', 'plant', 160, 68, { s: 1.1 }], ['hl', 'text', 222, 66, { t: 'Host' }]];
const pathogen = [['p', 'fungus', 70, 150, { s: 1.6 }], ['pl', 'text', 70, 188, { t: 'Pathogen' }]];
const env = [['e', 'cloud', 250, 146], ['ed', 'drop', 250, 167, { s: 0.8 }], ['el', 'text', 250, 188, { t: 'Environment' }]];
const sides = [side('s1', 112, 115, 80, 126), side('s2', 208, 115, 80, 54), side('s3', 160, 162, 80, 0)];
export default {
  steps: [
    ['A host: a plant that is susceptible, at a stage the pathogen can attack.', [title('Host'), ...host]],
    ['A pathogen: a living organism, virulent, with enough inoculum.', [title('Pathogen'), ...host, ...pathogen]],
    ['A favorable environment, for example warm, wet weather.', [title('Environment'), ...host, ...pathogen, ...env]],
    ['Only when all three are present together does disease occur.', [title('The disease triangle'), ...host, ...pathogen, ...env, ...sides, ['d', 'alert', 160, 130, { s: 1.4 }], ['dl', 'text', 160, 158, { t: 'Disease' }]]],
    ['Remove any one side, and disease is reduced or stops.', [title('Take one away'), ...host, ...env, ...sides, ['p', 'fungus', 40, 180, { s: 1, o: 0.3 }], ['x', 'cross', 70, 160, { s: 1.5 }], ['ok', 'check', 160, 130, { s: 1.4 }], ['dl', 'text', 160, 158, { t: 'Less disease' }]]],
    ['The pathogen is the cause. The disease is what happens to the plant.', [title('Not the same thing'), ['p', 'fungus', 75, 105, { s: 2.4 }], ['pl', 'text', 75, 160, { t: 'Pathogen:|the organism' }], ['a', 'arrow', 160, 105, { len: 50 }], ['h', 'plant', 245, 110, { s: 1.8, c: 'yellow', spots: true }], ['hl', 'text', 245, 160, { t: 'Disease:|in the plant' }]]],
  ],
};
