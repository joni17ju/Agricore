// Four considerations when planning pest management.
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
const FOUR = [['bowl', 'Consumer'], ['globe', 'Environment'], ['shield', 'Safety'], ['coin', 'Profit']];
const row = (active) => FOUR.flatMap(([name, label], i) => [[`i${i}`, name, 50 + i * 74, 62, { s: i === active ? 1.3 : 0.8 }], word(`n${i}`, 50 + i * 74, 98, label)]);
export default {
  steps: [
    ['A plan should consider the consumer, the environment, safety and profit.', [title('Four considerations'), ...row(-1)]],
    ['Consumer: follow the label so residues stay below the legal limit.', [title('1. Consumer'), ...row(0), ['a', 'book', 80, 150, { s: 1.6 }], ['b', 'bowl', 170, 150, { s: 1.4 }], ['c', 'check', 230, 140, { s: 1.4 }]]],
    ['Environment: protect natural enemies, pollinators and water; avoid resistance.', [title('2. Environment'), ...row(1), ['a', 'ladybug', 70, 145, { s: 1.2 }], ['b', 'wasp', 140, 145, { s: 1.2 }], ['c', 'water', 235, 160, { w: 100, h: 22 }]]],
    ['Safety: read the label and wear protective equipment when spraying.', [title('3. Safety'), ...row(2), ['a', 'person', 120, 160, { s: 1.6 }], ['b', 'sprayer', 165, 160, { s: 1.4 }], ['c', 'shield', 225, 150, { s: 1.4 }]]],
    ['Profit: partial budgeting compares only the items that change.', [title('4. Profit'), ...row(3), ['a', 'box', 90, 155, { w: 130, h: 52, c: 'light' }], word('at', 90, 150, 'Added revenue|and saved cost'), ['b', 'box', 235, 155, { w: 130, h: 52, c: 'cream' }], word('bt', 235, 150, 'Added cost and|lost revenue')]],
    ['Weigh all four together before choosing the plan.', [title('Put them together'), ...row(-1), ['c', 'check', 160, 150, { s: 3 }]]],
  ],
};
