/** Lesson diagrams of Module 5 (diagnosis and integrated pest management). */
import { INK, TONES, range } from './kit.js';
import { triangle } from './modules1to3.js';

function diagnosis(d) {
  d.steps([
    { title: '1  Know what is normal', body: 'Identify the crop, variety, growth stage', tone: 'green' },
    { title: '2  Look closely at the plants and the field', body: 'Which parts? How many? What pattern?', tone: 'green' },
    { title: '3  Collect field history', body: 'Planting date, inputs, weather, pesticide use', tone: 'blue' },
    { title: '4  Separate living (biotic) from non-living (abiotic) causes', body: 'Pattern: random/spreading vs uniform/geometric', tone: 'amber' },
    { title: '5  Find symptoms AND signs', body: 'Hand lens, dissect stems/roots, look for insects and frass', tone: 'amber' },
    { title: '6  Identify the cause', body: 'Keys, references, specialist, laboratory tests', tone: 'orange' },
    { title: '7  Confirm and record', body: 'Re-check; photos; sample labelled and submitted', tone: 'red' },
  ]);
}

function factors(d) {
  const w = 138;
  const cards = [
    [{ title: 'HOST CROP', body: 'variety, resistance, age, vigor, density', tone: 'green' }, { title: 'THE PEST', body: 'species, numbers, movement, resistance', tone: 'red' }],
    [{ title: 'NATURAL ENEMIES', body: 'predators, parasitoids, pathogens', tone: 'blue' }, { title: 'WEATHER', body: 'rain, humidity, temperature, wind', tone: 'amber' }],
    [{ title: 'SOIL AND NUTRITION', body: 'texture, drainage, fertility, excess N', tone: 'orange' }, { title: 'CROP MANAGEMENT', body: 'planting date, rotation, weeding, irrigation', tone: 'green' }],
  ];
  const top = d.y + 20;
  for (const pair of cards) {
    const [a, b] = d.row(pair, { gap: 304 - 2 * w, after: 10 });
    d.line([[a.right + 2, a.cy], [156, a.cy]], { arrow: true }).line([[b.x - 2, b.cy], [164, b.cy]], { arrow: true });
  }
  const cy = d.y + 60;
  d.line([[160, top], [160, cy - 50]], { stroke: '#c62828', sw: 3, arrow: true });
  d.circle(160, cy, 46, '#ffe1e2', '#c62828', 3);
  d.text(160, cy - 3, 'PEST', { bold: true, size: 16, fill: TONES.red.ink }).text(160, cy + 16, 'PROBLEM', { bold: true, size: 16, fill: TONES.red.ink });
  d.y = cy + 58;
  d.row([{ title: 'HUMAN DECISIONS', body: '(pesticides, inputs, hygiene) affect every factor above', tone: 'grey' }], { after: 8 });
}

function decisions(d) {
  d.title('IPM decision cycle');
  d.cycle([
    { title: '1 IDENTIFY', body: 'pests, hosts, natural enemies', tone: 'green' },
    { title: '2 MONITOR', body: 'scout and sample regularly', tone: 'blue' },
    { title: '3 SET / CHECK', body: 'action threshold', tone: 'amber' },
    { title: '4 CHOOSE TACTICS', body: 'least risk first', tone: 'orange' },
    { title: '5 EVALUATE AND RECORD', body: 'what worked', tone: 'red' },
  ]);
}

function threshold(d) {
  d.note('Illustrative (hypothetical) population curve');
  const { px, py } = d.axes({ x: 42, w: 268, y: d.y + 4, h: 250, xr: [0, 10], yr: [0, 26], xt: [0, 2, 4, 6, 8, 10], yt: [0, 5, 10, 15, 20, 25], xl: 'Time (days / crop growth stage)', yl: 'Pest density (e.g. insects per plant)' });
  const grow = (t) => 1.3 + 22.4 / (1 + Math.exp(-(t - 6.05) * 0.99));
  d.line([[px(0), py(20)], [px(10), py(20)]], { stroke: '#c62828', dash: '7 5', sw: 2 });
  d.line([[px(0), py(15)], [px(10), py(15)]], { stroke: '#d96500', dash: '7 5', sw: 2 });
  d.plot(range(0, 10, 60).map((t) => [px(t), py(grow(t))]), { stroke: '#c62828' });
  d.plot([...range(6.5, 8, 14).map((t) => [px(t), py(15 * Math.exp(-(t - 6.5) * 1.07))]), [px(10), py(3)]], { stroke: '#2f7d32' });
  d.circle(px(6.5), py(15), 6, '#d96500', '#ffffff');
  d.text(px(0) + 6, py(20) - 7, 'EIL', { bold: true, size: 15, anchor: 'start', fill: TONES.red.ink }).text(px(0) + 6, py(15) - 7, 'ET: act now', { bold: true, size: 15, anchor: 'start', fill: TONES.orange.ink });
  d.text(px(2.6), py(9.6), 'Action taken here');
  d.line([[px(3.6), py(10.9)], [px(6.2), py(14.3)]], { arrow: true });
  d.legend([
    { color: '#c62828', line: true, dash: '7 5', text: 'EIL: damage equals cost of control' },
    { color: '#d96500', line: true, dash: '7 5', text: 'ET (action threshold): act now' },
    { color: '#c62828', line: true, text: 'Pest population, no action' },
    { color: '#2f7d32', line: true, text: 'Pest population, after control' },
  ]);
}

function pyramid(d) {
  const tiers = [['CHEMICAL', '(last resort)', 'red', 66], ['NON-CHEMICAL CONTROL', 'cultural, mechanical/physical, biological', 'amber', 106], ['MONITORING AND IDENTIFICATION', 'scouting, traps, records, action thresholds', 'blue', 88], ['PREVENTION', 'healthy crop, resistant varieties, clean seed, sanitation, rotation', 'green', 76]];
  d.block(142, d.y, 270, 'selective products, correct dose and timing', { italic: true, fill: TONES.red.ink });
  d.y += 24;
  const top = d.y;
  const total = tiers.reduce((sum, tier) => sum + tier[3], 0);
  const half = (y) => 54 + ((y - top) / total) * 82;
  const cx = 144;
  for (const [title, body, tone, h] of tiers) {
    const { fill, stroke, ink } = TONES[tone];
    d.el('path', { d: `M${cx - half(d.y)} ${d.y}H${cx + half(d.y)}L${cx + half(d.y + h - 3)} ${d.y + h - 3}H${cx - half(d.y + h - 3)}Z`, fill, stroke, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    const width = 2 * half(d.y + 14) - 8;
    const under = d.block(cx, d.y + 8, width, title, { bold: true, fill: ink });
    d.block(cx, under + 1, width + 8, body, { fill: INK });
    d.y += h;
  }
  d.line([[292, d.y - 6], [292, top + 4]], { arrow: true, sw: 2.4 });
  d.text(311, (top + d.y) / 2, 'increasing intervention', { rotate: -90 });
  d.y += 8;
}

function treadmill(d) {
  d.title('The pesticide treadmill', { fill: TONES.red.ink });
  d.cycle([
    { body: 'Pest problem appears: spray broad-spectrum insecticide', tone: 'orange' },
    { body: 'Pests AND natural enemies are killed', tone: 'red' },
    { body: 'Survivors resist, pest rebounds (resurgence), minor pests turn major', tone: 'red' },
    { body: 'Sprays become more frequent, costlier and riskier', tone: 'amber' },
    { body: 'Higher costs, residues, health and environment problems', tone: 'grey' },
  ]);
}

function milestones(d) {
  d.title('Milestones in pest management');
  const items = [['1940s', 'DDT and the modern insecticide era begins', 'orange'], ['1959', '"Integrated control" concept published (Stern et al.)', 'green'], ['1962', 'Silent Spring published', 'red'], ['1967', 'FAO panel on integrated pest control formed', 'blue'], ['1978', 'Philippines (DA-BPI) introduces IPM to farmers', 'green'], ['1986', 'IPM adopted as core of Philippine crop protection policy', 'blue'], ['1993', 'National IPM Programme (KASAKALIKASAN) revitalized', 'orange']];
  const top = d.y;
  d.parts.push('');
  const slot = d.parts.length - 1;
  let last = top;
  for (const [year, body, tone] of items) {
    const h = Math.max(40, d.cardHeight(224, { body }));
    d.card(88, d.y, 224, { body, tone }, h);
    last = d.y + h / 2;
    d.text(54, last + 5.5, year, { bold: true, size: 16, fill: TONES[tone].ink, anchor: 'end' });
    d.circle(70, last, 6.5, TONES[tone].stroke, '#ffffff', 2);
    d.y += h + 10;
  }
  d.parts[slot] = `<path d="M70 ${top + 4}V${(last + 16).toFixed(1)}" stroke="#44565f" stroke-width="4" stroke-linecap="round"/>`;
}

function considerations(d) {
  const top = d.y;
  d.el('path', { d: `M160 ${top}L314 ${top + 74}H6Z`, fill: '#c7e6c9', stroke: '#2f7d32', 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
  d.text(160, top + 44, 'SOUND PEST', { bold: true, size: 14, fill: TONES.green.ink }).text(160, top + 62, 'MANAGEMENT PROGRAM', { bold: true, size: 14, fill: TONES.green.ink });
  d.y = top + 84;
  d.row([{ title: 'CONSUMER', body: 'safe, good-quality produce; residues within limits (MRL); PHI observed', tone: 'blue' }, { title: 'ENVIRONMENT', body: 'natural enemies, pollinators, water, soil and biodiversity protected', tone: 'green' }], { after: 10 });
  d.row([{ title: 'OPERATOR SAFETY', body: 'label followed, PPE, safe storage, disposal and first aid known', tone: 'orange' }, { title: 'PROFITABILITY', body: 'net return, not just yield; cost-effective tactics; records kept', tone: 'amber' }], { after: 10 });
  d.row([{ title: 'Foundation', body: 'correct diagnosis, monitoring and thresholds (Week 16)', tone: 'grey' }], { after: 8 });
}

function safeUse(d) {
  d.steps([
    { title: '1  CHOOSE AND READ', body: 'Registered product from a registered outlet; read the whole label first', tone: 'blue' },
    { title: '2  PROTECT', body: 'Wear PPE: hat, goggles or face shield, mask, gloves, long sleeves, trousers, boots', tone: 'orange' },
    { title: '3  MIX AND CALIBRATE', body: 'Correct dose and water volume; no cocktailing; clean, working sprayer', tone: 'amber' },
    { title: '4  APPLY', body: 'Suitable weather; avoid drift and water sources; no eating or smoking', tone: 'green' },
    { title: '5  WAIT', body: 'Observe the re-entry period and the pre-harvest interval (PHI)', tone: 'red' },
    { title: '6  CLEAN AND RECORD', body: 'Triple-rinse and dispose of containers; store locked; record the application', tone: 'grey' },
  ]);
}

function budget(d) {
  d.text(81, d.y + 14, 'BENEFITS (+)', { bold: true, size: 16, fill: TONES.green.ink }).text(239, d.y + 14, 'COSTS (-)', { bold: true, size: 16, fill: TONES.red.ink });
  d.y += 26;
  d.row([{ title: 'ADDED RETURNS', body: 'higher yield, better price, less produce lost', tone: 'green' }, { title: 'ADDED COSTS', body: 'biocontrol inputs, traps, scouting labor, new equipment', tone: 'red' }], { after: 10 });
  d.row([{ title: 'REDUCED COSTS', body: 'fewer sprays, less insecticide, fuel and labor', tone: 'green' }, { title: 'REDUCED RETURNS', body: 'any yield or price loss from the new practice', tone: 'red' }], { after: 10 });
  d.row([{ title: 'Net change =', body: '(added returns + reduced costs)\n- (added costs + reduced returns)', tone: 'amber' }], { after: 8 });
}

export default {
  'module-5/w16-fig1-seven-step-diagnosis.png': diagnosis,
  'module-5/w16-fig2-disease-triangle.png': (d) => triangle(d, {
    host: ['SUSCEPTIBLE HOST', 'variety, age, vigor, growth stage'], pathogen: ['PATHOGEN', 'fungi, bacteria, viruses, nematodes'], environment: ['FAVORABLE ENVIRONMENT', 'moisture, temperature, soil, nutrition'], middle: ['PLANT DISEASE'], foot: 'Disease occurs only when all three are present together',
  }),
  'module-5/w16-fig3-component-factors.png': factors,
  'module-5/w16-fig4-ipm-decision-cycle.png': decisions,
  'module-5/w16-fig5-eil-and-threshold.png': threshold,
  'module-5/w16-fig6-ipm-tactics-pyramid.png': pyramid,
  'module-5/w17-fig1-pesticide-treadmill.png': treadmill,
  'module-5/w17-fig2-pest-management-milestones.png': milestones,
  'module-5/w17-fig4-four-considerations.png': considerations,
  'module-5/w17-fig5-safe-pesticide-use.png': safeUse,
  'module-5/w17-fig6-partial-budget.png': budget,
};
