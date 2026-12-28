/** Lesson diagrams of Module 4 (weeds and invasive species). */
import { INK, TONES, W, range } from './kit.js';
import { bulb, leafy, rhizome, soil, stolon, tubers, tuft } from './plants.js';

const ORANGE = '#d96500';

function place(d) {
  d.title('A weed is defined by where it grows, not by what species it is', { fill: INK, size: 15 });
  const field = (name, crop, weed, draw) => {
    d.text(W / 2, d.y + 14, name, { bold: true, size: 15, fill: TONES.blue.ink });
    d.text(12, d.y + 36, crop, { bold: true, fill: TONES.green.ink, anchor: 'start' });
    d.text(308, d.y + 36, weed, { bold: true, fill: TONES.orange.ink, anchor: 'end' });
    const ground = d.y + 122;
    soil(d, 8, ground, W - 16, 22);
    draw(ground);
    d.line([[230, d.y + 42], [218, ground - 64]], { stroke: ORANGE, arrow: true });
    d.y = ground + 34;
  };
  field('A. Mungbean field', 'Mungbean = crop', 'Volunteer rice = WEED here', (ground) => {
    for (const x of [30, 72, 114, 156, 260, 296]) leafy(d, x, ground, { h: 48 });
    tuft(d, 212, ground, { h: 62, color: ORANGE });
  });
  field('B. Rice field', 'Rice = crop', 'Broadleaf plant = WEED here', (ground) => {
    for (const x of [36, 86, 136, 280]) tuft(d, x, ground, { h: 62 });
    tuft(d, 176, ground, { h: 58, spread: 18 });
    leafy(d, 216, ground, { h: 50, color: ORANGE, leaf: '#ffc27a' });
  });
}

function propagules(d) {
  d.title('Vegetative propagules of creeping perennial weeds', { size: 15 });
  const w = 146;
  const items = [['Rhizome', 'underground stem', rhizome], ['Stolon', 'runner above ground', stolon], ['Tuber chain', 'tubers connected by rhizomes (e.g. purple nutsedge)', tubers], ['Bulb', 'underground storage organ', bulb]];
  for (const pair of [items.slice(0, 2), items.slice(2)]) {
    const bottoms = pair.map(([name, body, draw], index) => {
      const x = 8 + index * (w + 12);
      d.text(x + w / 2, d.y + 14, name, { bold: true, size: 15, fill: TONES.blue.ink });
      draw(d, x, d.y + 72, w);
      return d.block(x + w / 2, d.y + 134, w, body);
    });
    d.y = Math.max(...bottoms) + 10;
  }
}

function pestGroups(d) {
  const top = d.y;
  d.card(100, top, 120, { title: 'WEEDS', tone: 'orange' }, 38);
  d.circle(160, top + 116, 40, '#2f7d32', '#1d5a21');
  d.text(160, top + 121, 'CROP', { bold: true, size: 16, fill: '#ffffff' });
  d.card(8, top + 90, 86, { body: 'Insects and mites', tone: 'grey' }, 52);
  d.card(226, top + 90, 86, { body: 'Birds, rodents (vertebrates)', tone: 'grey' }, 62);
  d.card(92, top + 194, 136, { body: 'Plant pathogens', tone: 'grey' }, 34);
  d.line([[160, top + 41], [160, top + 73]], { stroke: ORANGE, sw: 3, arrow: true });
  d.line([[97, top + 116], [117, top + 116]], { arrow: true });
  d.line([[223, top + 116], [203, top + 116]], { arrow: true });
  d.line([[160, top + 191], [160, top + 159]], { arrow: true });
  d.y = top + 236;
  d.note('Major pest groups (Week 13 focuses on weeds)');
  const start = d.y + 4;
  d.parts.push('');
  const slot = d.parts.length - 1;
  d.y = d.block(W / 2, start + 10, 280, 'How weeds injure crops', { bold: true, size: 15, fill: TONES.orange.ink }) + 6;
  for (const line of ['Compete for LIGHT, WATER, NUTRIENTS and SPACE', 'Release chemicals that harm crops (allelopathy)', 'Shelter insects, pathogens, nematodes (alternate hosts)', 'Contaminate harvested grain and seed; raise harvesting and labour cost', 'Clog irrigation canals and drainage (aquatic weeds)']) {
    d.circle(26, d.y + 8, 5, ORANGE);
    d.y = d.block(40, d.y, 262, line, { anchor: 'start' }) + 7;
  }
  d.parts[slot] = `<rect x="8" y="${start}" width="304" height="${(d.y - start + 4).toFixed(1)}" rx="8" fill="#fff7e2" stroke="${ORANGE}" stroke-width="1.8"/>`;
  d.y += 14;
}

function quadrats(d) {
  d.title('Field sampling plan');
  const top = d.y;
  d.rect(8, top, 304, 250, { fill: '#eef6ea', stroke: '#2f7d32' }, { sw: 3, r: 4 });
  const spots = [[52, 48], [106, 198], [160, 100], [214, 204], [268, 54]].map(([x, y]) => [x, top + y]);
  d.line(spots, { dash: '6 5' });
  spots.forEach(([x, y], index) => { d.rect(x - 21, y - 21, 42, 42, { fill: '#ffffff', stroke: ORANGE }, { r: 2, sw: 3 }); d.text(x, y + 6, `Q${index + 1}`, { bold: true, size: 17, fill: TONES.orange.ink }); });
  d.y = top + 260;
  d.note('W-pattern: five 1 m x 1 m quadrats placed along a zigzag path (avoid field borders)');
}

function classes(d) {
  d.title('Common ways of classifying weeds', { size: 15 });
  d.row([{ title: 'WEED CLASSIFICATION', tone: 'forest' }], { x: 60, width: 200, after: 12 });
  const groups = [['By life cycle', ['Annual', 'Biennial', 'Perennial']], ['By morphology (botanical group)', ['Grasses (Poaceae)', 'Sedges (Cyperaceae)', 'Broadleaves']], ['By habitat', ['Upland / dryland', 'Lowland / rice paddy', 'Aquatic']], ['By growth habit / origin', ['Erect / prostrate / climbing', 'Native vs. introduced']]];
  for (const pair of [groups.slice(0, 2), groups.slice(2)]) {
    const boxes = d.row(pair.map(([title]) => ({ title, tone: 'amber' })), { after: 0 });
    const ends = pair.map(([, list], index) => {
      let y = boxes[index].bottom + 6;
      for (const body of list) y += d.card(boxes[index].x + 8, y, boxes[index].w - 8, { body, tone: 'green' }) + 5;
      d.line([[boxes[index].x + 2, boxes[index].bottom + 2], [boxes[index].x + 2, y - 8]], { stroke: '#2f7d32', sw: 2.4 });
      return y;
    });
    d.y = Math.max(...ends) + 10;
  }
}

function lifeCycles(d) {
  d.title('Idealised weed life cycles', { size: 15 });
  d.note('Timing varies with species and season.');
  const color = { seedling: '#a5d6a7', vegetative: '#2f7d32', bolting: '#15461a', seeds: '#f5a623', regrowth: '#8d6e63' };
  const px = (month) => 14 + month * 8.1;
  const rows = [
    ['ANNUAL', 'Grows, sets seed, then dies', [['seedling', 0, 2], ['vegetative', 2, 6], ['seeds', 6, 9]], true],
    ['BIENNIAL', 'Rosette in year 1, bolts in year 2, sets seed, then dies', [['seedling', 0, 3], ['vegetative', 3, 12], ['bolting', 12, 18], ['seeds', 18, 21]], true],
    ['PERENNIAL', 'Regrows from rhizome, tuber or crown for many years', [['seedling', 0, 3], ['vegetative', 3, 9], ['seeds', 9, 12], ['regrowth', 12, 20], ['seeds', 20, 23], ['regrowth', 23, 36]], false],
  ];
  for (const [name, body, bars, dies] of rows) {
    d.text(14, d.y + 14, name, { bold: true, size: 14, anchor: 'start' });
    d.y = d.block(14, d.y + 18, 292, body, { anchor: 'start' }) + 3;
    for (const [kind, from, to] of bars) d.rect(px(from), d.y, px(to) - px(from), 26, { fill: color[kind], stroke: '#ffffff' }, { r: 2, sw: 1 });
    const end = px(bars.at(-1)[2]);
    if (dies) d.text(end + 8, d.y + 18, 'dies', { bold: true, anchor: 'start', fill: TONES.red.ink });
    else d.text(px(29.5), d.y + 18, 'continues', { fill: '#ffffff', bold: true });
    d.y += 38;
  }
  d.line([[px(0), d.y], [px(36), d.y]], { sw: 1.5 });
  for (const month of [0, 6, 12, 18, 24, 30, 36]) { d.line([[px(month), d.y], [px(month), d.y + 4]], { sw: 1.5 }); d.text(px(month), d.y + 18, month); }
  d.y += 24;
  d.note('Months from germination', { italic: false });
  d.legend([{ color: color.seedling, text: 'Seedling' }, { color: color.vegetative, text: 'Vegetative (rosette in a biennial)' }, { color: color.bolting, text: 'Bolting' }, { color: color.seeds, text: 'Seed set' }, { color: color.regrowth, text: 'Regrowth from rhizome, tuber or crown' }]);
}

function threeGroups(d) {
  d.title('Grasses, sedges and broadleaf weeds');
  const pale = '#dcedc8';
  const green = '#2f7d32';
  const grass = [
    (x, y) => { d.circle(x, y, 30, pale, green, 2.4); d.circle(x, y, 17, '#ffffff', green, 1.5); },
    (x, y) => { d.el('path', { d: `M${x} ${y - 30}L${x + 34} ${y + 27}L${x - 34} ${y + 27}Z`, fill: pale, stroke: green, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }); },
    (x, y) => { d.circle(x, y, 30, pale, green, 2.4); for (let i = 0; i < 8; i += 1) d.circle(x + 20 * Math.cos((i * Math.PI) / 4), y + 20 * Math.sin((i * Math.PI) / 4), 3.6, green); },
  ];
  const blade = (x, y, veins) => {
    d.el('path', { d: `M${x - 60} ${y - 9}Q${x} ${y - 9} ${x + 62} ${y}Q${x} ${y + 9} ${x - 60} ${y + 9}Z`, fill: pale, stroke: green, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    for (const dy of veins) d.line([[x - 58, y + dy], [x + 50, y]], { stroke: green, sw: 1 });
  };
  const wide = (x, y) => {
    d.el('path', { d: `M${x - 54} ${y}Q${x - 24} ${y - 34} ${x + 16} ${y - 27}Q${x + 44} ${y - 18} ${x + 58} ${y}Q${x + 44} ${y + 18} ${x + 16} ${y + 27}Q${x - 24} ${y + 34} ${x - 54} ${y}Z`, fill: pale, stroke: green, 'stroke-width': 2 });
    d.line([[x - 64, y], [x + 54, y]], { stroke: green, sw: 2 });
    for (const dx of [-32, -8, 16]) for (const s of [-1, 1]) { d.line([[x + dx, y], [x + dx + 18, y + s * 20]], { stroke: green, sw: 1.2 }); d.line([[x + dx + 9, y + s * 10], [x + dx + 22, y + s * 9]], { stroke: green, sw: 0.9 }); }
  };
  const rows = [
    ['GRASS', 'Stem: round, usually hollow (solid nodes)', 'Leaf: long, narrow blade; parallel veins; 1 cotyledon', (x, y) => blade(x, y, [-5, 0, 5])],
    ['SEDGE', 'Stem: triangular, solid ("sedges have edges")', 'Leaf: 3-ranked, no clear sheath/blade division; parallel veins; 1 cotyledon', (x, y) => blade(x, y, [-4, 4])],
    ['BROADLEAF', 'Stem: round or ribbed, solid; vascular bundles in a ring', 'Leaf: wide blade; netted veins; 2 cotyledons', wide],
  ];
  rows.forEach(([name, stem, leaf, drawLeaf], index) => {
    const top = d.y;
    d.parts.push('');
    const slot = d.parts.length - 1;
    d.text(W / 2, top + 19, name, { bold: true, size: 15, fill: TONES.green.ink });
    grass[index](82, top + 60);
    drawLeaf(236, top + 60);
    const bottom = Math.max(d.block(82, top + 96, 134, stem), d.block(236, top + 96, 140, leaf)) + 8;
    d.parts[slot] = `<rect x="8" y="${top}" width="304" height="${(bottom - top).toFixed(1)}" rx="8" fill="#f8fbf6" stroke="#9cc49e" stroke-width="1.4"/>`;
    d.y = bottom + 10;
  });
}

function structures(d) {
  d.title('Vegetative reproductive structures of perennial weeds', { size: 15 });
  for (const [name, body, extra, draw] of [
    ['RHIZOME', 'underground horizontal stem', 'e.g. Imperata cylindrica', rhizome],
    ['STOLON', 'aboveground creeping stem, roots at nodes', 'e.g. Cynodon dactylon', stolon],
    ['TUBERS / NUTLETS', 'storage organs on rhizomes', 'e.g. Cyperus rotundus', tubers],
  ]) {
    draw(d, 8, d.y + 50, W - 16);
    d.text(16, d.y + 100, 'soil', { anchor: 'start', fill: TONES.brown.ink });
    d.y = d.block(W / 2, d.y + 110, 300, name, { bold: true, size: 14, fill: TONES.green.ink });
    d.y = d.block(W / 2, d.block(W / 2, d.y + 1, 300, body), 300, extra, { italic: true }) + 12;
  }
}

function seedCycle(d) {
  d.title('Weed population cycle');
  d.cycle([
    { title: 'Seed rain', body: 'seed production', tone: 'orange' },
    { title: 'Dispersal', body: 'wind, water, animals, humans, machinery', tone: 'amber' },
    { title: 'Soil seed bank', body: 'dormancy, burial', tone: 'brown' },
    { title: 'Germination', body: 'moisture, light, temperature, tillage cues', tone: 'green' },
    { title: 'Seedling establishment', tone: 'leaf' },
    { title: 'Competition and maturity', tone: 'forest' },
  ]);
}

function pressing(d) {
  d.title('Plant press (side view)', { size: 15 });
  d.text(W / 2, d.y + 12, 'Weight / straps', { italic: true });
  d.line([[232, d.y + 1], [232, d.y + 15]], { arrow: true });
  d.y += 20;
  const layers = [['Top board / strap', '#6d4c41', 26, '#ffffff'], ['Cardboard (corrugated)', '#dcbb8c', 24], ['Newspaper + specimen', '#f7f7f7', 28], ['Blotter / newspaper', '#e3e6e8', 22], ['Cardboard (corrugated)', '#dcbb8c', 24], ['Newspaper + specimen', '#f7f7f7', 28], ['Blotter / newspaper', '#e3e6e8', 22], ['Cardboard (corrugated)', '#dcbb8c', 24], ['Bottom board', '#6d4c41', 26, '#ffffff']];
  for (const [name, fill, h, ink] of layers) { d.rect(40, d.y, 240, h, { fill, stroke: '#4d3a33' }, { r: 1, sw: 1 }); d.text(W / 2, d.y + h / 2 + 4.7, name, { fill: ink ?? INK }); d.y += h; }
  d.y += 16;
  d.title('Mounted specimen with label', { size: 15 });
  const top = d.y;
  d.rect(40, top, 240, 262, { fill: '#fffefa', stroke: '#33444d' }, { r: 2, sw: 2 });
  d.text(W / 2, top + 20, 'Mounted herbarium sheet', { bold: true });
  const base = top + 196;
  d.line([[122, base], [122, top + 40]], { stroke: '#2f7d32', sw: 3.6 });
  for (const [dy, s] of [[30, 1], [58, -1], [92, 1], [120, -1]]) d.oval(122 + s * 32, top + 34 + dy, 29, 8, '#c7e6c9', '#2f7d32', { rotate: s * -14 });
  for (const dx of [-26, -12, 0, 12, 26]) d.line([[122, base], [122 + dx, base + 34 - Math.abs(dx) / 3]], { stroke: '#7b5142', sw: 1.8 });
  d.card(160, top + 186, 114, { title: 'Label', body: 'Name, Date, Locality, Collector', tone: 'amber', size: 13 }, 70);
  d.y = top + 274;
}

function critical(d) {
  d.title('The critical period for weed control', { size: 15 });
  d.note('Schematic, not real data');
  const top = d.y + 4;
  const h = 250;
  const [x, w] = [46, 264];
  const at = (value) => x + (value / 12) * w;
  d.rect(at(3), top, at(8.8) - at(3), h, { fill: '#ffe3b8' }, { r: 0 });
  const { px, py } = d.axes({ x, w, y: top, h, xr: [0, 12], yr: [60, 106], xt: [0, 2, 4, 6, 8, 10, 12], yt: [60, 70, 80, 90, 100], xl: 'Time after crop emergence (weeks)', yl: 'Relative crop yield (%)' });
  const curve = (mid, sign) => range(0, 12, 60).map((week) => [px(week), py(65 + 35 / (1 + Math.exp(sign * (week - mid) * 0.92)))]);
  d.plot(curve(4.95, 1), { stroke: '#c62828' }).plot(curve(6.85, -1), { stroke: '#2f7d32' });
  d.line([[px(0), py(95)], [px(12), py(95)]], { dash: '5 4', sw: 1.5 });
  d.text(px(5.9), top + 17, 'CRITICAL PERIOD', { bold: true, size: 14, fill: TONES.amber.ink });
  d.circle(px(3), py(95), 5, '#c62828', '#ffffff').circle(px(8.8), py(95), 5, '#2f7d32', '#ffffff');
  d.text(px(3), py(95) - 9, 'A', { bold: true, size: 15 }).text(px(8.8), py(95) - 9, 'B', { bold: true, size: 15 });
  d.legend([
    { color: '#c62828', line: true, text: 'Weeds left in crop until this time, then removed ("weedy" curve)' },
    { color: '#2f7d32', line: true, text: 'Crop kept weed-free until this time, then weeds allowed ("weed-free" curve)' },
    { color: '#44565f', line: true, dash: '5 4', text: 'Acceptable yield-loss threshold (e.g. 5%)' },
  ]);
  d.y = d.block(12, d.y, 296, 'A: critical timing of weed removal (CTWR)', { anchor: 'start', bold: true }) + 3;
  d.y = d.block(12, d.y, 296, 'B: critical weed-free period (CWFP) ends', { anchor: 'start', bold: true }) + 6;
}

function shift(d) {
  d.title('How repeated use of one tactic can shift weed species', { size: 15 });
  d.note('Hypothetical example. Share of weed population (%) by year');
  const colors = ['#a5d6a7', '#c62828', '#ffd873'];
  for (const [name, years] of [
    ['Same single control method every year', [[60, 10, 30], [40, 25, 35], [22, 45, 33], [10, 65, 25], [5, 78, 17]]],
    ['Rotated crops and varied control methods', [[40, 35, 25], [38, 33, 29], [36, 32, 32], [35, 31, 34], [34, 32, 34]]],
  ]) {
    d.text(W / 2, d.y + 14, name, { bold: true, size: 14 });
    const { px, py } = d.axes({ y: d.y + 26, h: 130, xr: [0.4, 5.6], yr: [0, 100], yt: [0, 20, 40, 60, 80, 100], xt: [1, 2, 3, 4, 5], xf: (year) => `Year ${year}` });
    years.forEach((shares, index) => {
      let from = 0;
      shares.forEach((share, kind) => { d.rect(px(index + 1) - 18, py(from + share), 36, py(from) - py(from + share), { fill: colors[kind], stroke: '#ffffff' }, { r: 0, sw: 1 }); from += share; });
    });
    d.y += 8;
  }
  d.legend([{ color: colors[0], text: 'Species A (easily controlled)' }, { color: colors[1], text: 'Species B (not controlled by the method)' }, { color: colors[2], text: 'Species C' }]);
}

function invasion(d) {
  d.title('Stages of a biological invasion');
  const stages = [['1. TRANSPORT', 'Moved outside its native range by human activities', 'blue'], ['2. INTRODUCTION', 'Arrives and is released or escapes in a new location', 'green'], ['3. ESTABLISHMENT', 'Forms a viable, self-sustaining population', 'amber'], ['4. SPREAD', 'Disperses into further new areas', 'orange'], ['5. IMPACT', 'Negative effects on biodiversity, crops, people', 'red']];
  const barriers = ['Geographic barrier', 'Captivity / cultivation barrier', 'Survival and reproduction barrier', 'Dispersal barrier'];
  stages.forEach(([title, body, tone], index) => {
    d.y += d.card(8, d.y, 304, { title, body, tone });
    if (barriers[index]) {
      const y = d.y + 20;
      d.line([[160, d.y + 2], [160, d.y + 38]], { arrow: true });
      const half = barriers[index].length * 3.7 + 10;
      d.line([[14, y], [160 - half, y]], { stroke: '#c62828', sw: 4 }).line([[160 + half, y], [306, y]], { stroke: '#c62828', sw: 4 });
      d.text(160, y + 4.7, barriers[index], { bold: true, fill: TONES.red.ink, halo: true });
      d.y += 41;
    }
  });
  d.y += 10;
  d.note('Species that overcome each barrier move to the next stage; most introduced species fail at some stage. Only those that establish, spread and cause harm are called invasive.');
}

function curve(d) {
  d.title('A typical invasion curve');
  d.note('Schematic, not real data');
  const top = d.y + 2;
  const [x, w, h] = [28, 284, 230];
  const at = (value) => x + value * w;
  for (const [from, to, fill] of [[0, 0.45, '#e6f3e6'], [0.45, 0.75, '#fff6cc'], [0.75, 1, '#ffe1e2']]) d.rect(at(from), top, at(to) - at(from), h, { fill }, { r: 0 });
  d.axes({ x, w, y: top, h, xr: [0, 1], yr: [0, 1], xl: 'Time since introduction', yl: 'Abundance / area occupied' });
  const height = (t) => (t < 0.45 ? 0.02 + t * 0.09 : 0.06 + 0.86 / (1 + Math.exp(-(t - 0.64) * 17)) - 0.86 / (1 + Math.exp(0.19 * 17)));
  d.plot(range(0, 1, 80).map((t) => [at(t), top + h - height(t) * h]), { stroke: '#c62828', sw: 3.6 });
  ['1', '2', '3'].forEach((mark, index) => { const cx = at([0.225, 0.56, 0.88][index]); const cy = top + (index === 2 ? 66 : 22); d.circle(cx, cy, 13, '#ffffff', '#44565f'); d.text(cx, cy + 5.5, mark, { bold: true, size: 16 }); });
  d.block(at(0.225), top + 56, 112, 'Best window for prevention, early detection and eradication', { bold: true, fill: TONES.green.ink });
  d.line([[at(0.225), top + 142], [at(0.225), top + h - 18]], { arrow: true, stroke: '#2f7d32' });
  d.steps([
    { title: '1 Lag phase', body: 'few individuals; often unnoticed', tone: 'green' },
    { title: '2 Exponential growth and spread', tone: 'amber' },
    { title: '3 Plateau', body: 'widespread; limited by local conditions', tone: 'red' },
  ], { arrow: false, gap: 6 });
}

function pathways(d) {
  d.title('Common pathways of introduction', { size: 15 });
  const [root] = d.row([{ title: 'HOW SPECIES ARE MOVED BY PEOPLE', tone: 'forest' }], { x: 60, width: 200, after: 26 });
  const boxes = d.row([{ title: 'INTENTIONAL introduction', tone: 'amber' }, { title: 'UNINTENTIONAL introduction', tone: 'orange' }], { after: 8 });
  boxes.forEach((box, index) => d.line([[root.cx + (index ? 30 : -30), root.bottom + 2], [box.cx, box.y - 3]], { arrow: true }));
  for (const [left, right] of [['Food or aquaculture (golden apple snail)', 'Hitchhiking on cargo, plants or packaging (giant African snail)'], ['Biological control agents (predatory snails, flatworms)', 'Contaminated seed and planting material'], ['Pets, aquarium and ornamental trade', 'Escape from rearing facilities; spread by flood water, machinery']]) d.row([{ body: left, tone: 'amber' }, { body: right, tone: 'orange' }], { after: 8 });
}

function snail(d) {
  d.title('Life cycle of the golden apple snail', { size: 15 });
  const top = d.y;
  const water = top + 104;
  d.rect(8, water, 304, 176, { fill: '#dcecfb' }, { r: 0 });
  d.line([[8, water], [312, water]], { stroke: '#1c65b8', dash: '6 4' });
  d.text(14, water + 16, 'water surface', { fill: TONES.blue.ink, anchor: 'start' });
  d.line([[122, top + 8], [122, water + 128]], { stroke: '#2f7d32', sw: 4 });
  d.oval(144, top + 20, 22, 7, '#c7e6c9', '#2f7d32', { rotate: -14 });
  for (const row of [0, 1, 2]) for (const col of [0, 1, 2, 3]) d.circle(108 + col * 9.4, top + 52 + row * 9, 5.4, '#f2729d', '#b8275c', 1);
  d.block(160, top + 42, 146, 'Pink egg mass laid ABOVE water (about 2 weeks to hatch)', { anchor: 'start', bold: true });
  const shell = (x, y, r, fill) => { d.oval(x, y + r * 0.72, r * 1.35, r * 0.36, '#a58a6b', '#5c3a2e', { sw: 1.2 }); d.circle(x, y, r, fill, '#5c3a2e'); d.line([], { stroke: '#5c3a2e', sw: 1.3, curve: `M${x + r * 0.7} ${y + r * 0.2}A${r * 0.65} ${r * 0.65} 0 1 0 ${x - r * 0.5} ${y + r * 0.3}A${r * 0.4} ${r * 0.4} 0 0 0 ${x + r * 0.3} ${y + r * 0.2}` }); };
  shell(52, water + 126, 24, '#c9a35f'); shell(236, water + 126, 16, '#d8bb8c'); shell(140, water + 32, 7, '#e2cda8');
  d.text(52, water + 168, 'Adult', { bold: true }).text(236, water + 164, 'Juvenile', { bold: true });
  d.block(158, water + 20, 146, 'Hatchlings drop into water', { anchor: 'start' });
  d.block(14, water + 24, 74, 'Adults climb stems to lay eggs', { anchor: 'start' });
  d.line([[164, water + 54], [220, water + 106]], { arrow: true });
  d.line([[210, water + 132], [90, water + 132]], { arrow: true });
  d.line([[86, water + 106], [111, top + 84]], { arrow: true, stroke: '#b8275c' });
  d.y = water + 190;
  d.title('When rice needs the most protection', { size: 15 });
  const px = (day) => 14 + day * 7.2;
  const colors = ['#c62828', '#f2a0a0', '#c7e6c9'];
  for (const [name, cut, body] of [['Transplanted rice', 10, 'Critical: first 10 DAT'], ['Direct wet-seeded rice', 21, 'Critical: first 21 DAS']]) {
    d.text(14, d.y + 13, name, { bold: true, size: 14, anchor: 'start' }).text(306, d.y + 13, body, { anchor: 'end', fill: TONES.red.ink });
    d.y += 19;
    [[0, cut], [cut, 30], [30, 40]].forEach(([from, to], index) => d.rect(px(from), d.y, px(to) - px(from), 26, { fill: colors[index], stroke: '#ffffff' }, { r: 2, sw: 1 }));
    d.y += 34;
  }
  for (const day of [0, 10, 20, 30, 40]) d.text(px(day), d.y + 9, day);
  d.y += 16;
  d.note('Days after transplanting (DAT) / days after sowing (DAS)', { italic: false });
  d.legend([{ color: colors[0], text: 'Critical' }, { color: colors[1], text: 'Still vulnerable (to about 30 days old)' }, { color: colors[2], text: 'Crop resistant' }]);
}

function cocolisap(d) {
  d.title('The coconut scale insect (cocolisap) outbreak in the Philippines', { size: 15 });
  const top = d.y + 14;
  const step = 42;
  const py = (year) => top + (year - 2009) * step;
  for (const [from, to, name] of [[2010, 2014.95, 'Southern Luzon'], [2017, 2020.8, 'Zamboanga Peninsula']]) {
    d.rect(62, py(from), 24, py(to) - py(from), { fill: '#f7b3b3', stroke: '#c62828' }, { r: 3, sw: 1.2 });
    d.text(79, (py(from) + py(to)) / 2, name, { rotate: -90, fill: '#7d1414', bold: false });
  }
  d.line([[54, py(2009) - 6], [54, py(2020.8)]], { sw: 3 });
  for (let year = 2009; year <= 2020; year += 1) { d.line([[50, py(year)], [58, py(year)]], { sw: 2 }); d.text(46, py(year) + 4.7, year, { anchor: 'end' }); }
  for (const [year, y, title, body] of [
    [2009, py(2009) - 8, '2009', 'first observed on coconut in Batangas'],
    [2013.65, py(2013) - 34, 'Aug 2013', 'SICAP Task Force created by PCA-DA'],
    [2014.5, py(2014.5) - 22, 'Mid-2014', 'recognized as national emergency'],
    [2014.95, py(2016.1) - 16, 'End of 2014', 'Southern Luzon declared non-outbreak'],
    [2019, py(2019) - 26, '2018-2020', 'parasitoid releases in Zamboanga Peninsula'],
  ]) {
    const h = d.card(124, y, 188, { title, body, tone: 'green', size: 13 });
    d.line([[year === 2009 ? 58 : 88, py(year)], [106, py(year)], [106, y + h / 2], [122, y + h / 2]], { stroke: '#2f7d32', sw: 1.5 });
    d.circle(year === 2009 ? 54 : 88, py(year), 4, '#2f7d32');
  }
  d.y = py(2020.8) + 14;
  d.legend([{ color: '#f7b3b3', text: 'Outbreak in this place' }]);
}

export default {
  'module-4/w13-fig1-weed-depends-on-place.png': place,
  'module-4/w13-fig2-vegetative-propagules.png': propagules,
  'module-4/w13-fig3-pest-groups-weed-injury.png': pestGroups,
  'module-4/w13-fig7-w-pattern-quadrats.png': quadrats,
  'module-4/w14-fig1-ways-of-classifying-weeds.png': classes,
  'module-4/w14-fig2-weed-life-cycles.png': lifeCycles,
  'module-4/w14-fig3-grasses-sedges-broadleaves.png': threeGroups,
  'module-4/w14-fig4-vegetative-structures.png': structures,
  'module-4/w14-fig5-reproduction-from-seed.png': seedCycle,
  'module-4/w14-fig6-pressing-and-mounting.png': pressing,
  'module-4/w14-fig7-critical-period.png': critical,
  'module-4/w14-fig8-weed-shift.png': shift,
  'module-4/w15-fig1-invasion-stages.png': invasion,
  'module-4/w15-fig2-invasion-curve.png': curve,
  'module-4/w15-fig3-introduction-pathways.png': pathways,
  'module-4/w15-fig4-golden-apple-snail.png': snail,
  'module-4/w15-fig5-cocolisap-timeline.png': cocolisap,
};
