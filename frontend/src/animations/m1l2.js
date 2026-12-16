// The role of crop protection.
const ground = ['g', 'soil', 160, 186, { h: 24 }];
const title = (t) => ['t', 'text', 160, 24, { t, bold: true }];
const crops = (sick = {}) => [0, 1, 2, 3].map((i) => [`c${i}`, 'plant', 60 + i * 50, 152, sick]);
const tool = (i, name, label, x) => [[`i${i}`, name, x, 86], [`l${i}`, 'text', x, 122, { t: label, size: 11 }]];
export default {
  steps: [
    ['Farmers grow crops in the field to get food.', [ground, title('A crop in the field'), ['s', 'sun', 280, 50], ...crops()]],
    ['Pests and diseases can stop the crop from doing well.', [ground, title('Pests and diseases arrive'), ['s', 'sun', 280, 50], ...crops({ spots: true, holes: true }), ['b', 'beetle', 90, 100], ['f', 'fungus', 165, 105], ['r', 'rat', 250, 160]]],
    ['Crop protection keeps pests from holding back the crop.', [ground, title('Crop protection'), ...crops(), ['sh', 'shield', 135, 85, { s: 2 }], ['b', 'beetle', 30, 70], ['f', 'fungus', 290, 80], ['x1', 'cross', 48, 56], ['x2', 'cross', 272, 62]]],
    ['It uses many strategies, such as cultural, biological, physical and chemical, combined in IPM.', [title('Strategies, combined in IPM'), ...tool(0, 'calendar', 'Cultural', 34), ...tool(1, 'ladybug', 'Biological', 97), ...tool(2, 'sprayer', 'Chemical', 160), ...tool(3, 'glass', 'Monitoring', 223), ...tool(4, 'plant', 'Resistant|variety', 286), ['ipm', 'box', 160, 166, { w: 130, c: 'light' }], ['ipmt', 'text', 160, 171, { t: 'IPM', bold: true }]]],
    ['It safeguards yield and protects quality and safety.', [ground, title('More and better food'), ...crops({ fruit: true }), ['ok', 'check', 290, 80, { s: 1.6 }]]],
    ['After harvest, it guards stored food from insects, rodents and moulds.', [ground, title('Protection after harvest'), ['h', 'house', 70, 148, { s: 1.6 }], ['k1', 'sack', 145, 155], ['k2', 'sack', 180, 155], ['sh', 'shield', 162, 100, { s: 1.5 }], ['r', 'rat', 275, 160], ['b', 'beetle', 250, 100], ['x1', 'cross', 290, 135], ['x2', 'cross', 270, 82]]],
    ['More food reaches people, and prices and incomes are more stable.', [ground, title('Food reaches people'), ['k1', 'sack', 50, 155], ['a', 'arrow', 100, 140], ['bo', 'bowl', 150, 155], ['p0', 'person', 205, 150], ['p1', 'person', 240, 150, { c: 'orange' }], ['co', 'coin', 285, 120, { s: 1.5 }]]],
  ],
};
