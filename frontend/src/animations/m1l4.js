// Economic threshold and economic injury level.
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const axis = [['ax', 'box', 165, 172, { w: 270, h: 3, c: 'gray' }], ['xl', 'text', 165, 192, { t: 'Time', size: 11 }]];
const eil = [['eil', 'box', 165, 62, { w: 270, h: 3, c: 'red' }], ['eill', 'text', 70, 54, { t: 'EIL', bold: true, c: 'red', size: 11 }]];
const et = [['et', 'box', 165, 92, { w: 270, h: 3, c: 'orange' }], ['etl', 'text', 70, 86, { t: 'ET', bold: true, size: 11 }]];
const gep = [['gep', 'box', 165, 136, { w: 270, h: 2, c: 'blue' }], ['gepl', 'text', 70, 130, { t: 'GEP', size: 11 }]];
const bars = (heights) => heights.map((h, i) => [`b${i}`, 'bar', 110 + i * 40, 170, { h, c: h >= 80 ? 'orange' : 'green' }]);
export default {
  steps: [
    ['A pest is only a problem when it causes economic harm.', [title('Pest numbers over time'), ...axis, ...bars([20]), ['bug', 'beetle', 110, 130, { s: 0.8 }]]],
    ['GEP is the long term average pest density.', [title('The usual level'), ...axis, ...gep, ...bars([30, 40, 30])]],
    ['EIL is the lowest density that causes economic damage.', [title('Economic injury level (EIL)'), ...axis, ...gep, ...eil, ...bars([30, 40, 30])]],
    ['ET is set below the EIL, to give control time to work.', [title('Economic threshold (ET)'), ...axis, ...gep, ...eil, ...et, ...bars([30, 40, 55])]],
    ['When numbers reach the ET, control starts.', [title('Start control at the ET'), ...axis, ...gep, ...eil, ...et, ...bars([30, 40, 55, 80]), ['sp', 'sprayer', 270, 75]]],
    ['Control keeps the numbers from reaching the EIL.', [title('Damage is prevented'), ...axis, ...gep, ...eil, ...et, ...bars([30, 40, 55, 80, 35]), ['ok', 'check', 270, 100]]],
    ['Example: cost ₱1,800 ÷ (₱20 × 10 kg × 0.9) gives an EIL of 10 caterpillars per square meter.', [title('EIL = C ÷ (V × I × D × K)'), ['co', 'coin', 60, 70, { s: 1.6 }], ['cat', 'caterpillar', 260, 70, { s: 1.4 }], ['e1', 'text', 160, 105, { t: '₱1,800 ÷ (₱20 × 10 × 0.9)', size: 15 }], ['e2', 'text', 160, 135, { t: '= 1,800 ÷ 180', size: 15 }], ['e3', 'text', 160, 170, { t: 'EIL = 10 per m²', size: 18, bold: true }]]],
  ],
};
