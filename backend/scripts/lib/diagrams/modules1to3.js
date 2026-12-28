/** Lesson diagrams of Modules 1 to 3. The words are those of the first diagrams. */
import { TONES, W } from './kit.js';
import { egg, insect, larva, pupa } from './plants.js';

const COUNTRIES = [
  ['India', '1,482,175,821'], ['China', '1,411,589,521'], ['U.S.A.', '349,883,490'], ['Indonesia', '288,880,014'], ['Pakistan', '260,859,259'],
  ['Nigeria', '244,491,296'], ['Brazil', '213,957,947'], ['Bangladesh', '178,707,468'], ['Russia', '142,852,082'], ['Ethiopia', '140,401,930'],
  ['Mexico', '133,483,551'], ['Japan', '122,199,090'], ['Egypt', '120,975,213'], ['Philippines', '118,121,572'], ['DR Congo', '118,010,702'],
  ['Vietnam', '102,460,615'], ['Iran', '93,621,849'], ['Turkey', '87,982,796'], ['Germany', '83,411,028'], ['Tanzania', 'no number in source'],
];

function countries(d) {
  d.title('Top 20 largest countries by population');
  const biggest = 1482175821;
  COUNTRIES.forEach(([name, people], index) => {
    const y = d.y + index * 25;
    const here = name === 'Philippines';
    if (here || index % 2 === 0) d.rect(8, y, W - 16, 25, { fill: here ? '#fff0b8' : '#f1f6f2' }, { r: 4 });
    const count = Number(people.replace(/,/g, ''));
    d.text(32, y + 17, index + 1, { anchor: 'end', fill: '#44565f' });
    d.text(42, y + 17, name, { anchor: 'start', size: 14, bold: here });
    if (count) d.rect(134, y + 8, Math.max(2, (count / biggest) * 70), 10, { fill: here ? '#c98500' : '#5a9e5d' }, { r: 2 });
    d.text(306, y + 17, people, { anchor: 'end', bold: Boolean(count), italic: !count });
  });
  d.y += COUNTRIES.length * 25 + 8;
}

function population(d) {
  d.title('World population');
  const past = [[200, 0.19], [400, 0.19], [600, 0.2], [800, 0.22], [1000, 0.275], [1200, 0.36], [1400, 0.36], [1500, 0.45], [1600, 0.5], [1700, 0.61], [1800, 0.98], [1850, 1.26], [1900, 1.65], [1930, 2.07], [1950, 2.5], [1960, 3.03], [1975, 4.07], [1987, 5], [2000, 6.15], [2011, 7], [2026, 8.3]];
  const next = [[2026, 8.3], [2050, 9.7], [2084, 10.3], [2100, 10.2]];
  const { px, py } = d.axes({ x: 40, y: d.y + 6, h: 220, w: 268, xr: [200, 2100], yr: [0, 11], xt: [500, 1000, 1500, 2000], yt: [0, 2, 4, 6, 8, 10], xl: 'Year', yl: 'Billions of people' });
  const at = (list) => list.map(([x, y]) => [px(x), py(y)]);
  d.plot(at(past), { stroke: '#1c65b8' }).plot(at(next), { stroke: '#d96500', dash: '5 5' });
  d.circle(px(1000), py(0.275), 4, '#1c65b8');
  d.text(px(1000), py(0.275) - 26, 'Year 1000:').text(px(1000), py(0.275) - 10, '275 million', { bold: true });
  d.circle(px(2026), py(8.3), 4.5, '#1c65b8');
  d.text(px(2026) - 10, py(8.3) + 1, 'Now: more than', { anchor: 'end' }).text(px(2026) - 10, py(8.3) + 17, '8 billion', { anchor: 'end', bold: true });
  d.legend([{ color: '#1c65b8', line: true, text: 'Past and present' }, { color: '#d96500', line: true, dash: '5 5', text: 'Future (projected)' }]);
}

/** Host on top, pathogen and environment at the base, disease in the middle. */
export function triangle(d, { host, pathogen, environment, middle, foot }) {
  d.y = d.block(W / 2, d.y, 300, host[0], { bold: true, size: 15, fill: TONES.green.ink });
  d.y = d.block(W / 2, d.y + 1, 300, host[1]) + 8;
  const top = d.y;
  const h = 190;
  d.el('path', { d: `M160 ${top}L268 ${top + h}L52 ${top + h}Z`, fill: '#d6ecd7', stroke: '#2f7d32', 'stroke-width': 3, 'stroke-linejoin': 'round' });
  for (const [x, y, color] of [[160, top, '#2f7d32'], [52, top + h, '#c62828'], [268, top + h, '#1c65b8']]) d.circle(x, y, 6, color);
  const y = d.block(W / 2, top + 98, 110, middle[0], { bold: true, size: 17, fill: TONES.green.ink });
  if (middle[1]) d.block(W / 2, y + 1, 140, middle[1]);
  const base = top + h + 12;
  const left = d.block(82, d.block(82, base, 146, pathogen[0], { bold: true, size: 15, fill: TONES.red.ink }) + 1, 146, pathogen[1]);
  const right = d.block(238, d.block(238, base, 146, environment[0], { bold: true, size: 15, fill: TONES.blue.ink }) + 1, 146, environment[1]);
  d.y = Math.max(left, right) + 8;
  if (foot) d.note(foot);
}

function causes(d) {
  d.title('Causes of disease');
  const cx = W / 2;
  const r = 154;
  const cy = d.y + r + 2;
  const inner = 62;
  d.el('path', { d: `M${cx} ${cy - r}A${r} ${r} 0 0 0 ${cx} ${cy + r}Z`, fill: '#2b5f9e' });
  d.el('path', { d: `M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}Z`, fill: '#3b7720' });
  d.circle(cx, cy, inner, '#ffffff');
  const side = (items, sign) => items.forEach(([value, dy, dx]) => {
    const lines = value.split('\n');
    lines.forEach((line, index) => d.text(cx + sign * dx, cy + dy + 5 + (index - (lines.length - 1) / 2) * 15, line, { bold: true, fill: '#ffffff' }));
  });
  side([['Mechanical\ninjury', -116, 46], ['Air\npollution', -76, 88], ['Drought', -38, 104], ['Nutrient/pH\nimbalance', 0, 108], ['Poor\ndrainage', 40, 102], ['Heat/frost', 77, 84], ['Chemical\ninjury', 114, 44]], -1);
  side([['Viruses', -118, 40], ['Bacteria', -80, 82], ['Fungi', -40, 104], ['Insects', 0, 108], ['Parasitic\nplants', 40, 102], ['Herbivores', 78, 82], ['Nematodes', 116, 44]], 1);
  const spin = (from, to) => {
    const at = (deg) => [cx + inner * Math.cos((deg * Math.PI) / 180), cy + inner * Math.sin((deg * Math.PI) / 180)];
    const [a, b, c] = [at(from), at(to), at(to - 6)];
    d.line([c, b], { stroke: '#f0a500', sw: 4, arrow: true, curve: `M${a[0]} ${a[1]}A${inner} ${inner} 0 0 1 ${b[0]} ${b[1]}` });
  };
  spin(195, 290); spin(-55, 62); spin(78, 168);
  d.text(cx + 14, cy - 26, 'Disease', { bold: true }).text(cx - 20, cy + 6, 'Disorder', { bold: true }).text(cx + 12, cy + 38, 'Damage', { bold: true });
  d.y = cy + r + 8;
  d.row([{ title: 'Abiotic', body: '(non-living)', tone: 'blue' }, { title: 'Biotic', body: '(living)', tone: 'green' }], { after: 8 });
}

function diseaseCycle(d) {
  d.title('Disease cycle');
  d.note('Secondary cycles repeat steps 1 to 6 within a season (polycyclic diseases).');
  d.y += 4;
  const boxes = d.cycle([
    { title: '1 Inoculation', body: 'inoculum lands on host', tone: 'green' },
    { title: '2 Penetration', body: 'direct, openings, wounds', tone: 'green' },
    { title: '3 Infection', body: 'parasitic relation established', tone: 'amber' },
    { title: '4 Colonization / incubation', body: 'symptoms appear', tone: 'amber' },
    { title: '5 Reproduction', body: 'spores, cells, particles formed', tone: 'red' },
    { title: '6 Dissemination', body: 'wind, water, insects, tools, seed', tone: 'red' },
  ], { left: 30 });
  const [first, , , , fifth] = boxes;
  const blue = '#1c65b8';
  d.y += 16;
  const y = d.y;
  const h = d.card(30, y, fifth.w, { title: 'Survival between seasons', body: 'residue, soil, seed, weeds', tone: 'blue' });
  d.line([[fifth.cx, fifth.bottom + 3], [fifth.cx, y - 3]], { arrow: true, dash: '5 4', stroke: blue });
  d.line([[27, y + h / 2], [12, y + h / 2], [12, first.cy], [27, first.cy]], { arrow: true, dash: '5 4', stroke: blue });
  d.block(238, y + 6, 140, 'Dashed line: primary inoculum for the next season', { fill: TONES.blue.ink });
  d.y = y + h + 8;
}

function metamorphosis(d) {
  const head = (letter, value, tone) => {
    d.y = d.block(10, d.y, 300, `${letter}  ${value}`, { bold: true, size: 15, fill: TONES[tone].ink, anchor: 'start' }) + 2;
  };
  const labels = (items, y, width) => Math.max(...items.map(([x, name, more]) => {
    const under = d.block(x, y, width, name, { bold: true });
    return more ? d.block(x, under + 1, width, more) : under;
  }));
  head('A', 'Incomplete (gradual) metamorphosis: 3 stages', 'green');
  let y = d.y + 26;
  egg(d, 40, y); insect(d, 158, y); insect(d, 266, y, { wings: true, color: '#fde3b8', edge: '#c98500' });
  d.line([[60, y], [112, y]], { arrow: true }); d.line([[186, y], [222, y]], { arrow: true });
  d.text(204, y - 8, 'molts', { italic: true });
  d.y = labels([[40, 'EGG'], [156, 'NYMPH', '(several instars) looks like a wingless adult'], [266, 'ADULT', 'winged, reproductive']], y + 26, 112) + 6;
  d.note('Examples: grasshoppers, planthoppers, leafhoppers, bugs, aphids, thrips, cockroaches, termites');
  d.y += 2;
  d.line([[10, d.y], [310, d.y]], { stroke: '#cfd8d3', sw: 1 });
  d.y += 10;
  head('B', 'Complete metamorphosis: 4 stages', 'red');
  y = d.y + 26;
  egg(d, 24, y); larva(d, 104, y); pupa(d, 190, y); insect(d, 280, y, { wings: true, color: '#fde3b8', edge: '#c98500' });
  d.line([[40, y], [70, y]], { arrow: true }); d.line([[136, y], [163, y]], { arrow: true }); d.line([[215, y], [238, y]], { arrow: true });
  d.y = labels([[24, 'EGG'], [104, 'LARVA', '(instars) caterpillar, grub, maggot'], [190, 'PUPA', 'non-feeding'], [276, 'ADULT']], y + 26, 92) + 6;
  d.note('Examples: moths and butterflies, beetles, flies, wasps, bees, ants');
}

function orders(d) {
  const [root] = d.row([{ title: 'Class INSECTA (Hexapoda)', tone: 'leaf' }], { x: 50, width: 220, after: 24 });
  const top = d.y;
  const columns = [
    [{ title: 'Gradual (incomplete) metamorphosis', tone: 'amber' }, [['Orthoptera', 'grasshoppers, locusts, crickets'], ['Hemiptera', 'bugs, planthoppers, aphids, scales'], ['Thysanoptera', 'thrips'], ['Blattodea', 'cockroaches, termites'], ['Dermaptera', 'earwigs'], ['Odonata', 'dragonflies (predators)', true]]],
    [{ title: 'Complete metamorphosis', tone: 'red' }, [['Lepidoptera', 'moths, butterflies'], ['Coleoptera', 'beetles, weevils'], ['Diptera', 'flies, midges, fruit flies'], ['Hymenoptera', 'wasps, bees, ants'], ['Neuroptera', 'lacewings (predators)', true]]],
  ];
  const w = 146;
  const headHeight = Math.max(...columns.map(([card]) => d.cardHeight(w, card)));
  let bottom = 0;
  columns.forEach(([card, list], index) => {
    const x = 8 + index * (w + 12);
    d.line([[root.cx, root.bottom], [root.cx, top - 12], [x + w / 2, top - 12], [x + w / 2, top]]);
    d.card(x, top, w, card, headHeight);
    let y = top + headHeight + 7;
    for (const [name, animals, good] of list) y += d.card(x, y, w, { title: name, body: animals, tone: good ? 'leaf' : 'white' }) + 6;
    bottom = Math.max(bottom, y);
  });
  d.y = bottom + 4;
  d.note('Green boxes: mainly beneficial orders. Hymenoptera also includes many parasitoid wasps. Coleoptera and Diptera also include predators and parasitoids.');
}

function enemies(d) {
  d.title('Natural enemies (the basis of biological control)');
  d.steps([
    { title: 'PREDATORS', body: 'kill and eat many prey during their lifetime', extra: 'lady beetles, lacewings, spiders, predatory mites, mirid bugs, ground beetles, birds, barn owls', tone: 'green' },
    { title: 'PARASITOIDS', body: 'immature stage develops in or on one host and kills it', extra: 'egg parasitoid wasps (Trichogramma), braconid wasps, tachinid flies', tone: 'amber' },
    { title: 'PATHOGENS', body: 'cause disease in the pest', extra: 'fungi (Metarhizium, Beauveria), bacteria (Bacillus thuringiensis), viruses (nudivirus, NPV), nematodes', tone: 'red' },
  ], { arrow: false, gap: 8 });
  d.title('Three ways to use them', { fill: TONES.blue.ink, size: 15 });
  d.steps([
    { title: 'CONSERVATION', body: 'protect what is already there: avoid broad-spectrum sprays, provide flowers or refuges', tone: 'blue' },
    { title: 'AUGMENTATION', body: 'rear and release more: periodic release of Trichogramma, fungi, etc.', tone: 'blue' },
    { title: 'CLASSICAL', body: "import a natural enemy from the pest's home range for long-term control", tone: 'blue' },
  ], { arrow: false, gap: 8 });
}

export default {
  'module-1/w02-fig1-world-population-top-20-countries.jpg': countries,
  'module-1/w02-fig2-world-population-past-present-future.png': population,
  'module-2/w03-fig1-disease-triangle.png': (d) => triangle(d, {
    host: ['HOST', 'susceptible plant, right growth stage'], pathogen: ['PATHOGEN', 'virulent, active, enough inoculum'], environment: ['ENVIRONMENT', 'temperature, moisture, soil, nutrition'], middle: ['DISEASE', 'occurs only where all three factors overlap'],
  }),
  'module-2/w04-fig1-causes-of-disease.jpg': causes,
  'module-2/w05-fig1-disease-cycle.png': diseaseCycle,
  'module-3/w08-fig1-metamorphosis.png': metamorphosis,
  'module-3/w09-fig1-insect-orders.png': orders,
  'module-3/w11-fig1-natural-enemies.png': enemies,
};
