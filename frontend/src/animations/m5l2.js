// The IPM decision cycle.
const title = (t) => ['t', 'text', 160, 20, { t, bold: true }];
const NODES = [['Identify', 160, 52], ['Monitor', 248, 96], ['Threshold', 214, 168], ['Tactics', 106, 168], ['Evaluate', 72, 96]];
const ring = (active) => [['cy', 'cycle', 160, 112, { r: 60 }], ...NODES.flatMap(([name, x, y], i) => [[`b${i}`, 'box', x, y, { w: 78, h: 30, c: i === active ? 'yellow' : 'white' }], [`l${i}`, 'text', x, y + 4, { t: name, size: 12, bold: i === active }]])];
const center = (name, s = 1.4) => ['mid', name, 160, 112, { s }];
export default {
  steps: [
    ['The goal is to keep pests at an acceptable level, not to reach zero.', [title('The IPM decision cycle'), ...ring(-1), center('shield')]],
    ['1. Identify the pest, the host and the helpful organisms.', [title('1. Identify'), ...ring(0), center('glass')]],
    ['2. Monitor: scout fields on a schedule, use traps and record counts.', [title('2. Monitor'), ...ring(1), center('calendar')]],
    ['3. Compare the pest level with the action threshold.', [title('3. Check the threshold'), ...ring(2), center('beetle')]],
    ['4. Choose tactics: the least risky effective option first.', [title('4. Choose tactics'), ...ring(3), center('ladybug')]],
    ['5. Evaluate the result. Prevention runs through the whole cycle.', [title('5. Evaluate'), ...ring(4), center('check', 2)]],
  ],
};
